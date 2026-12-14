# Qubits & Quantum Circuit Generation ("Zero-to-Circuit" Visual Sandbox) Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (or subagent-driven-development) to implement this plan task-by-task. **Do not start execution until the user explicitly approves this plan.**

**Goal:** Deliver a zero-defect, 60 fps **Zero-to-Circuit Visual Sandbox** where dragging or editing any gate (`H`, `X`, `Y`, `Z`, `CNOT`, `Rx/Ry/Rz`) immediately synchronizes the **Quantum Circuit Composer**, **Bloch Sphere** (with entanglement reduced-state purity), **Probability & Phase-Aware Amplitude Bar Chart**, and **Live Linear Algebra ($U|\psi\rangle$) Math Bridge**, paired with a **Gate Decomposition & Automated Circuit Synthesis Module** (1–2Q unitary matrices & target states -> native hardware basis gates), while preserving **Multi-Framework Backends** (`Qiskit Aer`, `PennyLane`, `Cirq`, `Clifford Stabilizer`, `MPS`, `qBraid`), removing/hiding Socratic, Misconception, and unused extra modules cleanly from routes/UI, and passing full **Pytest + Vitest + Playwright E2E** verification.

**Architecture:**
1. **Instant Client-Side Math + Multi-Framework Backend Synergy:** A lightweight synchronous client snapshot engine (`computeLiveSandboxSnapshot`) built on `QuantumStatevector` computes exact statevectors, probabilities, step-by-step intermediate states, and $O(N \cdot 2^N)$ partial-trace Bloch vectors (`x, y, z, purity, magnitude`) in `< 1 ms` for `1–10` qubits on every drag, drop, move, or slider change—driving 60 fps UI sync without network latency—while the Python FastAPI multi-framework backends handle explicit runs, shot sampling, `> 12` qubit workloads, formal equivalence verification, and Qiskit-backed unitary synthesis / basis decomposition.
2. **Unified 3-View Sandbox Workspace:** Make `IDEPage` (wrapped as the primary `/` Sandbox view in `App.tsx`) display **Composer + Code** above and **Probability/Amplitude Bar Chart + Live Math/Inspector + Live Bloch Sphere (+ Q-Sphere toggle)** below simultaneously, with an integrated **Decomposition & Synthesis Studio** drawer/modal.
3. **Clean Isolation of Extras (Including Socratic & Misconception):** Hide unused routes/components (`LandingPage`, `LearnPage`, `TeacherPortalPage`, `StudentPortalPage`, `PortalPage`, `LessonPlayerPage`, `VisualLessonPlayerPage`, `LessonScreen`, `CertificateVerificationPage`, `WasmTestPage`, `GlobalErwinCompanion`, `Collab*`, `TeachingHUD`, `SocraticFeedbackPanel`, `features/socratic`, `misconception.router`, `portal.router`) from active UI/API routing without deleting files until post-verification, while preserving shared `gateKnowledge.ts` and `explanationEngine.ts`.

**Tech Stack:** React 19, TypeScript, Vite, KaTeX, Three.js/SVG, FastAPI (Python 3.13), Qiskit 2.5.2 (`qiskit.synthesis`, `transpile`, `Operator`), Cirq 1.7.0, PennyLane 0.45.1, Vitest 3.2.7, Pytest, Playwright 1.62.1.

---

## Baseline Test Snapshot (Verified Before Any Edits)

- **Backend Pytest (`python -m pytest qualution-backend\tests --tb=short -q`):** `459 passed, 4 failed` (463 total).
  - All 43 core circuit/backend/optimization/codegen/routing/AI tests and all 17 portal tests pass.
  - The 4 failures are in `test_non_circular_students.py` (missing `dj-*` keys in `HANDWRITTEN_PREDICTIONS`) and `test_stage_m2.py` (`dj-measure-ancilla-instead-of-input` returns `matches_correct_answer`).
- **Frontend Vitest (`npm --prefix qualution-frontend run test`):** `147 passed, 4 failed` (151 files; 1,421/1,425 tests).
  - All 57 core IDE/circuit/WASM/visualization/optimization/tutor/socratic/auth test files pass.
  - The 4 failures are in non-sandbox extra modules (`assessmentEngine.test.ts`, `liveTeachingFlow.test.tsx`, `sprint-01-journey.test.tsx`, `TelemetryPortal.test.tsx`).

---

## Phase 0: Fix Existing Backend, Multi-Framework, and Socratic/Misconception Bugs

### Task 0.1: Fix Misconception Engine Baseline Failures & Route Bugs

**Files:**
- Modify: `qualution-backend/app/api/routes/misconception.py`
- Modify: `qualution-backend/app/services/socratic_loop.py`
- Modify: `qualution-backend/app/services/fact_extractor.py` (or `qualution-backend/app/services/mutation_library.py` + `qualution-backend/app/data/misconception_catalog.json`)
- Modify: `qualution-backend/tests/test_non_circular_students.py`
- Test: `qualution-backend/tests/test_misconception_routes.py`, `qualution-backend/tests/test_stage_m2.py`, `qualution-backend/tests/test_non_circular_students.py`

**What to fix:**
1. **`NameError` in `POST /misconception/socratic-reply` (`misconception.py:286, 304-311, 329-333`):** Import `nvidia_breaker, groq_breaker` from `app.services.llm_service` (or delegate to `llm_service`) so requests with `NVIDIA_API_KEY` / `GROQ_API_KEY` set never raise `NameError`.
2. **Stateless session reset in `POST /misconception/turn` (`misconception.py:162-165`):** Persist `SessionState` per `session_id` (in-memory session registry keyed by `session_id` backed by `evidence_store_service`) instead of instantiating a brand-new `SessionState` on every turn, so `turns_count`, `hint_level` (1->4), and `failing_concept_count` (prerequisite step-back) work across multi-turn conversations.
3. **Fix `dj-measure-ancilla-instead-of-input` diagnosis (`misconception_catalog.json:448-468`, `mutation_library.py:408-418`, `fact_extractor.py`):** In `fact_extractor.py`, respect explicit `measure` gate targets (only measuring the specified classical/quantum registers when `gates` contains `measure` and `circuit.measure` is `False`, rather than collapsing all qubits identically) — OR give `dj-measure-ancilla-instead-of-input` a distinct 2-qubit probe where `dj_measure_ancilla` measures `q[1]` into `c[0]` while the correct circuit measures `q[0]` into `c[0]` (yielding `P(0)=1.0` vs `P(0)=0.5, P(1)=0.5`).
4. **Update `HANDWRITTEN_PREDICTIONS` (`test_non_circular_students.py:8-20`):** Add verified independent predictions for all catalog entries (`dj-constant-vs-balanced-oracle`, `dj-omit-ancilla-hadamard`, `dj-measure-ancilla-instead-of-input`, `qaoa-*`, `vqe-*`).

**Verification:**
Run: `python -m pytest qualution-backend\tests\test_non_circular_students.py qualution-backend\tests\test_stage_m2.py qualution-backend\tests\test_misconception_routes.py -v`
Expected: `PASS` (0 failures).

---

### Task 0.2: Fix Tutor SSE Streaming & Frontend/Backend Route Alignment

**Files:**
- Modify: `qualution-frontend/src/features/tutor/providers/nvidiaTutor.ts:158-177`
- Modify: `qualution-frontend/src/features/socratic/socraticClient.ts` (align with `/api/v1/misconception/*` or keep compatible adapter)
- Modify: `qualution-frontend/src/components/learning/SocraticFeedbackPanel.tsx`
- Modify: `qualution-frontend/src/services/marioEngineApi.ts` -> extract `fetchSocraticReply`, `submitSocraticTurn`, `fetchSocraticExperiment` into `qualution-frontend/src/api/misconceptionApi.ts`
- Test: `qualution-frontend/src/features/tutor/tutorEngine.test.ts`

**What to fix:**
1. **`nvidiaTutor.ts` SSE parsing:** Handle `event: status` (`parsed.stage`, `parsed.message`) and `event: delta` (`parsed.text`) alongside legacy `parsed.status`/`parsed.delta`, and pass through the requested `mode` instead of hardcoding `mode: 'explain'`.
2. **Decouple Socratic API from Mario module:** Move `fetchSocraticReply`, `submitSocraticTurn`, `fetchSocraticExperiment` into `src/api/misconceptionApi.ts` (re-exporting from `marioEngineApi.ts` temporarily for backwards compatibility with `MarioEngineComponents.test.tsx`).

**Verification:**
Run: `npm --prefix qualution-frontend run test -- src/features/tutor/tutorEngine.test.ts src/components/tutor/TutorPanel.test.tsx`
Expected: `PASS`.

---

### Task 0.3: Harden Multi-Framework Backends & Fix `transpiled_instructions` Pipeline

**Files:**
- Modify: `qualution-backend/app/services/qiskit_service.py`
- Modify: `qualution-backend/app/backends/qiskit_backend.py:40-54`
- Modify: `qualution-backend/app/backends/nvidia_backend.py:57-66`
- Modify: `qualution-backend/app/backends/pennylane_backend.py`
- Modify: `qualution-backend/app/backends/cirq_backend.py`
- Modify: `qualution-backend/app/schemas/circuit_run.py`
- Modify: `qualution-backend/app/services/circuit_run_service.py`
- Test: `qualution-backend/tests/test_pennylane_backend.py`, `qualution-backend/tests/test_cirq_backend.py`, `qualution-backend/tests/integration/test_unified_run.py`

**What to fix:**
1. **Unify `transpiled_instructions`:** Populate `transpiled_instructions = get_transpiled_instructions(qc)` in `QiskitAerBackend.simulate` and `NvidiaCuQuantumBackend.simulate`. Add `transpiled_instructions: Optional[List[Dict[str, Any]]] = None` to `CircuitRunResponse` and wire it in `CircuitRunService.run_circuit_workflow` when `circuit.topology` (or basis decomposition) is applied.
2. **Auto-decompose extended gates for PennyLane & Cirq:** Add a shared helper `normalize_circuit_for_gate_set(circuit, allowed_gates)` using Qiskit `transpile(to_qiskit_circuit(circuit_no_meas), basis_gates=['rx', 'ry', 'rz', 'cx', 'cz', 'h', 'x', 'y', 'z', 's', 't', 'swap'])` whenever a circuit uses gates outside PennyLane/Cirq's 12-gate direct map (`sx`, `sdg`, `tdg`, `p`, `ccx`, `cp`, `crx`, `cry`, `crz`, `ch`), so switching backends between `Qiskit Aer`, `PennyLane`, and `Cirq` never crashes on valid Composer gates!
3. **Preserve Server Auto-Routing & Multi-Qubit Bloch across all Backends:** Ensure `IDEPage` passes `selectedBackend` cleanly (`'auto'` stays `'auto'`), and `CircuitRunService` skips `bloch` only for stabilizer/MPS backends (`"clifford_stabilizer"`, `"qiskit_aer_stabilizer"`, `"qiskit_aer_mps"`). Also ensure `PennyLaneBackend.statevector()` and `CirqBackend.statevector()` return per-qubit `bloch_qubits` via `statevector_service.calculate_bloch_vectors` for parity with `QiskitAerBackend`.

**Verification:**
Run: `python -m pytest qualution-backend\tests\test_pennylane_backend.py qualution-backend\tests\test_cirq_backend.py qualution-backend\tests\test_backend_abstraction.py qualution-backend\tests\integration\test_unified_run.py -v`
Expected: `PASS` (including `sx`/`ccx`/`crz` circuits executed on PennyLane & Cirq).

---

## Phase 1: Client-Side 60 fps Statevector, Reduced Bloch & Live Sync Engine

### Task 1.1: Complete Gate Set & Add Fast Synchronous `computeLiveSandboxSnapshot`

**Files:**
- Create: `qualution-frontend/src/features/circuit/liveSandboxEngine.ts`
- Modify: `qualution-frontend/src/features/circuit/statevectorEngine.ts`
- Modify: `qualution-frontend/src/features/circuit/types.ts`
- Modify: `qualution-frontend/src/features/circuit/resultNormalizer.ts`
- Test: `qualution-frontend/src/features/circuit/liveSandboxEngine.test.ts`

**What to implement:**
1. **Extend `QuantumStatevector` (`statevectorEngine.ts`):** Add fast exact matrix operations for `sx` ($\frac{1}{2}\begin{bmatrix}1+i & 1-i \\ 1-i & 1+i\end{bmatrix}$), `ccx` (Toffoli), `cp`, `crx`, `cry`, `crz`, `ch`, and `custom` (expanding `sub_circuit` recursively).
2. **Add `computeBlochVectorsFromStatevector(real, imag, numQubits)`:** Exact $O(N \cdot 2^N)$ partial trace without allocating density matrices:
   - $x_q = 2 \sum (\text{re}_0 \text{re}_1 + \text{im}_0 \text{im}_1)$
   - $y_q = 2 \sum (\text{re}_0 \text{im}_1 - \text{im}_0 \text{re}_1)$
   - $z_q = \sum (|\psi_{i_0}|^2 - |\psi_{i_1}|^2)$
   - `magnitude` $= \sqrt{x_q^2 + y_q^2 + z_q^2}$, `purity` $= (1 + x_q^2 + y_q^2 + z_q^2)/2$, plus $2\times 2$ reduced density matrix $\rho_q$ and von Neumann entropy $S(\rho_q)$.
   - Note bit-order consistency: match `statevector_service.py` (Qiskit little-endian qubit indexing `q_0` = LSB `1 << q` vs bitstring `q_{n-1}...q_0`). Add a unit test verifying exact parity against known Qiskit reference vectors (`|+⟩`, `|i⟩`, Bell `(|00⟩+|11⟩)/√2` where `purity=0.5, x=y=z=0`, and `Rx(θ)|0⟩`).
3. **Add `computeLiveSandboxSnapshot(circuit, options)` (`liveSandboxEngine.ts`):**
   - For `qubits <= 10` (sync `< 1 ms`): runs initial `|0...0⟩` + chronological gate-by-gate evolution (`steps[]`), returning `statevector`, `probabilities`, `bloch`, `blochQubits`, `reducedDensityMatrices`, `timelineSteps` (including per-step numeric gate matrix & statevector before/after), and `entanglementSummary` (`isEntangled`, max entropy).
   - For `11 <= qubits <= 16`: debounced/final-state only; for `qubits > 16`: skips dense statevector and defers to Stabilizer / MPS / Backend Run.
4. **Update `resultNormalizer.ts`:** Populate `bloch` / `bloch_qubits` when local statevector engines return them, so offline/WASM runs also drive `BlochSphere`.

**Verification:**
Run: `npm --prefix qualution-frontend run test -- src/features/circuit/liveSandboxEngine.test.ts src/features/circuit/statevectorEngine.test.ts`
Expected: `PASS`.

---

## Phase 2: Unified "Zero-to-Circuit" Visual Sandbox UI

### Task 2.1: Sandbox-First Entry & Clean Isolation of Unused Extras

**Files:**
- Modify: `qualution-frontend/src/App.tsx`
- Modify: `qualution-frontend/src/components/layout/Header.tsx`
- Modify: `qualution-frontend/src/components/layout/CommandPalette.tsx`
- Test: `qualution-frontend/src/App.test.tsx`

**What to implement:**
1. **`App.tsx` default route:** Change default route (`App.tsx:200`) to `'ide'` (Zero-to-Circuit Visual Sandbox) and remove/hide extra route switches (`landing`, `learn`, `lesson-screen`, `theory-lesson`, `player`, `teacher-portal`, `student-portal`, `portal`, `certificate`, `wasm-test`), `<GlobalErwinCompanion />`, and `<MarioCompanionOverlay />`. Preserve non-destructive fallback if query params exist (unless explicitly requested later to delete files).
2. **`Header.tsx` clean Sandbox navigation:**
   - Remove unused Academy/Portal/Collab/Puzzle triggers by omitting those props from `App.tsx`/`IDEPage.tsx`.
   - Expose **Hardware Topology & Basis** (`onOpenTopology`), **Decompose & Synthesize** (`onOpenSynthesis`), **Optimize** (`onOptimize`), **Backend Selector** (`Auto`, `Qiskit Aer`, `PennyLane`, `Cirq`, `Clifford Stabilizer`), **Shots**, **Run** (explicit backend verification), and **Socratic Tutor (Erwin)** (`onToggleTutor`).
3. **`IDEPage.tsx` cleanup:** Hide `TeachingHUD`, `GroverSmoothLayer`, `LessonContextBanner`, `isTheoryDocked`/`isTheoryModalOpen`, `Collab*`, `CertificateGenerationModal`, and unused `window.__qualution*` demo hooks. Keep `SocraticFeedbackPanel` and `TutorPanel` + `ErwinHybridAIAssistant`.

**Verification:**
Run: `npm --prefix qualution-frontend run test -- src/App.test.tsx src/components/layout/Header.test.tsx src/components/layout/CommandPalette.test.tsx`
Expected: `PASS`.

---

### Task 2.2: Live 3-View Synchronization, Interactive Angle/Target Editing & Phase-Aware Amplitude Chart

**Files:**
- Modify: `qualution-frontend/src/pages/IDEPage.tsx`
- Modify: `qualution-frontend/src/components/circuit/CircuitCanvas.tsx`
- Modify: `qualution-frontend/src/components/circuit/GateInspector.tsx`
- Modify: `qualution-frontend/src/components/visualization/BlochSphere.tsx`
- Modify: `qualution-frontend/src/components/visualization/StatevectorView.tsx`
- Modify: `qualution-frontend/src/components/visualization/ProbabilityHistogram.tsx`
- Modify: `qualution-frontend/src/components/layout/MathBridgePanel.tsx`
- Modify: `qualution-frontend/src/features/learning/gateKnowledge.ts`
- Test: `qualution-frontend/src/components/visualization/BlochSphere.test.tsx`, `qualution-frontend/src/components/circuit/CircuitCanvas.test.tsx`, `qualution-frontend/src/components/visualization/StatevectorView.test.tsx` (create)

**What to implement:**
1. **Immediate 3-View Sync in `IDEPage.tsx`:**
   - Compute `liveSnapshot = useMemo(() => computeLiveSandboxSnapshot(circuit), [circuit])` (plus `requestAnimationFrame` throttling for rapid slider scrubs).
   - Whenever `circuit` changes (`handleUpdateCircuit`, undo/redo, code edit, or slider change), `ProbabilityHistogram`, `StatevectorView`, `MathBridgePanel`, `BlochSphere`, and `QSphereView` immediately reflect `liveSnapshot` (unless an explicit backend shot/MPS/stabilizer run matches the current `circuitSignature`, in which case backend `counts` / `routing` telemetry are overlaid cleanly).
   - **Fix Column 3 (`IDEPage.tsx:2331, 2611`):** Render **`BlochSphere` directly in Column 3 by default** (`rightVizMode` initialized to `'bloch'`), with a clean header segmented toggle: `Bloch Sphere | Q-Sphere | Phase Disks` + expand-to-modal button. Now **Circuit Composer**, **Bloch Sphere**, and **Probability/Amplitude Bar Chart** are all live and visible side-by-side!
   - Disable Bloch's 500 ms easing transition (`instant` prop or short `80 ms` lerp) during continuous slider drags so `Rx/Ry/Rz` scrubbing rotates the Bloch vector smoothly in real time.
2. **Interactive `Rx/Ry/Rz` Angle Slider & `CNOT` Target Controls (`CircuitCanvas.tsx` + `GateInspector.tsx`):**
   - Fix `handleMoveGate` (`CircuitCanvas.tsx:220-262`) dead-code bug so dragging multi-qubit gates across wires works cleanly.
   - Enhance the inline inspector / `GateInspector` bar so selecting `Rx`, `Ry`, `Rz`, `P`, `CP`, `CRX`, `CRY`, `CRZ` immediately shows a **live range slider (`-2π` to `2π`) + numeric radian input + quick presets (`-π, -π/2, -π/4, π/4, π/2, π`)**, and selecting `CX`/`CZ`/`SWAP` lets you **Swap Control/Target** or reassign target wires in 1 click without needing `CodeEditor`.
3. **Phase-Aware Amplitude + Probability Bar Chart (`StatevectorView.tsx` & `ProbabilityHistogram.tsx`):**
   - In `StatevectorView.tsx`: Color amplitude bars by relative phase angle $\phi = \arg(\alpha_i)$ (matching Q-Sphere HSL phase colormap), show signed/phase indicator badges (e.g., `+` vs `−` vs `+i` so `|+⟩` and `|-⟩` are visually distinct!), and cap `.statevector-compatibility-layer` DOM list cleanly so multi-qubit updates never lag.
   - Allow Column 1 to switch cleanly between `Probabilities (%)` and `Amplitudes + Phase` (or show unified probability + amplitude bars).
4. **Live Linear Algebra ($U|\psi\rangle$) Math Bridge (`MathBridgePanel.tsx` + `gateKnowledge.ts`):**
   - Unify the KaTeX rendering from `features/ide/components/MathBridgePanel.tsx` into `components/layout/MathBridgePanel.tsx`.
   - Complete `GATE_KNOWLEDGE_CATALOG` for all active unitary gates (`sx`, `tdg`, `sdg`, `id`, `p`, `ccx`, `cp`, `crx`, `cry`, `crz`, `ch`).
   - Show:
     1. Current Dirac ket $|\psi\rangle$ & column vector (with exact fraction recognition `1/√2`, `1/2`, etc.).
     2. **Step-by-step Matrix Evolution** for the selected gate (or last gate): numeric `2×2` / `4×4` unitary matrix $U(\theta)$ (dynamically evaluated at active `angle` $\theta$) $\times$ $|\psi_{\text{before}}\rangle = |\psi_{\text{after}}\rangle$, plus tensor-product expansion note ($I \otimes H$, $H \otimes I$).
     3. **Entanglement & Reduced Density Matrix $\rho_q$:** Display $\rho_q = \frac{1}{2}(I + xX + yY + zZ)$, purity $\operatorname{Tr}(\rho_q^2)$, and entanglement status for 2+ qubit circuits.

**Verification:**
Run: `npm --prefix qualution-frontend run test -- src/components/visualization/BlochSphere.test.tsx src/components/circuit/CircuitCanvas.test.tsx src/components/visualization/StatevectorView.test.tsx`
Expected: `PASS`.

---

## Phase 3: Gate Decomposition & Automated Circuit Synthesis Module

### Task 3.1: Backend Unitary Decomposition & Automated Synthesis Endpoints

**Files:**
- Create: `qualution-backend/app/schemas/synthesis.py`
- Create: `qualution-backend/app/services/synthesis_service.py`
- Create: `qualution-backend/app/api/routes/synthesis.py`
- Modify: `qualution-backend/app/main.py` (mount `synthesis.router` under `/api/v1`)
- Test: `qualution-backend/tests/test_synthesis_service.py`, `qualution-backend/tests/test_synthesis_routes.py`

**What to implement:**
1. **`BASIS_PRESETS` in `synthesis_service.py`:**
   - `ibm_eagle`: `["rz", "sx", "x", "cx"]`
   - `euler_zyz`: `["rz", "ry", "cx"]`
   - `clifford_t`: `["h", "s", "sdg", "t", "tdg", "x", "z", "cx"]`
   - `cirq_cz`: `["rx", "ry", "rz", "cz"]`
2. **`POST /api/v1/synthesis/decompose`:**
   - Input: `{ circuit?: CircuitRequest, gate?: GateRequest, unitary_matrix?: ComplexMatrix, basis_set: BasisSetId, topology?: str }`
   - Uses `to_qiskit_circuit`, `OneQubitEulerDecomposer`, `TwoQubitBasisDecomposer`, and `qiskit.compiler.transpile(qc, basis_gates=..., coupling_map=..., optimization_level=1)`.
   - Extracts decomposed `gates: List[GateRequest]` (assigned valid `column` slots via DAG layering), Euler angles (for 1Q gates), before/after metrics (`gate_count`, `depth`, `two_qubit_gate_count`), OpenQASM string, and verifies unitary equivalence (`Operator(orig).equiv(Operator(decomposed), atol=1e-6)`).
3. **`POST /api/v1/synthesis/from-unitary`:**
   - Input: `{ matrix: List[List[ComplexNumber]], qubits: Literal[1, 2], basis_set: BasisSetId }`
   - Validates dimensions (`2×2` or `4×4`) and unitarity ($||U^\dagger U - I||_F < 10^{-4}$; returns clear 400 error explaining non-unitarity if invalid).
   - For 1Q (`2×2`): uses `OneQubitEulerDecomposer('ZYZ')` -> exact `[Rz(λ), Ry(θ), Rz(φ)]` + transpiled native basis circuit.
   - For 2Q (`4×4`): uses Qiskit `UnitaryGate` + `TwoQubitBasisDecomposer` (KAK Cartan, $\le 3$ `CX` gates) -> both high-level (`rz/ry/cx`) and selected native basis circuit, plus global phase & equivalence fidelity check.
4. **`POST /api/v1/synthesis/from-state`:**
   - Input: `{ amplitudes?: List[ComplexNumber], bloch?: { theta: float, phi: float }, qubits: Literal[1, 2], basis_set: BasisSetId }`
   - Normalizes target state (rejects zero-norm vector with 400), builds circuit via `StatePreparation` (`qiskit.circuit.library.StatePreparation`), decomposes via `transpile` into high-level `{ry, rz, cx}` + selected native basis gates, and verifies resulting statevector fidelity $|\langle\psi_{\text{target}}|\psi_{\text{synth}}\rangle|^2 \ge 0.9999$.

**Verification:**
Run: `python -m pytest qualution-backend\tests\test_synthesis_service.py qualution-backend\tests\test_synthesis_routes.py -v`
Expected: `PASS` (exact equivalence verified across all 4 basis presets for `H`, `T`, `SWAP`, `CCX`, custom 1Q/2Q matrices, and Bell / arbitrary Bloch states).

---

### Task 3.2: Frontend Gate Decomposition & Synthesis Studio UI + Diff/Topology Fixes

**Files:**
- Create: `qualution-frontend/src/api/synthesis.ts`
- Create: `qualution-frontend/src/components/synthesis/DecompositionSynthesisModal.tsx`
- Create: `qualution-frontend/src/components/synthesis/DecompositionSynthesisModal.css`
- Modify: `qualution-frontend/src/pages/IDEPage.tsx` (wire Header button, `originalExecutionTimeMs` to `OptimizationStudio`, and `"Load onto Composer"`)
- Modify: `qualution-frontend/src/components/layout/Header.tsx` (wire `Decompose & Synthesize` + `Topology` triggers)
- Modify: `qualution-frontend/src/features/optimization/types.ts` (fix `buildGateDiffList` to use LCS / wire-aware diffing instead of naive array-index pairing)
- Test: `qualution-frontend/src/components/synthesis/DecompositionSynthesisModal.test.tsx`, `qualution-frontend/src/api/synthesis.test.ts`

**What to implement:**
1. **Tab 1 — Gate & Circuit Basis Decomposition:**
   - Selectable `Target Hardware Basis` (`IBM {rz, sx, x, cx}`, `Euler ZYZ {rz, ry, cx}`, `Clifford+T {h, s, t, cx}`, `Cirq {rx, ry, rz, cz}`) + optional Topology (`None`, `Linear 5Q`, `Cross 5Q`, `Heavy-Hex 16Q`).
   - Shows original circuit vs decomposed native-gate sequence (with gate-by-gate mapping, e.g., `H → Rz(π/2) · √X · Rz(π/2)`), Euler angles, depth/CNOT delta, equivalence badge (`✓ Unitary Equivalent`), and **"Apply Decomposed Circuit to Composer"**.
2. **Tab 2 — Unitary Matrix → Circuit Synthesis:**
   - 1-Qubit (`2×2`) / 2-Qubit (`4×4`) mode selector + preset library (`H`, `X`, `Y`, `Z`, `T`, `CNOT`, `CZ`, `SWAP`, `√SWAP`, `Bell Prep`, `QFT-2`) + editable complex matrix grid (`a + bi`) with live $U^\dagger U = I$ unitarity indicator.
   - Click **Synthesize Circuit** -> displays synthesized circuit, native basis decomposition, and **"Load onto Composer"** (which immediately updates Composer + Bloch Sphere + Amplitude/Phase Bar Chart!).
3. **Tab 3 — Target State $|\psi\rangle$ → Circuit Synthesis:**
   - 1-Qubit interactive Bloch $(\theta, \phi)$ sliders + 2-Qubit target state presets (`|Φ+⟩`, `|Φ-⟩`, `|Ψ+⟩`, `|Ψ-⟩`, `|+0⟩`, custom amplitudes) -> synthesizes minimal preparation circuit and loads onto Composer.
4. **Offline client fallback (`synthesis.ts`):** Include 1-qubit exact analytical ZYZ Euler decomposition (`U -> Rz · Ry · Rz` and `H/X/Y/Z/T/S -> {rz, sx, x}`) in TypeScript so 1Q synthesis & common gate decompositions still work if backend is offline.

**Verification:**
Run: `npm --prefix qualution-frontend run test -- src/components/synthesis/DecompositionSynthesisModal.test.tsx src/api/synthesis.test.ts src/components/optimization/OptimizationStudio.test.tsx`
Expected: `PASS`.

---

## Phase 4: End-to-End Automated Test Suite & Regression Verification

### Task 4.1: Add Playwright E2E Test Harness & Full Verification Suite

**Files:**
- Create: `playwright.config.ts` (root workspace, targeting `http://localhost:5173` & `http://127.0.0.1:8000`)
- Create: `tests/e2e/zero-to-circuit.spec.ts`
- Modify: `package.json` (add `"test:e2e": "playwright test"`, `"test:core": ...`)

**E2E Scenarios in `tests/e2e/zero-to-circuit.spec.ts`:**
1. **Sandbox Boot & Simultaneous 3-View Visibility:** Visiting `/` opens directly into the Sandbox with Circuit Composer, Bloch Sphere, and Probability/Amplitude Bar Chart all visible simultaneously.
2. **Instant Gate Drag Sync (`H, X, Y, Z, CNOT, Rx/Ry/Rz`):**
   - Drag `H` onto `q[0]` -> without clicking Run, Probability Bar Chart shows `50% / 50%`, Amplitude bars show `|α| = 0.707`, Bloch vector moves to `|+⟩ (+X = 1.0)`.
   - Drag `Z` after `H` -> Bloch vector flips to `|-⟩ (-X = -1.0)` and Amplitude/Phase chart highlights the `-` relative phase on `|1⟩`.
   - Select `Rx` -> scrub angle slider -> Bloch vector & probabilities update immediately.
   - Drag `CNOT (q[0], q[1])` after `H(q[0])` -> Probabilities show `|00⟩ 50%` & `|11⟩ 50%`, Bloch displays reduced-state entanglement notice (`|r| < 1, purity < 1`).
3. **Gate Decomposition & Unitary Synthesis Flow:**
   - Open Decomposition & Synthesis Studio -> decompose `H` into IBM `{rz, sx, x, cx}` -> verify `rz`, `sx` gates and equivalence badge.
   - Synthesize a `2×2` or `4×4` unitary (e.g., `Bell Prep` or `SWAP`) -> click "Load onto Composer" -> verify gates appear on Canvas and Bloch/Amplitude charts update immediately.
4. **Multi-Framework Backends & Socratic/Misconception Check:**
   - Run circuit across `Qiskit Aer`, `PennyLane`, and `Cirq` (including a gate like `sx` that triggers backend auto-decomposition).
   - Submit a query in Socratic/Erwin Tutor and verify live response without `NameError` or dropped SSE chunks.

**Final Full Verification Gate:**
1. `python -m pytest qualution-backend\tests -v` → **100% pass (0 failures)**
2. `npm --prefix qualution-frontend run test` (core + new sandbox tests, plus verifying whether extra tests are scoped cleanly) → **0 failures in sandbox/core/socratic/backend-client suites**
3. `npm --prefix qualution-frontend run build` (TypeScript check + production Vite bundle) → **exit code 0**
4. `npx playwright test` → **100% pass**

---

## Execution Handoff

Plan complete and saved to `docs/plans/2026-12-13-zero-to-circuit-sandbox.md`.

**Ready when you are:** Confirm if you approve this plan and want me to begin executing **Phase 0 → Phase 4** step-by-step (with full automated test verification after each phase).
