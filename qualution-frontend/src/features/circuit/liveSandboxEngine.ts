import type {
  BlochQubits,
  BlochVector,
  CircuitRequest,
  ComplexNumber,
  Gate,
  TimelineStep,
} from './types';
import {
  QuantumStatevector,
  computeBlochVectorsFromStatevector,
  dispatchGate,
  normalizeCircuit,
  type ReducedQubitState,
} from './statevectorEngine';

export interface GateMatrixInfo {
  dimension: 2 | 4;
  label: string;
  entries: ComplexNumber[][];
}

export interface LiveGateStep {
  step: number;
  gateId?: string;
  operation: string;
  targets: number[];
  angle?: number;
  gateMatrix: GateMatrixInfo | null;
  statevectorBefore: ComplexNumber[];
  statevectorAfter: ComplexNumber[];
  probabilities: Record<string, number>;
  bloch: BlochVector | null;
  blochQubits: BlochQubits;
}

export interface LiveSandboxSnapshot {
  supported: boolean;
  reason?: string;
  qubits: number;
  statevector: ComplexNumber[];
  probabilities: Record<string, number>;
  bloch: BlochVector | null;
  blochQubits: BlochQubits;
  reducedStates: Record<string, ReducedQubitState>;
  timelineSteps: TimelineStep[];
  gateSteps: LiveGateStep[];
  isEntangled: boolean;
  minPurity: number;
  maxEntropyBits: number;
  elapsedMs: number;
}

const LIVE_QUBIT_LIMIT = 10;

export function getGateNumericMatrix(gateName: string, angle: number = 0): GateMatrixInfo | null {
  const g = gateName.toLowerCase();
  const invSqrt2 = Math.SQRT1_2;
  const zero = { real: 0, imag: 0 };
  const one = { real: 1, imag: 0 };

  switch (g) {
    case 'id':
    case 'i':
      return { dimension: 2, label: 'I', entries: [[one, zero], [zero, one]] };
    case 'h':
      return {
        dimension: 2,
        label: 'H',
        entries: [
          [{ real: invSqrt2, imag: 0 }, { real: invSqrt2, imag: 0 }],
          [{ real: invSqrt2, imag: 0 }, { real: -invSqrt2, imag: 0 }],
        ],
      };
    case 'x':
      return { dimension: 2, label: 'X', entries: [[zero, one], [one, zero]] };
    case 'y':
      return {
        dimension: 2,
        label: 'Y',
        entries: [
          [zero, { real: 0, imag: -1 }],
          [{ real: 0, imag: 1 }, zero],
        ],
      };
    case 'z':
      return {
        dimension: 2,
        label: 'Z',
        entries: [
          [one, zero],
          [zero, { real: -1, imag: 0 }],
        ],
      };
    case 'sx':
      return {
        dimension: 2,
        label: '√X',
        entries: [
          [{ real: 0.5, imag: 0.5 }, { real: 0.5, imag: -0.5 }],
          [{ real: 0.5, imag: -0.5 }, { real: 0.5, imag: 0.5 }],
        ],
      };
    case 's':
      return {
        dimension: 2,
        label: 'S',
        entries: [
          [one, zero],
          [zero, { real: 0, imag: 1 }],
        ],
      };
    case 'sdg':
    case 's_dagger':
      return {
        dimension: 2,
        label: 'S†',
        entries: [
          [one, zero],
          [zero, { real: 0, imag: -1 }],
        ],
      };
    case 't':
      return {
        dimension: 2,
        label: 'T',
        entries: [
          [one, zero],
          [zero, { real: invSqrt2, imag: invSqrt2 }],
        ],
      };
    case 'tdg':
    case 't_dagger':
      return {
        dimension: 2,
        label: 'T†',
        entries: [
          [one, zero],
          [zero, { real: invSqrt2, imag: -invSqrt2 }],
        ],
      };
    case 'rx': {
      const c = Math.cos(angle * 0.5);
      const s = Math.sin(angle * 0.5);
      return {
        dimension: 2,
        label: `Rx(${(angle / Math.PI).toFixed(2)}π)`,
        entries: [
          [{ real: c, imag: 0 }, { real: 0, imag: -s }],
          [{ real: 0, imag: -s }, { real: c, imag: 0 }],
        ],
      };
    }
    case 'ry': {
      const c = Math.cos(angle * 0.5);
      const s = Math.sin(angle * 0.5);
      return {
        dimension: 2,
        label: `Ry(${(angle / Math.PI).toFixed(2)}π)`,
        entries: [
          [{ real: c, imag: 0 }, { real: -s, imag: 0 }],
          [{ real: s, imag: 0 }, { real: c, imag: 0 }],
        ],
      };
    }
    case 'rz': {
      const c = Math.cos(angle * 0.5);
      const s = Math.sin(angle * 0.5);
      return {
        dimension: 2,
        label: `Rz(${(angle / Math.PI).toFixed(2)}π)`,
        entries: [
          [{ real: c, imag: -s }, zero],
          [zero, { real: c, imag: s }],
        ],
      };
    }
    case 'p':
      return {
        dimension: 2,
        label: `P(${(angle / Math.PI).toFixed(2)}π)`,
        entries: [
          [one, zero],
          [zero, { real: Math.cos(angle), imag: Math.sin(angle) }],
        ],
      };
    case 'cx':
    case 'cnot':
      return {
        dimension: 4,
        label: 'CNOT',
        entries: [
          [one, zero, zero, zero],
          [zero, one, zero, zero],
          [zero, zero, zero, one],
          [zero, zero, one, zero],
        ],
      };
    case 'cz':
      return {
        dimension: 4,
        label: 'CZ',
        entries: [
          [one, zero, zero, zero],
          [zero, one, zero, zero],
          [zero, zero, one, zero],
          [zero, zero, zero, { real: -1, imag: 0 }],
        ],
      };
    case 'swap':
      return {
        dimension: 4,
        label: 'SWAP',
        entries: [
          [one, zero, zero, zero],
          [zero, zero, one, zero],
          [zero, one, zero, zero],
          [zero, zero, zero, one],
        ],
      };
    case 'cp':
      return {
        dimension: 4,
        label: `CP(${(angle / Math.PI).toFixed(2)}π)`,
        entries: [
          [one, zero, zero, zero],
          [zero, one, zero, zero],
          [zero, zero, one, zero],
          [zero, zero, zero, { real: Math.cos(angle), imag: Math.sin(angle) }],
        ],
      };
    default:
      return null;
  }
}

function snapshotStatevector(sv: QuantumStatevector): {
  statevector: ComplexNumber[];
  probabilities: Record<string, number>;
  reducedStates: Record<string, ReducedQubitState>;
  blochQubits: BlochQubits;
  bloch: BlochVector | null;
} {
  const total = sv.size;
  const n = sv.numQubits;
  const statevector: ComplexNumber[] = new Array(total);
  const probabilities: Record<string, number> = {};

  for (let k = 0; k < total; k++) {
    const r = Number(sv.real[k].toFixed(6));
    const c = Number(sv.imag[k].toFixed(6));
    statevector[k] = { real: r, imag: c };
    const p = sv.real[k] * sv.real[k] + sv.imag[k] * sv.imag[k];
    const bitstring = k.toString(2).padStart(n, '0');
    probabilities[bitstring] = Number(p.toFixed(6));
  }

  const reducedStates = computeBlochVectorsFromStatevector(sv.real, sv.imag, n);
  const blochQubits: BlochQubits = {};
  for (const [k, v] of Object.entries(reducedStates)) {
    blochQubits[k] = {
      x: v.x,
      y: v.y,
      z: v.z,
      purity: v.purity,
      magnitude: v.magnitude,
    };
  }
  const bloch = n === 1 && blochQubits['0'] ? { ...blochQubits['0'] } : null;

  return { statevector, probabilities, reducedStates, blochQubits, bloch };
}

/**
 * Synchronously simulates a circuit (<= 10 qubits) for 60 fps live 3-view sandbox sync:
 * Composer <-> Bloch Sphere (with reduced-state entanglement) <-> Probability/Amplitude Bar Chart.
 */
export function computeLiveSandboxSnapshot(circuit: CircuitRequest): LiveSandboxSnapshot {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const qubits = Math.max(1, circuit.qubits || 1);

  if (qubits > LIVE_QUBIT_LIMIT) {
    return {
      supported: false,
      reason: `Live 60fps preview supports up to ${LIVE_QUBIT_LIMIT} qubits (circuit has ${qubits}). Click Run for Stabilizer / MPS / Backend simulation.`,
      qubits,
      statevector: [],
      probabilities: {},
      bloch: null,
      blochQubits: {},
      reducedStates: {},
      timelineSteps: [],
      gateSteps: [],
      isEntangled: false,
      minPurity: 1,
      maxEntropyBits: 0,
      elapsedMs: 0,
    };
  }

  try {
    const normalized = normalizeCircuit(circuit);
    const sv = new QuantumStatevector(normalized.numQubits);

    let currentSnap = snapshotStatevector(sv);
    const timelineSteps: TimelineStep[] = [
      {
        step: 0,
        operation: 'initial',
        qubits: [],
        parameters: null,
        statevector: currentSnap.statevector,
        probabilities: currentSnap.probabilities,
        bloch: currentSnap.bloch,
        bloch_qubits: currentSnap.blochQubits,
      },
    ];
    const gateSteps: LiveGateStep[] = [];

    for (let idx = 0; idx < normalized.gates.length; idx++) {
      const g = normalized.gates[idx];
      const beforeSv = currentSnap.statevector;
      dispatchGate(sv, g);
      currentSnap = snapshotStatevector(sv);

      const stepNum = idx + 1;
      timelineSteps.push({
        step: stepNum,
        operation: g.type,
        qubits: g.targets,
        angle: g.angle,
        parameters: g.angle !== undefined ? { angle: g.angle } : null,
        statevector: currentSnap.statevector,
        probabilities: currentSnap.probabilities,
        bloch: currentSnap.bloch,
        bloch_qubits: currentSnap.blochQubits,
      });

      gateSteps.push({
        step: stepNum,
        gateId: g.id,
        operation: g.type,
        targets: g.targets,
        angle: g.angle,
        gateMatrix: getGateNumericMatrix(g.type, g.angle ?? 0),
        statevectorBefore: beforeSv,
        statevectorAfter: currentSnap.statevector,
        probabilities: currentSnap.probabilities,
        bloch: currentSnap.bloch,
        blochQubits: currentSnap.blochQubits,
      });
    }

    const purities = Object.values(currentSnap.reducedStates).map((r) => r.purity);
    const entropies = Object.values(currentSnap.reducedStates).map((r) => r.entropy);
    const minPurity = purities.length > 0 ? Math.min(...purities) : 1;
    const maxEntropyBits = entropies.length > 0 ? Math.max(...entropies) : 0;
    const isEntangled = qubits > 1 && minPurity < 0.99;

    const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    return {
      supported: true,
      qubits,
      statevector: currentSnap.statevector,
      probabilities: currentSnap.probabilities,
      bloch: currentSnap.bloch,
      blochQubits: currentSnap.blochQubits,
      reducedStates: currentSnap.reducedStates,
      timelineSteps,
      gateSteps,
      isEntangled,
      minPurity,
      maxEntropyBits,
      elapsedMs: Number(Math.max(0.001, t1 - t0).toFixed(3)),
    };
  } catch (err: any) {
    return {
      supported: false,
      reason: err?.message || 'Live simulation failed for circuit configuration.',
      qubits,
      statevector: [],
      probabilities: {},
      bloch: null,
      blochQubits: {},
      reducedStates: {},
      timelineSteps: [],
      gateSteps: [],
      isEntangled: false,
      minPurity: 1,
      maxEntropyBits: 0,
      elapsedMs: 0,
    };
  }
}

export function isNonUnitaryOrHelperGate(gate: Gate): boolean {
  const g = (gate.gate || '').toLowerCase();
  return ['measure', 'reset', 'barrier', 'control', 'if', 'for', 'while', 'box', 'phase_disk'].includes(g);
}
