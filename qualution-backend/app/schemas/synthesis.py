from typing import List, Optional, Literal, Dict, Any
from pydantic import BaseModel, Field
from app.schemas.circuit import CircuitRequest, GateRequest
from app.schemas.result import ComplexNumber

BasisSetId = Literal["ibm_eagle", "euler_zyz", "clifford_t", "cirq_cz"]


class DecomposeRequest(BaseModel):
    circuit: Optional[CircuitRequest] = None
    gate: Optional[GateRequest] = None
    unitary_matrix: Optional[List[List[ComplexNumber]]] = None
    qubits: Optional[int] = Field(default=None, ge=1, le=4)
    basis_set: BasisSetId = "ibm_eagle"
    topology: Optional[str] = None


class UnitarySynthesisRequest(BaseModel):
    matrix: List[List[ComplexNumber]]
    qubits: Literal[1, 2] = 1
    basis_set: BasisSetId = "ibm_eagle"


class StateSynthesisRequest(BaseModel):
    amplitudes: Optional[List[ComplexNumber]] = None
    bloch: Optional[Dict[str, float]] = None  # { theta, phi }
    qubits: Literal[1, 2] = 1
    basis_set: BasisSetId = "ibm_eagle"


class SynthesisMetrics(BaseModel):
    gate_count: int
    depth: int
    two_qubit_gate_count: int


class EulerAnglesSummary(BaseModel):
    theta: float
    phi: float
    lam: float
    global_phase: float
    basis: str = "ZYZ"


class SynthesisResponse(BaseModel):
    basis_set: BasisSetId
    basis_gates: List[str]
    synthesized_circuit: CircuitRequest
    native_circuit: CircuitRequest
    openqasm: str
    equivalent: bool
    equivalence_fidelity: float
    global_phase: Optional[float] = None
    euler_angles: Optional[EulerAnglesSummary] = None
    original_metrics: Optional[SynthesisMetrics] = None
    decomposed_metrics: SynthesisMetrics
    notes: List[str] = Field(default_factory=list)
    unrolled_exact: bool = True
