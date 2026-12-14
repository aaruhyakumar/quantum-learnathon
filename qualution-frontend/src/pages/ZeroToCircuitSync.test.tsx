import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { IDEPage } from './IDEPage';
import * as circuitApi from '../api/circuitApi';

vi.mock('@monaco-editor/react', () => ({
  default: ({ value, onChange }: { value: string; onChange?: (val: string) => void }) => (
    <textarea
      data-testid="monaco-mock-textarea"
      value={value}
      onChange={(e) => onChange && onChange(e.target.value)}
    />
  ),
}));

describe('Zero-to-Circuit Visual Sandbox Live 3-View Synchronization', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(circuitApi, 'checkReadiness').mockResolvedValue({
      status: 'ready',
      ready: true,
      dependencies: {},
    });
  });

  it('immediately updates Composer, Bloch Sphere, and Probability/Amplitude Bar Charts when dragging/inserting gates without clicking Run', async () => {
    const runSpy = vi.spyOn(circuitApi, 'runCircuit');

    render(
      <IDEPage
        initialCircuit={{
          qubits: 2,
          classical_bits: 2,
          gates: [],
          measure: false,
          shots: 1000,
        }}
      />
    );

    // Initially all 3 views are visible simultaneously (Probabilities, Statevector Amplitudes, Bloch Sphere)
    expect(screen.getByTestId('probability-histogram')).toBeInTheDocument();
    expect(screen.getByTestId('statevector-view')).toBeInTheDocument();
    expect(screen.getByTestId('bloch-sphere-multi')).toBeInTheDocument();

    // Insert Hadamard on q[0] (double-click palette gate -> updates circuit immediately)
    fireEvent.doubleClick(screen.getByTestId('palette-gate-h'));

    // Without calling runCircuit, probabilities update to 50% |00> and 50% |01> (q0=LSB)
    await waitFor(() => {
      expect(screen.getByTestId('hist-row-00')).toHaveTextContent('50.0%');
      expect(screen.getByTestId('hist-row-01')).toHaveTextContent('50.0%');
    });
    // Bloch sphere q[0] immediately moves to |+> (x = 1.000)
    expect(screen.getByTestId('bloch-sphere-q0')).toHaveTextContent('1.000');
    expect(runSpy).not.toHaveBeenCalled();

    // Insert CNOT -> Bell state entanglement updates all 3 views immediately
    fireEvent.doubleClick(screen.getByTestId('palette-gate-cx'));
    await waitFor(() => {
      expect(screen.getByTestId('hist-row-00')).toHaveTextContent('50.0%');
      expect(screen.getByTestId('hist-row-11')).toHaveTextContent('50.0%');
      expect(screen.getByTestId('bloch-entangled-notice')).toBeInTheDocument();
    });
    expect(runSpy).not.toHaveBeenCalled();
  });

  it('updates Bloch Sphere and Probabilities smoothly when scrubbing Rx angle slider', async () => {
    render(
      <IDEPage
        initialCircuit={{
          qubits: 1,
          classical_bits: 1,
          gates: [],
          measure: false,
          shots: 1000,
        }}
      />
    );

    fireEvent.doubleClick(screen.getByTestId('palette-gate-rx'));
    const slider = await screen.findByTestId('inspector-angle-slider');
    // Set Rx(pi) -> flips |0> to |1> (z = -1.000, P(1) = 100%)
    fireEvent.change(slider, { target: { value: String(Math.PI) } });

    await waitFor(() => {
      expect(screen.getByTestId('hist-row-1')).toHaveTextContent('100.0%');
      expect(screen.getByTestId('bloch-coord-z')).toHaveTextContent('-1.000');
    });
  });
});
