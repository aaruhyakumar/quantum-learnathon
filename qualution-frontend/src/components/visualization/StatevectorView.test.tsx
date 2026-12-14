import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { StatevectorView } from './StatevectorView';

describe('StatevectorView (Phase-Aware Amplitude Bar Chart)', () => {
  it('renders amplitude bars with phase badges distinguishing |+> and |-> superpositions', () => {
    const invSqrt2 = Math.SQRT1_2;

    const { rerender } = render(
      <StatevectorView
        statevector={[
          { real: invSqrt2, imag: 0 },
          { real: invSqrt2, imag: 0 },
        ]}
        probabilities={{ '0': 0.5, '1': 0.5 }}
      />
    );

    const bar1Plus = screen.getByTestId('amp-bar-1').querySelector('.statevector-bar');
    expect(bar1Plus?.getAttribute('data-phase-label')).toBe('+');

    // Now render |-> = (|0> - |1>)/sqrt(2)
    rerender(
      <StatevectorView
        statevector={[
          { real: invSqrt2, imag: 0 },
          { real: -invSqrt2, imag: 0 },
        ]}
        probabilities={{ '0': 0.5, '1': 0.5 }}
      />
    );

    const bar1Minus = screen.getByTestId('amp-bar-1').querySelector('.statevector-bar');
    expect(bar1Minus?.getAttribute('data-phase-label')).toBe('−');
    expect(screen.getByTestId('amplitude-phase-legend')).toBeInTheDocument();
  });
});
