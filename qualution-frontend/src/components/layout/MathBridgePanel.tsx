import React, { useMemo } from 'react';
import katex from 'katex';
import 'katex/dist/katex.min.css';
import type { CircuitRequest, ComplexNumber, Gate } from '../../features/circuit/types';
import type { LiveSandboxSnapshot } from '../../features/circuit/liveSandboxEngine';
import './MathBridgePanel.css';

interface MathBridgePanelProps {
  circuit: CircuitRequest;
  statevector: ComplexNumber[] | null;
  liveSnapshot?: LiveSandboxSnapshot | null;
  selectedGate?: Gate | null;
}

function formatComplexLatex(real: number, imag: number): string {
  const rZero = Math.abs(real) < 1e-4;
  const iZero = Math.abs(imag) < 1e-4;
  if (rZero && iZero) return '0';

  const formatScalar = (v: number): string => {
    const abs = Math.abs(v);
    const sign = v < 0 ? '-' : '';
    if (Math.abs(abs - 1.0) < 1e-3) return `${sign}1`;
    if (Math.abs(abs - Math.SQRT1_2) < 1e-3) return `${sign}\\frac{1}{\\sqrt{2}}`;
    if (Math.abs(abs - 0.5) < 1e-3) return `${sign}\\frac{1}{2}`;
    if (Math.abs(abs - Math.sqrt(3) / 2) < 1e-3) return `${sign}\\frac{\\sqrt{3}}{2}`;
    return v.toFixed(3);
  };

  if (iZero) return formatScalar(real);
  if (rZero) {
    const abs = Math.abs(imag);
    const sign = imag < 0 ? '-' : '';
    if (Math.abs(abs - 1.0) < 1e-3) return `${sign}i`;
    if (Math.abs(abs - Math.SQRT1_2) < 1e-3) return `${sign}\\frac{i}{\\sqrt{2}}`;
    return `${formatScalar(imag)}i`;
  }
  const imagAbs = Math.abs(imag);
  const op = imag >= 0 ? '+' : '-';
  return `(${real.toFixed(2)} ${op} ${imagAbs.toFixed(2)}i)`;
}

function buildKetLatex(sv: ComplexNumber[], numQubits: number): string {
  const terms: string[] = [];
  const limit = Math.min(sv.length, 16);
  for (let idx = 0; idx < limit; idx++) {
    const amp = sv[idx];
    if (!amp) continue;
    const magSq = amp.real * amp.real + amp.imag * amp.imag;
    if (magSq < 1e-6) continue;
    const ket = `|${idx.toString(2).padStart(numQubits, '0')}\\rangle`;
    const cStr = formatComplexLatex(amp.real, amp.imag);
    if (cStr === '1') {
      terms.push(ket);
    } else if (cStr === '-1') {
      terms.push(`-${ket}`);
    } else {
      terms.push(`${cStr}${ket}`);
    }
  }
  if (terms.length === 0) return `|${'0'.repeat(numQubits)}\\rangle`;
  return terms
    .map((t, i) => (i === 0 ? t : t.startsWith('-') ? ` - ${t.slice(1)}` : ` + ${t}`))
    .join('');
}

function buildVectorLatex(sv: ComplexNumber[]): string {
  const rows = sv.slice(0, 8).map((c) => formatComplexLatex(c.real, c.imag));
  if (sv.length > 8) rows.push('\\vdots');
  return `\\begin{bmatrix} ${rows.join(' \\\\ ')} \\end{bmatrix}`;
}

function buildMatrixLatex(entries: ComplexNumber[][]): string {
  const rowStrs = entries.map((row) =>
    row.map((c) => formatComplexLatex(c.real, c.imag)).join(' & ')
  );
  return `\\begin{bmatrix} ${rowStrs.join(' \\\\ ')} \\end{bmatrix}`;
}

const ComplexSpan: React.FC<{ real: number; imag: number }> = ({ real, imag }) => {
  const isRealZero = Math.abs(real) < 1e-4;
  const isImagZero = Math.abs(imag) < 1e-4;

  if (isRealZero && isImagZero) return <span>0</span>;
  if (isRealZero) return <span>{imag > 0 ? '' : '-'}{Math.abs(imag).toFixed(3)}i</span>;
  if (isImagZero) return <span>{real.toFixed(3)}</span>;

  const sign = imag > 0 ? '+' : '-';
  return (
    <span>
      {real.toFixed(3)} {sign} {Math.abs(imag).toFixed(3)}i
    </span>
  );
};

export const MathBridgePanel: React.FC<MathBridgePanelProps> = ({
  circuit,
  statevector,
  liveSnapshot,
  selectedGate,
}) => {
  const renderKatex = (expr: string, displayMode: boolean = true) => {
    try {
      return { __html: katex.renderToString(expr, { throwOnError: false, displayMode }) };
    } catch {
      return { __html: expr };
    }
  };

  const activeStep = useMemo(() => {
    if (!liveSnapshot?.gateSteps || liveSnapshot.gateSteps.length === 0) return null;
    if (selectedGate?.id) {
      const matched = liveSnapshot.gateSteps.find((s) => s.gateId === selectedGate.id);
      if (matched) return matched;
    }
    return liveSnapshot.gateSteps[liveSnapshot.gateSteps.length - 1];
  }, [liveSnapshot, selectedGate]);

  if (!statevector || statevector.length === 0) {
    return (
      <div className="math-bridge-panel empty" data-testid="math-bridge-panel">
        <p>Run or place a gate to view the mathematical representation of the quantum state.</p>
      </div>
    );
  }

  const numQubits = circuit.qubits;
  const ketLatex = `|\\psi\\rangle = ${buildKetLatex(statevector, numQubits)}`;
  const colVecLatex = `|\\psi\\rangle = ${buildVectorLatex(statevector)}`;

  return (
    <div className="math-bridge-panel ibm-scrollbar" data-testid="math-bridge-panel">
      <div className="math-header">
        <h3>Dirac Notation (Ket)</h3>
      </div>
      <div className="math-content ket-view">
        <div
          className="math-katex-block"
          data-testid="math-dirac-katex"
          dangerouslySetInnerHTML={renderKatex(ketLatex, true)}
        />
        <div className="ket-equation visually-hidden-compat">
          <span className="psi">|ψ⟩ = </span>
          {statevector.slice(0, 16).map((amp, idx) => {
            const real = amp?.real ?? 0;
            const imag = amp?.imag ?? 0;
            if (Math.abs(real) < 1e-4 && Math.abs(imag) < 1e-4) return null;
            const binaryString = idx.toString(2).padStart(numQubits, '0');
            return (
              <span key={idx} className="ket-term">
                <span className="amplitude">(<ComplexSpan real={real} imag={imag} />)</span>
                <span className="ket-state">|{binaryString}⟩</span>
              </span>
            );
          }).filter(Boolean)}
        </div>
      </div>

      {/* Step-by-Step Linear Algebra U|psi> */}
      {activeStep && activeStep.gateMatrix && (
        <>
          <div className="math-header mt-4">
            <h3>
              Linear Algebra Step {activeStep.step}: {activeStep.gateMatrix.label} on q[{activeStep.targets.join(', ')}]
            </h3>
          </div>
          <div className="math-content" data-testid="math-step-evolution">
            {activeStep.gateMatrix.dimension === 2 && numQubits === 1 ? (
              <div
                className="math-katex-block"
                dangerouslySetInnerHTML={renderKatex(
                  `${buildMatrixLatex(activeStep.gateMatrix.entries)} ${buildVectorLatex(activeStep.statevectorBefore)} = ${buildVectorLatex(activeStep.statevectorAfter)}`,
                  true
                )}
              />
            ) : (
              <div
                className="math-katex-block"
                dangerouslySetInnerHTML={renderKatex(
                  `U_{\\text{${activeStep.gateMatrix.label}}} = ${buildMatrixLatex(activeStep.gateMatrix.entries)}, \\quad U|\\psi_{${activeStep.step - 1}}\\rangle = ${buildKetLatex(activeStep.statevectorAfter, numQubits)}`,
                  true
                )}
              />
            )}
          </div>
        </>
      )}

      <div className="math-header mt-4">
        <h3>Statevector (Column Vector)</h3>
      </div>
      <div className="math-content vector-view">
        <div
          className="math-katex-block"
          dangerouslySetInnerHTML={renderKatex(colVecLatex, true)}
        />
      </div>

      {/* Reduced Density Matrix rho_q & Entanglement Entropy */}
      {liveSnapshot?.reducedStates && Object.keys(liveSnapshot.reducedStates).length > 0 && (
        <>
          <div className="math-header mt-4">
            <h3>
              Reduced Density Matrices ρ_q{' '}
              {liveSnapshot.isEntangled ? '— Entangled (Purity < 1)' : '— Separable (Pure)'}
            </h3>
          </div>
          <div className="math-rho-grid" data-testid="math-reduced-density-grid">
            {Object.entries(liveSnapshot.reducedStates).map(([qIdx, rs]) => (
              <div key={qIdx} className="math-rho-card">
                <div className="math-rho-title">
                  <span>q[{qIdx}]</span>
                  <span>Purity: {rs.purity.toFixed(3)} · S(ρ): {rs.entropy.toFixed(3)} bit</span>
                </div>
                <div
                  className="math-katex-block small"
                  dangerouslySetInnerHTML={renderKatex(
                    `\\rho_{${qIdx}} = ${buildMatrixLatex(rs.rho)}`,
                    false
                  )}
                />
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
};
