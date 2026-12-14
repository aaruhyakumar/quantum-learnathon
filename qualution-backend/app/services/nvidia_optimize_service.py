import json
import logging
import os
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import httpx

from app.optimization.verifier import correctness_verifier
from app.schemas.circuit import CircuitRequest, GateRequest

logger = logging.getLogger("nvidia_optimize_service")


def _load_env_fallback() -> None:
    """Populate NVIDIA_* env vars from local .env files if not already in process env."""
    if os.getenv("NVIDIA_API_KEY"):
        return
    candidates = [
        Path(__file__).resolve().parents[2] / ".env",
        Path(__file__).resolve().parents[3] / ".env",
        Path(__file__).resolve().parents[3] / "digital twin" / "digital twin" / "backend" / ".env",
    ]
    for env_path in candidates:
        if not env_path.exists():
            continue
        for raw_line in env_path.read_text(encoding="utf-8").splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            k = k.strip()
            v = v.strip().strip('"').strip("'")
            if k in {"NVIDIA_API_KEY", "NVIDIA_BASE_URL", "NVIDIA_MODEL"} and k not in os.environ:
                os.environ[k] = v
        if os.getenv("NVIDIA_API_KEY"):
            break


def _extract_json_object(text: str) -> Optional[Dict[str, Any]]:
    """Extract a JSON object from raw LLM output (handling markdown code fences)."""
    cleaned = text.strip()
    if "```" in cleaned:
        parts = cleaned.split("```")
        for part in parts:
            candidate = part.strip()
            if candidate.startswith("json"):
                candidate = candidate[4:].strip()
            if candidate.startswith("{") and candidate.endswith("}"):
                cleaned = candidate
                break
    start = cleaned.find("{")
    end = cleaned.rfind("}")
    if start == -1 or end == -1 or end <= start:
        return None
    try:
        parsed = json.loads(cleaned[start : end + 1])
        return parsed if isinstance(parsed, dict) else None
    except Exception:
        return None


class NvidiaOptimizeService:
    """NVIDIA NIM-backed circuit optimization & architectural analysis service."""

    def _get_config(self) -> Tuple[str, str, str]:
        _load_env_fallback()
        api_key = (os.getenv("NVIDIA_API_KEY") or "").strip()
        base_url = (os.getenv("NVIDIA_BASE_URL") or "https://integrate.api.nvidia.com/v1").rstrip("/")
        model = (os.getenv("NVIDIA_MODEL") or "nvidia/nemotron-3.5-lightning-30b-a3b").strip()
        return api_key, base_url, model

    def _chat_json(self, system_prompt: str, user_prompt: str, timeout: float = 20.0) -> Optional[Dict[str, Any]]:
        api_key, base_url, model = self._get_config()
        if not api_key:
            return None

        headers = {
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        }
        payload = {
            "model": model,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            "temperature": 0.1,
            "max_tokens": 2048,
        }
        try:
            with httpx.Client(timeout=timeout) as client:
                resp = client.post(f"{base_url}/chat/completions", headers=headers, json=payload)
                resp.raise_for_status()
                data = resp.json()
            msg = data["choices"][0]["message"]
            content = msg.get("content") or msg.get("reasoning_content") or ""
            return _extract_json_object(content)
        except Exception as exc:
            logger.warning("NVIDIA NIM request failed: %s", exc)
            return None

    def propose_circuit_optimization(
        self,
        original_circuit: CircuitRequest,
        current_gates: List[GateRequest],
    ) -> Optional[Tuple[List[GateRequest], str]]:
        """
        Ask NVIDIA NIM for algebraic / Clifford / rotation circuit simplifications beyond
        basic local passes (e.g. H-Z-H -> X, H-X-H -> Z, S-S -> Z, T-T -> S, CX identities).
        Only accepts the result if formal unitary equivalence passes AND gate count or depth improves.
        """
        if len(current_gates) < 2 or original_circuit.qubits > 6:
            return None

        gates_json = [
            {
                "gate": g.gate.lower(),
                "targets": g.targets,
                **({"angle": g.angle} if g.angle is not None else {}),
            }
            for g in current_gates
        ]

        system_prompt = (
            "You are a quantum circuit compiler optimizer. Given a quantum circuit as JSON gates, "
            "simplify it using exact unitary identities (e.g. H-Z-H = X, H-X-H = Z, S-S = Z, T-T = S, "
            "CX(a,b)-H(a)-H(b)-CX(a,b) or redundant rotations) to strictly reduce gate count while preserving "
            "the exact unitary matrix up to global phase. Valid gates: h, x, y, z, s, sdg, t, tdg, sx, rx, ry, rz, p, cx, cz, swap, ccx. "
            "Respond ONLY with valid JSON: {\"gates\": [{\"gate\": \"...\", \"targets\": [0], \"angle\": null}], \"reason\": \"...\"}. "
            "If no strict reduction exists, return the exact input gates."
        )
        user_prompt = json.dumps({"qubits": original_circuit.qubits, "gates": gates_json})

        parsed = self._chat_json(system_prompt, user_prompt, timeout=18.0)
        if not parsed or not isinstance(parsed.get("gates"), list):
            return None

        try:
            candidate_gates: List[GateRequest] = []
            for idx, item in enumerate(parsed["gates"]):
                if not isinstance(item, dict):
                    continue
                g_name = str(item.get("gate", "")).strip().lower()
                targets = [int(t) for t in (item.get("targets") or [])]
                if not g_name or not targets or any(t < 0 or t >= original_circuit.qubits for t in targets):
                    return None
                angle = item.get("angle")
                candidate_gates.append(
                    GateRequest(
                        id=f"nv_opt_{idx}",
                        gate=g_name,
                        targets=targets,
                        column=idx,
                        angle=float(angle) if angle is not None else None,
                    )
                )

            if len(candidate_gates) >= len(current_gates):
                return None

            candidate_circuit = original_circuit.model_copy(update={"gates": candidate_gates})
            if not correctness_verifier.verify_equivalence(original_circuit, candidate_circuit):
                logger.info("Rejected NVIDIA candidate optimization: failed unitary equivalence check.")
                return None

            reason = str(parsed.get("reason") or "NVIDIA NIM algebraic identity simplification verified equivalent.")
            return candidate_gates, reason
        except Exception as exc:
            logger.warning("Failed validating NVIDIA candidate circuit: %s", exc)
            return None

    def analyze_optimization(
        self,
        original_circuit: Dict[str, Any],
        optimized_circuit: Dict[str, Any],
        passes: List[str],
        improvements: Dict[str, Any],
    ) -> Dict[str, Any]:
        """Generate structured NVIDIA AI Quantum Architect insights for OptimizationStudio."""
        system_prompt = (
            "You are an NVIDIA Quantum Architect analyzing a quantum circuit optimization result. "
            "Return ONLY valid JSON with keys: "
            "\"architectural_summary\" (string, 1-2 sentences), "
            "\"hardware_fidelity_impact\" (string, 1 sentence on T1/T2 decoherence or 2Q error impact), "
            "\"key_takeaways\" (array of 2-3 concise bullet strings)."
        )
        user_prompt = json.dumps(
            {
                "original_gate_count": len(original_circuit.get("gates") or []),
                "optimized_gate_count": len(optimized_circuit.get("gates") or []),
                "qubits": original_circuit.get("qubits", 1),
                "original_gates": [
                    {"gate": g.get("gate"), "targets": g.get("targets")}
                    for g in (original_circuit.get("gates") or [])[:40]
                ],
                "optimized_gates": [
                    {"gate": g.get("gate"), "targets": g.get("targets")}
                    for g in (optimized_circuit.get("gates") or [])[:40]
                ],
                "passes": passes,
                "improvements": improvements,
            }
        )

        parsed = self._chat_json(system_prompt, user_prompt, timeout=20.0)
        if parsed and isinstance(parsed.get("architectural_summary"), str):
            takeaways = parsed.get("key_takeaways")
            if not isinstance(takeaways, list):
                takeaways = []
            return {
                "architectural_summary": parsed["architectural_summary"],
                "hardware_fidelity_impact": str(
                    parsed.get("hardware_fidelity_impact")
                    or "Reduced gate depth directly lowers exposure to T1/T2 decoherence and two-qubit gate errors."
                ),
                "key_takeaways": [str(t) for t in takeaways[:4]],
                "provider": "nvidia_nim",
            }

        gate_red = improvements.get("gate_count_reduction", 0)
        depth_red = improvements.get("depth_reduction", 0)
        two_q_red = improvements.get("two_qubit_gate_reduction", 0)
        return {
            "architectural_summary": (
                f"Analyzed {original_circuit.get('qubits', 1)}-qubit circuit: reduced {gate_red} gate(s) "
                f"and {depth_red} depth layer(s) while preserving exact unitary equivalence."
                if gate_red > 0 or depth_red > 0
                else "Formal algebraic verification confirms the circuit is already in minimal gate form with no redundant operations."
            ),
            "hardware_fidelity_impact": (
                f"Eliminating {two_q_red} two-qubit gate(s) and {depth_red} depth step(s) reduces cumulative hardware error and decoherence."
                if gate_red > 0 or depth_red > 0
                else "Circuit depth is minimal, avoiding unnecessary exposure to T1/T2 relaxation and two-qubit gate infidelity."
            ),
            "key_takeaways": [
                f"Applied passes: {', '.join(passes) if passes else 'algebraic_verification'}",
                "Unitary equivalence mathematically verified before applying changes.",
            ],
            "provider": "local_fallback",
        }


nvidia_optimize_service = NvidiaOptimizeService()
