import math
from fastapi.testclient import TestClient
from app.main import app
from app.backends.registry import backend_registry
from app.schemas.circuit import CircuitRequest, GateRequest
from app.services.synthesis_service import synthesis_service
from app.schemas.synthesis import DecomposeRequest, UnitarySynthesisRequest, StateSynthesisRequest
from app.schemas.result import ComplexNumber

client = TestClient(app)


def _c(r: float, i: float = 0.0) -> ComplexNumber:
    return ComplexNumber(real=r, imag=i)


def test_decompose_hadamard_across_all_basis_sets():
    for basis in ["ibm_eagle", "euler_zyz", "clifford_t", "cirq_cz"]:
        res = synthesis_service.decompose(
            DecomposeRequest(
                gate=GateRequest(gate="h", targets=[0]),
                qubits=1,
                basis_set=basis,  # type: ignore[arg-type]
            )
        )
        assert res.equivalent is True
        assert res.equivalence_fidelity >= 0.9999
        assert len(res.native_circuit.gates) >= 1
        assert res.euler_angles is not None


def test_decompose_ccx_to_clifford_t_and_ibm():
    ccx_circ = CircuitRequest(
        qubits=3,
        classical_bits=3,
        gates=[GateRequest(gate="ccx", targets=[0, 1, 2])],
        measure=False,
        shots=1000,
    )
    res_ct = synthesis_service.decompose(DecomposeRequest(circuit=ccx_circ, basis_set="clifford_t"))
    assert res_ct.equivalent is True
    assert res_ct.unrolled_exact is True
    assert any(g.gate in ("t", "tdg") for g in res_ct.native_circuit.gates)

    res_ibm = synthesis_service.decompose(DecomposeRequest(circuit=ccx_circ, basis_set="ibm_eagle"))
    assert res_ibm.equivalent is True
    assert all(g.gate in ("rz", "sx", "x", "cx") for g in res_ibm.native_circuit.gates)


def test_decompose_continuous_angle_clifford_t_synthesizes():
    circ = CircuitRequest(
        qubits=1,
        classical_bits=1,
        gates=[GateRequest(gate="rx", targets=[0], angle=0.37)],
        measure=False,
        shots=1000,
    )
    res = synthesis_service.decompose(DecomposeRequest(circuit=circ, basis_set="clifford_t"))
    assert res.equivalent is True
    assert res.equivalence_fidelity >= 0.9999
    assert all(g.gate in ("h", "s", "sdg", "t", "tdg", "x", "z", "cx") for g in res.native_circuit.gates)
    assert len(res.native_circuit.gates) > 1


def test_synthesize_1q_and_2q_unitary_matrices():
    inv_sqrt2 = 1.0 / math.sqrt(2.0)
    h_mat = [
        [_c(inv_sqrt2), _c(inv_sqrt2)],
        [_c(inv_sqrt2), _c(-inv_sqrt2)],
    ]
    res_1q = synthesis_service.synthesize_from_unitary(
        UnitarySynthesisRequest(matrix=h_mat, qubits=1, basis_set="ibm_eagle")
    )
    assert res_1q.equivalent is True
    assert res_1q.equivalence_fidelity >= 0.9999
    assert res_1q.euler_angles is not None
    assert math.isclose(res_1q.euler_angles.theta, math.pi / 2, abs_tol=1e-4)

    # 2-qubit SWAP unitary
    swap_mat = [
        [_c(1), _c(0), _c(0), _c(0)],
        [_c(0), _c(0), _c(1), _c(0)],
        [_c(0), _c(1), _c(0), _c(0)],
        [_c(0), _c(0), _c(0), _c(1)],
    ]
    res_2q = synthesis_service.synthesize_from_unitary(
        UnitarySynthesisRequest(matrix=swap_mat, qubits=2, basis_set="ibm_eagle")
    )
    assert res_2q.equivalent is True
    assert res_2q.decomposed_metrics.two_qubit_gate_count <= 3


def test_synthesize_from_unitary_rejects_non_unitary():
    bad_mat = [
        [_c(1), _c(1)],
        [_c(0), _c(1)],
    ]
    resp = client.post(
        "/api/v1/synthesis/from-unitary",
        json={"matrix": [[{"real": c.real, "imag": c.imag} for c in r] for r in bad_mat], "qubits": 1, "basis_set": "ibm_eagle"},
    )
    assert resp.status_code == 400
    assert "not unitary" in resp.json()["detail"].lower()


def test_synthesize_from_state_bloch_and_bell():
    # 1Q |i> state via Bloch theta=pi/2, phi=pi/2
    res_bloch = synthesis_service.synthesize_from_state(
        StateSynthesisRequest(bloch={"theta": math.pi / 2, "phi": math.pi / 2}, qubits=1, basis_set="euler_zyz")
    )
    assert res_bloch.equivalent is True
    assert res_bloch.equivalence_fidelity >= 0.999

    # 2Q Bell state (|00> + |11>)/sqrt(2)
    inv_sqrt2 = 1.0 / math.sqrt(2.0)
    res_bell = synthesis_service.synthesize_from_state(
        StateSynthesisRequest(
            amplitudes=[_c(inv_sqrt2), _c(0), _c(0), _c(inv_sqrt2)],
            qubits=2,
            basis_set="ibm_eagle",
        )
    )
    assert res_bell.equivalent is True
    assert res_bell.equivalence_fidelity >= 0.999


def test_pennylane_and_cirq_execute_extended_gates_via_auto_decompose():
    circ = CircuitRequest(
        qubits=3,
        classical_bits=3,
        gates=[
            GateRequest(gate="sx", targets=[0]),
            GateRequest(gate="sx", targets=[0]),  # |1> on q0
            GateRequest(gate="x", targets=[1]),   # |1> on q1
            GateRequest(gate="ccx", targets=[0, 1, 2]),  # |111>
        ],
        measure=False,
        shots=100,
    )
    pl_res = backend_registry.get("pennylane").statevector(circ)
    cirq_res = backend_registry.get("cirq").statevector(circ)
    assert math.isclose(pl_res.probabilities["111"], 1.0, abs_tol=1e-4)
    assert math.isclose(cirq_res.probabilities["111"], 1.0, abs_tol=1e-4)
