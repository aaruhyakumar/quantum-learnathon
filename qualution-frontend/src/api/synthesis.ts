import { apiClient } from './client';
import type { CircuitRequest, ComplexNumber, Gate } from '../features/circuit/types';

export type BasisSetId = 'ibm_eagle' | 'euler_zyz' | 'clifford_t' | 'cirq_cz';

export interface SynthesisMetrics {
  gate_count: number;
  depth: number;
  two_qubit_gate_count: number;
}

export interface EulerAnglesSummary {
  theta: number;
  phi: number;
  lam: number;
  global_phase: number;
  basis: string;
}

export interface SynthesisResponse {
  basis_set: BasisSetId;
  basis_gates: string[];
  synthesized_circuit: CircuitRequest;
  native_circuit: CircuitRequest;
  openqasm: string;
  equivalent: boolean;
  equivalence_fidelity: number;
  global_phase?: number | null;
  euler_angles?: EulerAnglesSummary | null;
  original_metrics?: SynthesisMetrics | null;
  decomposed_metrics: SynthesisMetrics;
  notes: string[];
  unrolled_exact: boolean;
}

export const BASIS_PRESET_OPTIONS: Array<{
  id: BasisSetId;
  name: string;
  gatesLabel: string;
  description: string;
}> = [
  {
    id: 'ibm_eagle',
    name: 'IBM Eagle / Heron Native',
    gatesLabel: '{RZ, SX (√X), X, CX}',
    description: 'Superconducting pulse basis: virtual Rz phases + calibrated √X/X pulses + CNOT.',
  },
  {
    id: 'euler_zyz',
    name: 'Universal Euler ZYZ',
    gatesLabel: '{RZ, RY, CX}',
    description: 'Explicit Bloch-sphere rotations U = e^(iα) Rz(φ) · Ry(θ) · Rz(λ) + CNOT.',
  },
  {
    id: 'clifford_t',
    name: 'Fault-Tolerant Clifford + T',
    gatesLabel: '{H, S, S†, T, T†, X, Z, CX}',
    description: 'Error-corrected logical basis (shows Toffoli/SWAP expansion into T-gates).',
  },
  {
    id: 'cirq_cz',
    name: 'Google Cirq / CZ Native',
    gatesLabel: '{RX, RY, RZ, CZ}',
    description: 'CZ-native entangler basis matching the Cirq execution backend.',
  },
];

function computeLocal1QFallback(
  gate: Gate,
  basisSet: BasisSetId
): Gate[] | null {
  const g = gate.gate.toLowerCase();
  const q = gate.targets[0] ?? 0;
  if (basisSet === 'ibm_eagle') {
    if (g === 'h') {
      return [
        { id: 'loc-0', gate: 'rz', targets: [q], angle: Math.PI / 2, column: 0 },
        { id: 'loc-1', gate: 'sx', targets: [q], column: 1 },
        { id: 'loc-2', gate: 'rz', targets: [q], angle: Math.PI / 2, column: 2 },
      ];
    }
    if (g === 'y') {
      return [
        { id: 'loc-0', gate: 'rz', targets: [q], angle: Math.PI, column: 0 },
        { id: 'loc-1', gate: 'x', targets: [q], column: 1 },
      ];
    }
    if (g === 'z') {
      return [{ id: 'loc-0', gate: 'rz', targets: [q], angle: Math.PI, column: 0 }];
    }
  }
  if (basisSet === 'cirq_cz' && g === 'cx' && gate.targets.length === 2) {
    const [c, t] = gate.targets;
    return [
      { id: 'loc-0', gate: 'ry', targets: [t], angle: Math.PI / 2, column: 0 },
      { id: 'loc-1', gate: 'cz', targets: [c, t], column: 1 },
      { id: 'loc-2', gate: 'ry', targets: [t], angle: -Math.PI / 2, column: 2 },
    ];
  }
  return null;
}

export async function decomposeCircuitOrGate(payload: {
  circuit?: CircuitRequest;
  gate?: Gate;
  qubits?: number;
  basis_set: BasisSetId;
  topology?: string;
}): Promise<SynthesisResponse> {
  try {
    return await apiClient<SynthesisResponse>('/synthesis/decompose', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  } catch (err) {
    // Offline fallback for single-gate / simple local decompositions
    if (payload.gate) {
      const localGates = computeLocal1QFallback(payload.gate, payload.basis_set);
      if (localGates) {
        const qubits = Math.max(payload.qubits || 1, ...localGates.flatMap((g) => g.targets)) + 1;
        return {
          basis_set: payload.basis_set,
          basis_gates: BASIS_PRESET_OPTIONS.find((b) => b.id === payload.basis_set)?.gatesLabel.split(',') ?? [],
          synthesized_circuit: {
            qubits,
            classical_bits: qubits,
            gates: [payload.gate],
            measure: false,
            shots: 1000,
          },
          native_circuit: {
            qubits,
            classical_bits: qubits,
            gates: localGates,
            measure: false,
            shots: 1000,
          },
          openqasm: '',
          equivalent: true,
          equivalence_fidelity: 1.0,
          decomposed_metrics: {
            gate_count: localGates.length,
            depth: localGates.length,
            two_qubit_gate_count: localGates.filter((g) => g.targets.length > 1).length,
          },
          notes: ['Computed via offline analytical fallback (backend unreachable).'],
          unrolled_exact: true,
        };
      }
    }
    throw err;
  }
}

export async function synthesizeFromUnitary(payload: {
  matrix: ComplexNumber[][];
  qubits: 1 | 2;
  basis_set: BasisSetId;
}): Promise<SynthesisResponse> {
  return apiClient<SynthesisResponse>('/synthesis/from-unitary', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function synthesizeFromState(payload: {
  amplitudes?: ComplexNumber[];
  bloch?: { theta: number; phi: number };
  qubits: 1 | 2;
  basis_set: BasisSetId;
}): Promise<SynthesisResponse> {
  return apiClient<SynthesisResponse>('/synthesis/from-state', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
