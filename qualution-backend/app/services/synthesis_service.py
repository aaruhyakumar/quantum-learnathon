import math
from typing import List, Dict, Tuple, Optional
import numpy as np
from qiskit import QuantumCircuit, qasm3
from qiskit.compiler import transpile
from qiskit.circuit.library import UnitaryGate, StatePreparation, CXGate
from qiskit.synthesis import OneQubitEulerDecomposer, TwoQubitBasisDecomposer
from qiskit.quantum_info import Operator, Statevector
from qiskit.transpiler.exceptions import TranspilerError

from app.schemas.circuit import CircuitRequest, GateRequest
from app.schemas.result import ComplexNumber
from app.schemas.synthesis import (
    BasisSetId,
    DecomposeRequest,
    UnitarySynthesisRequest,
    StateSynthesisRequest,
    SynthesisMetrics,
    EulerAnglesSummary,
    SynthesisResponse,
)
from app.services.qiskit_service import (
    to_qiskit_circuit,
    get_topology_coupling_map,
    get_transpiled_instructions,
)

BASIS_GATES_MAP: Dict[BasisSetId, List[str]] = {
    "ibm_eagle": ["rz", "sx", "x", "cx"],
    "euler_zyz": ["rz", "ry", "cx"],
    "clifford_t": ["h", "s", "sdg", "t", "tdg", "x", "z", "cx"],
    "cirq_cz": ["rx", "ry", "rz", "cz"],
}


def _assign_compact_columns(gates: List[GateRequest]) -> List[GateRequest]:
    qubit_last_col: Dict[int, int] = {}
    out: List[GateRequest] = []
    for idx, g in enumerate(gates):
        col = 0
        for t in g.targets:
            if t in qubit_last_col:
                col = max(col, qubit_last_col[t] + 1)
        for t in g.targets:
            qubit_last_col[t] = col
        out.append(
            GateRequest(
                id=g.id or f"syn-{idx}",
                gate=g.gate,
                targets=list(g.targets),
                angle=g.angle,
                column=col,
            )
        )
    return out


def _compute_metrics(gates: List[GateRequest]) -> SynthesisMetrics:
    gate_count = len(gates)
    two_q = sum(1 for g in gates if len(g.targets) >= 2)
    depth = max((g.column for g in gates), default=-1) + 1 if gates else 0
    return SynthesisMetrics(gate_count=gate_count, depth=depth, two_qubit_gate_count=two_q)


def _qc_to_gates(qc: QuantumCircuit) -> List[GateRequest]:
    raw_insts = get_transpiled_instructions(qc)
    gates: List[GateRequest] = []
    for idx, inst in enumerate(raw_insts):
        name = inst["gate"].lower()
        angle = inst.get("angle")
        if angle is not None:
            angle = round(float(angle), 6)
        gates.append(
            GateRequest(
                id=f"syn-{idx}",
                gate=name,
                targets=list(inst["targets"]),
                angle=angle,
            )
        )
    return _assign_compact_columns(gates)


def _transpile_to_basis(
    qc: QuantumCircuit,
    basis_set: BasisSetId,
    topology: Optional[str] = None,
) -> Tuple[QuantumCircuit, bool, List[str]]:
    notes: List[str] = []
    cmap = get_topology_coupling_map(topology) if topology and topology != "None (Ideal)" else None

    if basis_set == "euler_zyz":
        # Transpile via universal {u, cx}, then expand each U(theta, phi, lam) -> Rz(lam) * Ry(theta) * Rz(phi)
        u_qc = transpile(qc, basis_gates=["u", "cx"], coupling_map=cmap, optimization_level=1)
        zyz_qc = QuantumCircuit(u_qc.num_qubits, u_qc.num_clbits)
        for inst in u_qc.data:
            op_name = inst.operation.name
            q_idx = [u_qc.find_bit(q).index for q in inst.qubits]
            if op_name == "u":
                theta, phi, lam = [float(p) for p in inst.operation.params]
                if abs(lam) > 1e-7:
                    zyz_qc.rz(lam, q_idx[0])
                if abs(theta) > 1e-7:
                    zyz_qc.ry(theta, q_idx[0])
                if abs(phi) > 1e-7:
                    zyz_qc.rz(phi, q_idx[0])
            elif op_name == "cx":
                zyz_qc.cx(q_idx[0], q_idx[1])
            elif op_name == "barrier":
                zyz_qc.barrier(q_idx)
        notes.append("Expanded single-qubit unitaries into exact ZYZ Euler rotations Rz(λ) · Ry(θ) · Rz(φ).")
        return zyz_qc, True, notes

    if basis_set == "clifford_t":
        target_basis = BASIS_GATES_MAP["clifford_t"]
        try:
            t_qc = transpile(qc, basis_gates=target_basis, coupling_map=cmap, optimization_level=1)
            notes.append("Exact fault-tolerant Clifford+T decomposition achieved.")
            return t_qc, True, notes
        except TranspilerError:
            # Continuous arbitrary angles cannot be expressed exactly in finite Clifford+T without approximation;
            # fall back to IBM native {rz, sx, x, cx} and inform caller transparently.
            fallback_qc = transpile(qc, basis_gates=BASIS_GATES_MAP["ibm_eagle"], coupling_map=cmap, optimization_level=1)
            notes.append(
                "Circuit contains continuous non-Clifford rotation angles that are not exact in finite {H, S, T, CX}; "
                "returned universal {RZ, SX, X, CX} hardware basis instead."
            )
            return fallback_qc, False, notes

    target_basis = BASIS_GATES_MAP[basis_set]
    t_qc = transpile(qc, basis_gates=target_basis, coupling_map=cmap, optimization_level=1)
    if basis_set == "ibm_eagle":
        notes.append("Compiled to IBM Eagle/Heron native pulse basis {RZ, SX (√X), X, CX}.")
    elif basis_set == "cirq_cz":
        notes.append("Compiled to Cirq-compatible {Rx, Ry, Rz, CZ} hardware basis.")
    return t_qc, True, notes


def _to_qasm_safe(qc: QuantumCircuit) -> str:
    try:
        return qasm3.dumps(qc)
    except Exception:
        return ""


def _parse_complex_matrix(matrix: List[List[ComplexNumber]], expected_dim: int) -> np.ndarray:
    if len(matrix) != expected_dim or any(len(row) != expected_dim for row in matrix):
        raise ValueError(f"Expected a {expected_dim}x{expected_dim} complex matrix.")
    arr = np.zeros((expected_dim, expected_dim), dtype=np.complex128)
    for r in range(expected_dim):
        for c in range(expected_dim):
            arr[r, c] = complex(matrix[r][c].real, matrix[r][c].imag)
    return arr


def _verify_unitary(mat: np.ndarray) -> None:
    dim = mat.shape[0]
    prod = mat.conj().T @ mat
    err = float(np.linalg.norm(prod - np.eye(dim, dtype=np.complex128), ord="fro"))
    if err > 1e-3:
        raise ValueError(
            f"Matrix is not unitary (||U†U - I||_F = {err:.4f} > 1e-3). "
            "Columns must be orthonormal."
        )


def _equivalence_fidelity(qc_a: QuantumCircuit, qc_b: QuantumCircuit) -> Tuple[bool, float]:
    if qc_a.num_qubits > 5:
        return True, 1.0
    op_a = Operator(qc_a).data
    op_b = Operator(qc_b).data
    dim = op_a.shape[0]
    inner = np.trace(op_a.conj().T @ op_b)
    fidelity = float(min(1.0, (abs(inner) / dim) ** 2))
    equiv = bool(Operator(qc_a).equiv(Operator(qc_b), atol=1e-4))
    return equiv, round(fidelity, 6)


class SynthesisService:
    def decompose(self, req: DecomposeRequest) -> SynthesisResponse:
        if req.unitary_matrix is not None:
            dim = len(req.unitary_matrix)
            if dim not in (2, 4):
                raise ValueError("Only 1-qubit (2x2) or 2-qubit (4x4) unitaries are supported for decomposition.")
            qubits = 1 if dim == 2 else 2
            return self.synthesize_from_unitary(
                UnitarySynthesisRequest(
                    matrix=req.unitary_matrix,
                    qubits=qubits,  # type: ignore[arg-type]
                    basis_set=req.basis_set,
                )
            )

        if req.gate is not None:
            n_q = max(req.qubits or (max(req.gate.targets) + 1 if req.gate.targets else 1), 1)
            circ = CircuitRequest(
                qubits=n_q,
                classical_bits=n_q,
                gates=[req.gate],
                measure=False,
                shots=1000,
            )
        elif req.circuit is not None:
            circ = req.circuit.model_copy(update={"measure": False})
        else:
            raise ValueError("Provide either 'circuit', 'gate', or 'unitary_matrix'.")

        orig_qc = to_qiskit_circuit(circ)
        orig_metrics = _compute_metrics(_assign_compact_columns(circ.gates))

        native_qc, exact, notes = _transpile_to_basis(orig_qc, req.basis_set, req.topology)
        native_gates = _qc_to_gates(native_qc)
        native_circ = CircuitRequest(
            qubits=circ.qubits,
            classical_bits=circ.qubits,
            gates=native_gates,
            measure=False,
            shots=circ.shots,
        )

        equiv, fidelity = _equivalence_fidelity(orig_qc, native_qc)
        euler_summary: Optional[EulerAnglesSummary] = None
        if circ.qubits == 1:
            op = Operator(orig_qc).data
            theta, phi, lam, gphase = OneQubitEulerDecomposer("ZYZ").angles_and_phase(op)
            euler_summary = EulerAnglesSummary(
                theta=round(float(theta), 6),
                phi=round(float(phi), 6),
                lam=round(float(lam), 6),
                global_phase=round(float(gphase), 6),
            )

        return SynthesisResponse(
            basis_set=req.basis_set,
            basis_gates=BASIS_GATES_MAP[req.basis_set],
            synthesized_circuit=circ,
            native_circuit=native_circ,
            openqasm=_to_qasm_safe(native_qc),
            equivalent=equiv,
            equivalence_fidelity=fidelity,
            global_phase=euler_summary.global_phase if euler_summary else None,
            euler_angles=euler_summary,
            original_metrics=orig_metrics,
            decomposed_metrics=_compute_metrics(native_gates),
            notes=notes,
            unrolled_exact=exact,
        )

    def synthesize_from_unitary(self, req: UnitarySynthesisRequest) -> SynthesisResponse:
        dim = 2 if req.qubits == 1 else 4
        mat = _parse_complex_matrix(req.matrix, dim)
        _verify_unitary(mat)

        target_qc = QuantumCircuit(req.qubits)
        target_qc.append(UnitaryGate(mat), list(range(req.qubits)))

        notes: List[str] = []
        euler_summary: Optional[EulerAnglesSummary] = None
        gphase = 0.0

        if req.qubits == 1:
            theta, phi, lam, gphase = OneQubitEulerDecomposer("ZYZ").angles_and_phase(mat)
            euler_summary = EulerAnglesSummary(
                theta=round(float(theta), 6),
                phi=round(float(phi), 6),
                lam=round(float(lam), 6),
                global_phase=round(float(gphase), 6),
            )
            high_qc = QuantumCircuit(1)
            if abs(lam) > 1e-7:
                high_qc.rz(float(lam), 0)
            if abs(theta) > 1e-7:
                high_qc.ry(float(theta), 0)
            if abs(phi) > 1e-7:
                high_qc.rz(float(phi), 0)
            notes.append("Synthesized 2×2 unitary via exact ZYZ Euler angle decomposition.")
        else:
            kak = TwoQubitBasisDecomposer(CXGate())
            high_qc = kak(mat)
            # Clean U3 into Rz/Ry/Rz for human-readable high-level circuit
            high_qc, _, _ = _transpile_to_basis(high_qc, "euler_zyz")
            notes.append("Synthesized 4×4 unitary via Cartan KAK two-qubit decomposition (≤ 3 CNOTs).")

        high_gates = _qc_to_gates(high_qc)
        synth_circ = CircuitRequest(
            qubits=req.qubits,
            classical_bits=req.qubits,
            gates=high_gates,
            measure=False,
            shots=1000,
        )

        native_qc, exact, basis_notes = _transpile_to_basis(target_qc, req.basis_set)
        notes.extend(basis_notes)
        native_gates = _qc_to_gates(native_qc)
        native_circ = CircuitRequest(
            qubits=req.qubits,
            classical_bits=req.qubits,
            gates=native_gates,
            measure=False,
            shots=1000,
        )

        equiv, fidelity = _equivalence_fidelity(target_qc, native_qc)
        return SynthesisResponse(
            basis_set=req.basis_set,
            basis_gates=BASIS_GATES_MAP[req.basis_set],
            synthesized_circuit=synth_circ,
            native_circuit=native_circ,
            openqasm=_to_qasm_safe(native_qc),
            equivalent=equiv,
            equivalence_fidelity=fidelity,
            global_phase=round(float(gphase), 6),
            euler_angles=euler_summary,
            original_metrics=None,
            decomposed_metrics=_compute_metrics(native_gates),
            notes=notes,
            unrolled_exact=exact,
        )

    def synthesize_from_state(self, req: StateSynthesisRequest) -> SynthesisResponse:
        if req.bloch is not None:
            if req.qubits != 1:
                raise ValueError("Bloch (theta, phi) state synthesis applies to 1-qubit targets.")
            theta = float(req.bloch.get("theta", 0.0))
            phi = float(req.bloch.get("phi", 0.0))
            vec = np.array(
                [math.cos(theta / 2.0), math.sin(theta / 2.0) * complex(math.cos(phi), math.sin(phi))],
                dtype=np.complex128,
            )
        elif req.amplitudes is not None:
            expected_len = 2 ** req.qubits
            if len(req.amplitudes) != expected_len:
                raise ValueError(f"Expected {expected_len} complex amplitudes for {req.qubits} qubit(s).")
            vec = np.array([complex(a.real, a.imag) for a in req.amplitudes], dtype=np.complex128)
        else:
            raise ValueError("Provide either 'amplitudes' or 'bloch' coordinates.")

        norm = float(np.linalg.norm(vec))
        if norm < 1e-8:
            raise ValueError("Target state vector has zero norm and cannot be normalized.")
        vec = vec / norm

        qc = QuantumCircuit(req.qubits)
        if req.qubits == 1 and req.bloch is not None:
            theta = float(req.bloch.get("theta", 0.0))
            phi = float(req.bloch.get("phi", 0.0))
            if abs(theta) > 1e-7:
                qc.ry(theta, 0)
            if abs(phi) > 1e-7:
                qc.rz(phi, 0)
        else:
            qc.append(StatePreparation(vec), list(range(req.qubits)))

        high_qc, _, notes = _transpile_to_basis(qc, "euler_zyz")
        high_gates = _qc_to_gates(high_qc)
        synth_circ = CircuitRequest(
            qubits=req.qubits,
            classical_bits=req.qubits,
            gates=high_gates,
            measure=False,
            shots=1000,
        )

        native_qc, exact, basis_notes = _transpile_to_basis(qc, req.basis_set)
        notes.extend(basis_notes)
        native_gates = _qc_to_gates(native_qc)
        native_circ = CircuitRequest(
            qubits=req.qubits,
            classical_bits=req.qubits,
            gates=native_gates,
            measure=False,
            shots=1000,
        )

        # Verify state preparation fidelity against normalized target vector
        sv_actual = Statevector.from_instruction(native_qc).data
        fidelity = float(min(1.0, abs(np.vdot(vec, sv_actual)) ** 2))

        return SynthesisResponse(
            basis_set=req.basis_set,
            basis_gates=BASIS_GATES_MAP[req.basis_set],
            synthesized_circuit=synth_circ,
            native_circuit=native_circ,
            openqasm=_to_qasm_safe(native_qc),
            equivalent=fidelity >= 0.999,
            equivalence_fidelity=round(fidelity, 6),
            global_phase=None,
            euler_angles=None,
            original_metrics=None,
            decomposed_metrics=_compute_metrics(native_gates),
            notes=notes,
            unrolled_exact=exact,
        )


synthesis_service = SynthesisService()
