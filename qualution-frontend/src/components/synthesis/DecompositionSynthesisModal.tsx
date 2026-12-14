import React, { useState, useEffect, useMemo } from 'react';
import { X, Cpu, CheckCircle2, AlertTriangle, ArrowRight, Sparkles, Layers } from 'lucide-react';
import type { CircuitRequest, ComplexNumber, Gate } from '../../features/circuit/types';
import {
  BASIS_PRESET_OPTIONS,
  decomposeCircuitOrGate,
  synthesizeFromUnitary,
  synthesizeFromState,
  type BasisSetId,
  type SynthesisResponse,
} from '../../api/synthesis';
import './DecompositionSynthesisModal.css';

interface DecompositionSynthesisModalProps {
  isOpen: boolean;
  onClose: () => void;
  circuit: CircuitRequest;
  selectedGate?: Gate | null;
  selectedTopology?: string;
  onApplyCircuit: (newCircuit: CircuitRequest, label: string) => void;
}

type StudioTab = 'decompose' | 'unitary' | 'state';

const INV_SQRT2 = Math.SQRT1_2;

const UNITARY_PRESETS_1Q: Record<string, { label: string; matrix: ComplexNumber[][] }> = {
  h: {
    label: 'Hadamard (H)',
    matrix: [
      [{ real: INV_SQRT2, imag: 0 }, { real: INV_SQRT2, imag: 0 }],
      [{ real: INV_SQRT2, imag: 0 }, { real: -INV_SQRT2, imag: 0 }],
    ],
  },
  x: {
    label: 'Pauli-X',
    matrix: [
      [{ real: 0, imag: 0 }, { real: 1, imag: 0 }],
      [{ real: 1, imag: 0 }, { real: 0, imag: 0 }],
    ],
  },
  y: {
    label: 'Pauli-Y',
    matrix: [
      [{ real: 0, imag: 0 }, { real: 0, imag: -1 }],
      [{ real: 0, imag: 1 }, { real: 0, imag: 0 }],
    ],
  },
  t: {
    label: 'T Gate (π/8)',
    matrix: [
      [{ real: 1, imag: 0 }, { real: 0, imag: 0 }],
      [{ real: 0, imag: 0 }, { real: INV_SQRT2, imag: INV_SQRT2 }],
    ],
  },
};

const UNITARY_PRESETS_2Q: Record<string, { label: string; matrix: ComplexNumber[][] }> = {
  cx: {
    label: 'CNOT (CX)',
    matrix: [
      [{ real: 1, imag: 0 }, { real: 0, imag: 0 }, { real: 0, imag: 0 }, { real: 0, imag: 0 }],
      [{ real: 0, imag: 0 }, { real: 1, imag: 0 }, { real: 0, imag: 0 }, { real: 0, imag: 0 }],
      [{ real: 0, imag: 0 }, { real: 0, imag: 0 }, { real: 0, imag: 0 }, { real: 1, imag: 0 }],
      [{ real: 0, imag: 0 }, { real: 0, imag: 0 }, { real: 1, imag: 0 }, { real: 0, imag: 0 }],
    ],
  },
  swap: {
    label: 'SWAP',
    matrix: [
      [{ real: 1, imag: 0 }, { real: 0, imag: 0 }, { real: 0, imag: 0 }, { real: 0, imag: 0 }],
      [{ real: 0, imag: 0 }, { real: 0, imag: 0 }, { real: 1, imag: 0 }, { real: 0, imag: 0 }],
      [{ real: 0, imag: 0 }, { real: 1, imag: 0 }, { real: 0, imag: 0 }, { real: 0, imag: 0 }],
      [{ real: 0, imag: 0 }, { real: 0, imag: 0 }, { real: 0, imag: 0 }, { real: 1, imag: 0 }],
    ],
  },
  bell: {
    label: 'Bell Entangler (CNOT · (I⊗H))',
    matrix: [
      [{ real: INV_SQRT2, imag: 0 }, { real: INV_SQRT2, imag: 0 }, { real: 0, imag: 0 }, { real: 0, imag: 0 }],
      [{ real: 0, imag: 0 }, { real: 0, imag: 0 }, { real: INV_SQRT2, imag: 0 }, { real: -INV_SQRT2, imag: 0 }],
      [{ real: 0, imag: 0 }, { real: 0, imag: 0 }, { real: INV_SQRT2, imag: 0 }, { real: INV_SQRT2, imag: 0 }],
      [{ real: INV_SQRT2, imag: 0 }, { real: -INV_SQRT2, imag: 0 }, { real: 0, imag: 0 }, { real: 0, imag: 0 }],
    ],
  },
  sqrt_swap: {
    label: '√SWAP',
    matrix: [
      [{ real: 1, imag: 0 }, { real: 0, imag: 0 }, { real: 0, imag: 0 }, { real: 0, imag: 0 }],
      [{ real: 0, imag: 0 }, { real: 0.5, imag: 0.5 }, { real: 0.5, imag: -0.5 }, { real: 0, imag: 0 }],
      [{ real: 0, imag: 0 }, { real: 0.5, imag: -0.5 }, { real: 0.5, imag: 0.5 }, { real: 0, imag: 0 }],
      [{ real: 0, imag: 0 }, { real: 0, imag: 0 }, { real: 0, imag: 0 }, { real: 1, imag: 0 }],
    ],
  },
};

function computeUnitarityError(matrix: ComplexNumber[][]): number {
  const n = matrix.length;
  let errSq = 0;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      let sumR = 0;
      let sumI = 0;
      for (let k = 0; k < n; k++) {
        const a = matrix[k][i];
        const b = matrix[k][j];
        // conj(a) * b
        sumR += a.real * b.real + a.imag * b.imag;
        sumI += a.real * b.imag - a.imag * b.real;
      }
      const targetR = i === j ? 1 : 0;
      errSq += (sumR - targetR) ** 2 + sumI ** 2;
    }
  }
  return Math.sqrt(errSq);
}

function formatGateChip(g: Gate): string {
  const name = g.gate.toUpperCase();
  const wires = g.targets.map((t) => `q[${t}]`).join(',');
  if (typeof g.angle === 'number') {
    return `${name}(${(g.angle / Math.PI).toFixed(2)}π) ${wires}`;
  }
  return `${name} ${wires}`;
}

export const DecompositionSynthesisModal: React.FC<DecompositionSynthesisModalProps> = ({
  isOpen,
  onClose,
  circuit,
  selectedGate,
  selectedTopology = 'None (Ideal)',
  onApplyCircuit,
}) => {
  const [activeTab, setActiveTab] = useState<StudioTab>('decompose');
  const [basisSet, setBasisSet] = useState<BasisSetId>('ibm_eagle');
  const [decomposeTargetMode, setDecomposeTargetMode] = useState<'circuit' | 'selected' | 'ccx'>('circuit');

  // Unitary Matrix State
  const [unitaryQubits, setUnitaryQubits] = useState<1 | 2>(1);
  const [matrix, setMatrix] = useState<ComplexNumber[][]>(UNITARY_PRESETS_1Q.h.matrix);

  // Target State Preparation State
  const [stateQubits, setStateQubits] = useState<1 | 2>(1);
  const [blochTheta, setBlochTheta] = useState<number>(Math.PI / 2);
  const [blochPhi, setBlochPhi] = useState<number>(0);
  const [bellPreset, setBellPreset] = useState<'phi_plus' | 'phi_minus' | 'psi_plus' | 'ghz_partial'>('phi_plus');

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SynthesisResponse | null>(null);

  const unitarityError = useMemo(() => computeUnitarityError(matrix), [matrix]);
  const isMatrixUnitary = unitarityError < 1e-3;

  // Auto-run decomposition when opening on the Decompose tab or changing basis
  useEffect(() => {
    if (!isOpen || activeTab !== 'decompose') return;
    let mounted = true;
    setIsLoading(true);
    setError(null);

    const payload =
      decomposeTargetMode === 'selected' && selectedGate
        ? { gate: selectedGate, qubits: circuit.qubits, basis_set: basisSet }
        : decomposeTargetMode === 'ccx'
        ? {
            gate: { gate: 'ccx', targets: [0, 1, 2], column: 0 },
            qubits: 3,
            basis_set: basisSet,
          }
        : {
            circuit,
            basis_set: basisSet,
            topology: selectedTopology !== 'None (Ideal)' ? selectedTopology : undefined,
          };

    decomposeCircuitOrGate(payload)
      .then((res) => {
        if (mounted) {
          setResult(res);
          setIsLoading(false);
        }
      })
      .catch((err) => {
        if (mounted) {
          setError(err instanceof Error ? err.message : 'Decomposition failed');
          setIsLoading(false);
        }
      });

    return () => {
      mounted = false;
    };
  }, [isOpen, activeTab, basisSet, decomposeTargetMode, circuit, selectedGate, selectedTopology]);

  if (!isOpen) return null;

  const handleSynthesizeUnitary = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await synthesizeFromUnitary({
        matrix,
        qubits: unitaryQubits,
        basis_set: basisSet,
      });
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unitary synthesis failed');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSynthesizeState = async () => {
    setIsLoading(true);
    setError(null);
    try {
      let res: SynthesisResponse;
      if (stateQubits === 1) {
        res = await synthesizeFromState({
          bloch: { theta: blochTheta, phi: blochPhi },
          qubits: 1,
          basis_set: basisSet,
        });
      } else {
        const ampsMap: Record<string, ComplexNumber[]> = {
          phi_plus: [{ real: INV_SQRT2, imag: 0 }, { real: 0, imag: 0 }, { real: 0, imag: 0 }, { real: INV_SQRT2, imag: 0 }],
          phi_minus: [{ real: INV_SQRT2, imag: 0 }, { real: 0, imag: 0 }, { real: 0, imag: 0 }, { real: -INV_SQRT2, imag: 0 }],
          psi_plus: [{ real: 0, imag: 0 }, { real: INV_SQRT2, imag: 0 }, { real: INV_SQRT2, imag: 0 }, { real: 0, imag: 0 }],
          ghz_partial: [{ real: 0.5, imag: 0 }, { real: 0.5, imag: 0 }, { real: 0.5, imag: 0 }, { real: -0.5, imag: 0 }],
        };
        res = await synthesizeFromState({
          amplitudes: ampsMap[bellPreset],
          qubits: 2,
          basis_set: basisSet,
        });
      }
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'State synthesis failed');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSwitchUnitaryQubits = (q: 1 | 2) => {
    setUnitaryQubits(q);
    setMatrix(q === 1 ? UNITARY_PRESETS_1Q.h.matrix : UNITARY_PRESETS_2Q.bell.matrix);
    setResult(null);
  };

  return (
    <div className="synth-modal-overlay" data-testid="synthesis-modal">
      <div className="synth-modal-card">
        <div className="synth-modal-header">
          <div className="synth-title-wrap">
            <Cpu size={18} className="synth-title-icon" />
            <div>
              <h2>Gate Decomposition &amp; Automated Circuit Synthesis</h2>
              <p>Compile high-level unitaries into native hardware basis gates or synthesize circuits from math.</p>
            </div>
          </div>
          <button type="button" className="synth-close-btn" onClick={onClose} aria-label="Close Synthesis Modal">
            <X size={16} />
          </button>
        </div>

        {/* Mode Tabs + Basis Gate Selector */}
        <div className="synth-toolbar">
          <div className="synth-tabs" role="tablist">
            <button
              type="button"
              className={`synth-tab ${activeTab === 'decompose' ? 'active' : ''}`}
              onClick={() => { setActiveTab('decompose'); setError(null); }}
              data-testid="synth-tab-decompose"
            >
              <Layers size={14} />
              <span>Gate &amp; Circuit Decomposition</span>
            </button>
            <button
              type="button"
              className={`synth-tab ${activeTab === 'unitary' ? 'active' : ''}`}
              onClick={() => { setActiveTab('unitary'); setResult(null); setError(null); }}
              data-testid="synth-tab-unitary"
            >
              <Cpu size={14} />
              <span>Unitary Matrix → Circuit</span>
            </button>
            <button
              type="button"
              className={`synth-tab ${activeTab === 'state' ? 'active' : ''}`}
              onClick={() => { setActiveTab('state'); setResult(null); setError(null); }}
              data-testid="synth-tab-state"
            >
              <Sparkles size={14} />
              <span>Target State |ψ⟩ → Circuit</span>
            </button>
          </div>

          <div className="synth-basis-picker">
            <label htmlFor="basis-set-select">Target Hardware Basis:</label>
            <select
              id="basis-set-select"
              value={basisSet}
              onChange={(e) => setBasisSet(e.target.value as BasisSetId)}
              data-testid="basis-set-select"
            >
              {BASIS_PRESET_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.name} {opt.gatesLabel}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="synth-modal-body">
          {/* Tab 1: Decompose Circuit / Gate */}
          {activeTab === 'decompose' && (
            <div className="synth-controls-row">
              <span className="synth-label">Source to Decompose:</span>
              <div className="synth-pill-group">
                <button
                  type="button"
                  className={`synth-pill ${decomposeTargetMode === 'circuit' ? 'active' : ''}`}
                  onClick={() => setDecomposeTargetMode('circuit')}
                >
                  Active Composer Circuit ({circuit.gates.length} gates)
                </button>
                {selectedGate && (
                  <button
                    type="button"
                    className={`synth-pill ${decomposeTargetMode === 'selected' ? 'active' : ''}`}
                    onClick={() => setDecomposeTargetMode('selected')}
                  >
                    Selected Gate ({selectedGate.gate.toUpperCase()})
                  </button>
                )}
                <button
                  type="button"
                  className={`synth-pill ${decomposeTargetMode === 'ccx' ? 'active' : ''}`}
                  onClick={() => setDecomposeTargetMode('ccx')}
                  data-testid="decompose-ccx-preset-btn"
                >
                  Toffoli (CCX) Demo
                </button>
              </div>
            </div>
          )}

          {/* Tab 2: Unitary Matrix -> Circuit */}
          {activeTab === 'unitary' && (
            <div className="synth-unitary-section">
              <div className="synth-controls-row">
                <div className="synth-pill-group">
                  <button
                    type="button"
                    className={`synth-pill ${unitaryQubits === 1 ? 'active' : ''}`}
                    onClick={() => handleSwitchUnitaryQubits(1)}
                  >
                    1-Qubit (2×2 Unitary)
                  </button>
                  <button
                    type="button"
                    className={`synth-pill ${unitaryQubits === 2 ? 'active' : ''}`}
                    onClick={() => handleSwitchUnitaryQubits(2)}
                  >
                    2-Qubit (4×4 Unitary)
                  </button>
                </div>

                <div className="synth-preset-row">
                  <span>Presets:</span>
                  {Object.entries(unitaryQubits === 1 ? UNITARY_PRESETS_1Q : UNITARY_PRESETS_2Q).map(([k, p]) => (
                    <button
                      key={k}
                      type="button"
                      className="synth-preset-btn"
                      onClick={() => setMatrix(p.matrix)}
                      data-testid={`unitary-preset-${k}`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="synth-matrix-editor" data-testid="unitary-matrix-grid">
                {matrix.map((row, rIdx) => (
                  <div key={rIdx} className="synth-matrix-row">
                    {row.map((cell, cIdx) => (
                      <div key={cIdx} className="synth-matrix-cell">
                        <input
                          type="number"
                          step={0.05}
                          value={Number(cell.real.toFixed(4))}
                          aria-label={`U[${rIdx},${cIdx}] real`}
                          onChange={(e) => {
                            const val = parseFloat(e.target.value) || 0;
                            setMatrix((prev) =>
                              prev.map((r, ri) =>
                                ri === rIdx ? r.map((c, ci) => (ci === cIdx ? { ...c, real: val } : c)) : r
                              )
                            );
                          }}
                        />
                        <span>+</span>
                        <input
                          type="number"
                          step={0.05}
                          value={Number(cell.imag.toFixed(4))}
                          aria-label={`U[${rIdx},${cIdx}] imag`}
                          onChange={(e) => {
                            const val = parseFloat(e.target.value) || 0;
                            setMatrix((prev) =>
                              prev.map((r, ri) =>
                                ri === rIdx ? r.map((c, ci) => (ci === cIdx ? { ...c, imag: val } : c)) : r
                              )
                            );
                          }}
                        />
                        <span>i</span>
                      </div>
                    ))}
                  </div>
                ))}
              </div>

              <div className="synth-unitary-footer">
                <span className={`synth-unitary-badge ${isMatrixUnitary ? 'valid' : 'invalid'}`}>
                  {isMatrixUnitary
                    ? `✓ Unitary Valid (||U†U - I|| = ${unitarityError.toExponential(1)})`
                    : `⚠ Not Unitary (||U†U - I|| = ${unitarityError.toFixed(3)})`}
                </span>
                <button
                  type="button"
                  className="synth-primary-btn"
                  disabled={!isMatrixUnitary || isLoading}
                  onClick={handleSynthesizeUnitary}
                  data-testid="btn-synthesize-unitary"
                >
                  <Sparkles size={14} />
                  <span>{isLoading ? 'Synthesizing…' : 'Synthesize Circuit from Unitary'}</span>
                </button>
              </div>
            </div>
          )}

          {/* Tab 3: Target State |psi> -> Circuit */}
          {activeTab === 'state' && (
            <div className="synth-state-section">
              <div className="synth-controls-row">
                <div className="synth-pill-group">
                  <button
                    type="button"
                    className={`synth-pill ${stateQubits === 1 ? 'active' : ''}`}
                    onClick={() => setStateQubits(1)}
                  >
                    1-Qubit Bloch Target (θ, φ)
                  </button>
                  <button
                    type="button"
                    className={`synth-pill ${stateQubits === 2 ? 'active' : ''}`}
                    onClick={() => setStateQubits(2)}
                  >
                    2-Qubit Entangled Target |ψ⟩
                  </button>
                </div>
              </div>

              {stateQubits === 1 ? (
                <div className="synth-bloch-sliders">
                  <label>
                    Polar θ = {(blochTheta / Math.PI).toFixed(2)}π rad ({Math.round((blochTheta * 180) / Math.PI)}°)
                    <input
                      type="range"
                      min={0}
                      max={Math.PI}
                      step={Math.PI / 24}
                      value={blochTheta}
                      onChange={(e) => setBlochTheta(parseFloat(e.target.value))}
                    />
                  </label>
                  <label>
                    Azimuth Phase φ = {(blochPhi / Math.PI).toFixed(2)}π rad ({Math.round((blochPhi * 180) / Math.PI)}°)
                    <input
                      type="range"
                      min={0}
                      max={2 * Math.PI}
                      step={Math.PI / 24}
                      value={blochPhi}
                      onChange={(e) => setBlochPhi(parseFloat(e.target.value))}
                    />
                  </label>
                </div>
              ) : (
                <div className="synth-pill-group">
                  {[
                    { id: 'phi_plus', label: '|Φ+⟩ = (|00⟩+|11⟩)/√2' },
                    { id: 'phi_minus', label: '|Φ-⟩ = (|00⟩-|11⟩)/√2' },
                    { id: 'psi_plus', label: '|Ψ+⟩ = (|01⟩+|10⟩)/√2' },
                    { id: 'ghz_partial', label: 'Uniform Phase (|00⟩+|01⟩+|10⟩-|11⟩)/2' },
                  ].map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      className={`synth-pill ${bellPreset === p.id ? 'active' : ''}`}
                      onClick={() => setBellPreset(p.id as any)}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              )}

              <div style={{ marginTop: '12px' }}>
                <button
                  type="button"
                  className="synth-primary-btn"
                  disabled={isLoading}
                  onClick={handleSynthesizeState}
                  data-testid="btn-synthesize-state"
                >
                  <Sparkles size={14} />
                  <span>{isLoading ? 'Synthesizing…' : 'Synthesize State Preparation Circuit'}</span>
                </button>
              </div>
            </div>
          )}

          {/* Error / Result Panel */}
          {error && (
            <div className="synth-error-banner" role="alert">
              <AlertTriangle size={16} />
              <span>{error}</span>
            </div>
          )}

          {result && !isLoading && (
            <div className="synth-result-card" data-testid="synthesis-result-card">
              <div className="synth-result-header">
                <div className={`synth-equiv-badge ${result.equivalent ? 'ok' : 'warn'}`}>
                  <CheckCircle2 size={15} />
                  <span>
                    {result.equivalent
                      ? `Unitary Equivalent Verified (Fidelity ${(result.equivalence_fidelity * 100).toFixed(2)}%)`
                      : `Fidelity ${(result.equivalence_fidelity * 100).toFixed(2)}%`}
                  </span>
                </div>
                <div className="synth-metrics-strip">
                  <span>Native Gates: <strong>{result.decomposed_metrics.gate_count}</strong></span>
                  <span>Depth: <strong>{result.decomposed_metrics.depth}</strong></span>
                  <span>2Q Gates: <strong>{result.decomposed_metrics.two_qubit_gate_count}</strong></span>
                </div>
              </div>

              {result.euler_angles && (
                <div className="synth-euler-box">
                  <strong>ZYZ Euler Angles:</strong>{' '}
                  <code>
                    θ = {(result.euler_angles.theta / Math.PI).toFixed(3)}π, φ = {(result.euler_angles.phi / Math.PI).toFixed(3)}π, λ = {(result.euler_angles.lam / Math.PI).toFixed(3)}π
                  </code>
                </div>
              )}

              <div className="synth-gate-sequence">
                <div className="synth-seq-label">Native Basis Gate Sequence ({result.basis_gates.join(', ').toUpperCase()}):</div>
                <div className="synth-chips-wrap">
                  {result.native_circuit.gates.length === 0 ? (
                    <span className="synth-chip">Identity (0 gates)</span>
                  ) : (
                    result.native_circuit.gates.map((g, idx) => (
                      <React.Fragment key={idx}>
                        <span className="synth-chip">{formatGateChip(g)}</span>
                        {idx < result.native_circuit.gates.length - 1 && <ArrowRight size={12} className="synth-arrow" />}
                      </React.Fragment>
                    ))
                  )}
                </div>
              </div>

              {result.notes.length > 0 && (
                <ul className="synth-notes">
                  {result.notes.map((n, i) => (
                    <li key={i}>{n}</li>
                  ))}
                </ul>
              )}

              <div className="synth-apply-row">
                <button
                  type="button"
                  className="synth-primary-btn"
                  data-testid="btn-load-native-composer"
                  onClick={() => {
                    onApplyCircuit(result.native_circuit, `Native (${result.basis_set})`);
                    onClose();
                  }}
                >
                  Load Native Basis Circuit onto Composer
                </button>
                {activeTab !== 'decompose' && (
                  <button
                    type="button"
                    className="synth-secondary-btn"
                    data-testid="btn-load-highlevel-composer"
                    onClick={() => {
                      onApplyCircuit(result.synthesized_circuit, `Synthesized (${activeTab})`);
                      onClose();
                    }}
                  >
                    Load High-Level Euler/KAK Circuit
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
