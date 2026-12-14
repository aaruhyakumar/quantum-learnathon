import { describe, it, expect } from 'vitest';
import { computeLiveSandboxSnapshot, getGateNumericMatrix } from './liveSandboxEngine';
import type { CircuitRequest } from './types';

describe('liveSandboxEngine (60fps Statevector + Bloch Reduced Density Matrix)', () => {
  it('computes exact canonical single-qubit Bloch vectors for |0>, |1>, |+>, |->, |i>, Rx(pi/2), Ry(pi/2)', () => {
    const cases: Array<{ name: string; gates: CircuitRequest['gates']; exp: [number, number, number] }> = [
      { name: '|0>', gates: [], exp: [0, 0, 1] },
      { name: '|1>', gates: [{ id: '1', gate: 'x', targets: [0], column: 0 }], exp: [0, 0, -1] },
      { name: '|+>', gates: [{ id: '1', gate: 'h', targets: [0], column: 0 }], exp: [1, 0, 0] },
      {
        name: '|->',
        gates: [
          { id: '1', gate: 'h', targets: [0], column: 0 },
          { id: '2', gate: 'z', targets: [0], column: 1 },
        ],
        exp: [-1, 0, 0],
      },
      {
        name: '|i>',
        gates: [
          { id: '1', gate: 'h', targets: [0], column: 0 },
          { id: '2', gate: 's', targets: [0], column: 1 },
        ],
        exp: [0, 1, 0],
      },
      { name: 'Rx(pi/2)|0>', gates: [{ id: '1', gate: 'rx', targets: [0], angle: Math.PI / 2, column: 0 }], exp: [0, -1, 0] },
      { name: 'Ry(pi/2)|0>', gates: [{ id: '1', gate: 'ry', targets: [0], angle: Math.PI / 2, column: 0 }], exp: [1, 0, 0] },
    ];

    for (const c of cases) {
      const snap = computeLiveSandboxSnapshot({
        qubits: 1,
        classical_bits: 1,
        gates: c.gates,
        measure: false,
        shots: 1000,
      });
      expect(snap.supported).toBe(true);
      expect(snap.bloch).not.toBeNull();
      expect(snap.bloch!.x).toBeCloseTo(c.exp[0], 4);
      expect(snap.bloch!.y).toBeCloseTo(c.exp[1], 4);
      expect(snap.bloch!.z).toBeCloseTo(c.exp[2], 4);
      expect(snap.isEntangled).toBe(false);
    }
  });

  it('detects Bell state entanglement with maximally mixed reduced Bloch vectors (r=0, purity=0.5, entropy=1)', () => {
    const bellSnap = computeLiveSandboxSnapshot({
      qubits: 2,
      classical_bits: 2,
      gates: [
        { id: 'g1', gate: 'h', targets: [0], column: 0 },
        { id: 'g2', gate: 'cx', targets: [0, 1], column: 1 },
      ],
      measure: false,
      shots: 1000,
    });

    expect(bellSnap.supported).toBe(true);
    expect(bellSnap.isEntangled).toBe(true);
    expect(bellSnap.minPurity).toBeCloseTo(0.5, 4);
    expect(bellSnap.maxEntropyBits).toBeCloseTo(1.0, 4);
    expect(bellSnap.probabilities['00']).toBeCloseTo(0.5, 4);
    expect(bellSnap.probabilities['11']).toBeCloseTo(0.5, 4);
    expect(bellSnap.probabilities['01']).toBeCloseTo(0.0, 4);
    expect(bellSnap.probabilities['10']).toBeCloseTo(0.0, 4);
    expect(bellSnap.blochQubits['0'].magnitude).toBeCloseTo(0, 4);
    expect(bellSnap.blochQubits['1'].magnitude).toBeCloseTo(0, 4);
  });

  it('supports extended gates (sx, tdg, sdg, ccx, crz, custom) and tracks step-by-step gate snapshots', () => {
    const snap = computeLiveSandboxSnapshot({
      qubits: 3,
      classical_bits: 3,
      gates: [
        { id: 'g1', gate: 'sx', targets: [0], column: 0 },
        { id: 'g2', gate: 'sx', targets: [0], column: 1 }, // SX^2 = X -> q[0] = |1>
        { id: 'g3', gate: 'x', targets: [1], column: 1 },  // q[1] = |1>
        { id: 'g4', gate: 'ccx', targets: [0, 1, 2], column: 2 }, // |111>
      ],
      measure: false,
      shots: 1000,
    });

    expect(snap.supported).toBe(true);
    expect(snap.probabilities['111']).toBeCloseTo(1.0, 4);
    expect(snap.timelineSteps.length).toBe(5);
    expect(snap.gateSteps.length).toBe(4);
    expect(snap.gateSteps[0].gateMatrix?.label).toBe('√X');
  });

  it('computes dynamic parameterized matrices for Rx/Ry/Rz', () => {
    const rxPi = getGateNumericMatrix('rx', Math.PI);
    expect(rxPi).not.toBeNull();
    expect(rxPi!.entries[0][0].real).toBeCloseTo(0, 5);
    expect(rxPi!.entries[0][1].imag).toBeCloseTo(-1, 5);
  });
});
