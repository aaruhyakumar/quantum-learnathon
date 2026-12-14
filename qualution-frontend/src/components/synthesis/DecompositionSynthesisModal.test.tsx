import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DecompositionSynthesisModal } from './DecompositionSynthesisModal';
import * as synthesisApi from '../../api/synthesis';
import type { CircuitRequest } from '../../features/circuit/types';

const sampleCircuit: CircuitRequest = {
  qubits: 1,
  classical_bits: 1,
  gates: [{ id: 'g1', gate: 'h', targets: [0], column: 0 }],
  measure: false,
  shots: 1000,
};

const mockResponse: synthesisApi.SynthesisResponse = {
  basis_set: 'ibm_eagle',
  basis_gates: ['rz', 'sx', 'x', 'cx'],
  synthesized_circuit: sampleCircuit,
  native_circuit: {
    qubits: 1,
    classical_bits: 1,
    gates: [
      { id: 's0', gate: 'rz', targets: [0], angle: Math.PI / 2, column: 0 },
      { id: 's1', gate: 'sx', targets: [0], column: 1 },
      { id: 's2', gate: 'rz', targets: [0], angle: Math.PI / 2, column: 2 },
    ],
    measure: false,
    shots: 1000,
  },
  openqasm: '',
  equivalent: true,
  equivalence_fidelity: 1.0,
  euler_angles: { theta: Math.PI / 2, phi: 0, lam: Math.PI, global_phase: Math.PI / 2, basis: 'ZYZ' },
  decomposed_metrics: { gate_count: 3, depth: 3, two_qubit_gate_count: 0 },
  notes: ['Compiled to IBM Eagle/Heron native pulse basis {RZ, SX (√X), X, CX}.'],
  unrolled_exact: true,
};

describe('DecompositionSynthesisModal', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('auto-decomposes active circuit on open and loads native basis onto Composer', async () => {
    vi.spyOn(synthesisApi, 'decomposeCircuitOrGate').mockResolvedValue(mockResponse);
    const onApply = vi.fn();
    const onClose = vi.fn();

    render(
      <DecompositionSynthesisModal
        isOpen={true}
        onClose={onClose}
        circuit={sampleCircuit}
        onApplyCircuit={onApply}
      />
    );

    await waitFor(() => {
      expect(screen.getByTestId('synthesis-result-card')).toBeInTheDocument();
    });

    expect(screen.getByText(/Unitary Equivalent Verified/i)).toBeInTheDocument();
    await userEvent.click(screen.getByTestId('btn-load-native-composer'));
    expect(onApply).toHaveBeenCalledWith(mockResponse.native_circuit, 'Native (ibm_eagle)');
    expect(onClose).toHaveBeenCalled();
  });

  it('switches to Unitary Matrix tab and synthesizes preset 2x2 unitary', async () => {
    vi.spyOn(synthesisApi, 'decomposeCircuitOrGate').mockResolvedValue(mockResponse);
    const synthSpy = vi.spyOn(synthesisApi, 'synthesizeFromUnitary').mockResolvedValue(mockResponse);

    render(
      <DecompositionSynthesisModal
        isOpen={true}
        onClose={vi.fn()}
        circuit={sampleCircuit}
        onApplyCircuit={vi.fn()}
      />
    );

    await userEvent.click(screen.getByTestId('synth-tab-unitary'));
    expect(screen.getByTestId('unitary-matrix-grid')).toBeInTheDocument();

    await userEvent.click(screen.getByTestId('btn-synthesize-unitary'));
    await waitFor(() => {
      expect(synthSpy).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId('synthesis-result-card')).toBeInTheDocument();
    });
  });
});
