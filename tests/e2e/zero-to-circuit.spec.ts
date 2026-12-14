import { test, expect, type Page } from '@playwright/test';

async function attachErrorCollectors(page: Page) {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });
  page.on('pageerror', (err) => {
    pageErrors.push(String(err));
  });

  return { consoleErrors, pageErrors };
}

test.describe('Zero-to-Circuit Visual Sandbox E2E', () => {
  test('opens directly into Sandbox with 3 synchronized views and real-time drag-drop + Rx slider updates', async ({ page }) => {
    const { consoleErrors, pageErrors } = await attachErrorCollectors(page);

    await page.goto('/');

    // Requirement 1: Opens directly into IDE Sandbox without Landing / Socratic / Mario / Tutor overlays
    await expect(page.getByTestId('ide-page')).toBeVisible();
    await expect(page.getByTestId('header-tutor-btn')).toHaveCount(0);
    await expect(page.getByTestId('circuit-renderer')).toBeVisible();
    await expect(page.getByTestId('probability-histogram')).toBeVisible();
    await expect(page.getByTestId('statevector-view')).toBeVisible();
    await expect(page.getByTestId('bloch-sphere-multi')).toBeVisible();

    // Ensure Set up and run button is completely unclipped even on a compact 1280px laptop width
    await page.setViewportSize({ width: 1280, height: 760 });
    const runBox = await page.getByTestId('setup-and-run-btn').boundingBox();
    expect(runBox).not.toBeNull();
    expect(runBox!.x + runBox!.width).toBeLessThanOrEqual(1280);
    await page.setViewportSize({ width: 1440, height: 900 });

    // Clear initial Bell circuit so we start from |00>
    await page.getByTestId('btn-clear-circuit').click();
    await expect(page.getByTestId('hist-row-00')).toContainText('100.0%');

    // Drag-and-drop Hadamard (H) onto q[0], col 0
    await page.getByTestId('palette-gate-h').dragTo(page.getByTestId('slot-0-0'));
    await expect(page.getByTestId('placed-gate-h-0')).toBeVisible();

    // Immediate sync without clicking "Set up and run"
    await expect(page.getByTestId('hist-row-00')).toContainText('50.0%');
    await expect(page.getByTestId('hist-row-01')).toContainText('50.0%');
    await expect(page.getByTestId('bloch-sphere-q0')).toContainText('1.000');

    // Drag-and-drop CNOT (CX) onto q[0], col 1 -> creates Bell pair (|00> + |11>)/sqrt(2)
    await page.getByTestId('palette-gate-cx').dragTo(page.getByTestId('slot-0-1'));
    await expect(page.getByTestId('placed-gate-cx-1').first()).toBeVisible();
    await expect(page.getByTestId('hist-row-00')).toContainText('50.0%');
    await expect(page.getByTestId('hist-row-11')).toContainText('50.0%');
    await expect(page.getByTestId('bloch-entangled-notice')).toBeVisible();

    // Clear and test continuous Rx slider sync on single qubit
    await page.getByTestId('btn-clear-circuit').click();
    await page.getByTestId('btn-remove-wire').click();
    await page.getByTestId('palette-gate-rx').dragTo(page.getByTestId('slot-0-0'));

    const slider = page.getByTestId('inspector-angle-slider');
    await expect(slider).toBeVisible();
    await slider.fill(String(Math.PI));
    await expect(page.getByTestId('hist-row-1')).toContainText('100.0%');
    await expect(page.getByTestId('bloch-coord-z')).toContainText('-1.000');

    // Switch Column 2 to MathBridge and verify KaTeX Dirac + U|psi> + rho_q
    await page.getByTestId('statevector-mode-select').selectOption('math');
    await expect(page.getByTestId('pane-math')).toBeVisible();
    await expect(page.getByTestId('math-dirac-katex')).toBeVisible();
    await expect(page.getByTestId('math-step-evolution')).toBeVisible();
    await expect(page.getByTestId('math-reduced-density-grid')).toBeVisible();

    expect(pageErrors, `Uncaught page errors: ${pageErrors.join('\n')}`).toEqual([]);
    expect(consoleErrors, `Console errors: ${consoleErrors.join('\n')}`).toEqual([]);
  });

  test('Gate Decomposition & Automated Circuit Synthesis loads native hardware gates onto Composer', async ({ page }) => {
    const { consoleErrors, pageErrors } = await attachErrorCollectors(page);

    await page.goto('/');
    await expect(page.getByTestId('ide-page')).toBeVisible();

    // Place a single Hadamard gate on q[0] so Euler ZYZ decomposition & IBM basis unrolling are non-trivial
    await page.getByTestId('palette-gate-h').dragTo(page.getByTestId('slot-0-0'));
    await expect(page.getByTestId('placed-gate-h-0')).toBeVisible();

    // Open Decompose & Synthesize Studio
    await page.getByTestId('header-synthesis-btn').click();
    await expect(page.getByTestId('synthesis-modal')).toBeVisible();

    // Auto-decomposed H gate into default IBM Eagle basis {rz, sx, x, cx}
    await expect(page.getByTestId('synthesis-result-card')).toBeVisible();
    await expect(page.getByTestId('synthesis-result-card')).toContainText('Unitary Equivalent Verified');

    // Switch hardware basis preset to Clifford+T and Euler ZYZ
    await page.getByTestId('basis-set-select').selectOption('clifford_t');
    await expect(page.getByTestId('synthesis-result-card')).toContainText('H, S, SDG, T, TDG, X, Z, CX');

    await page.getByTestId('basis-set-select').selectOption('euler_zyz');
    await expect(page.getByTestId('synthesis-result-card')).toContainText('RY(0.50π)');

    // Switch to Unitary Matrix -> Circuit tab and synthesize preset 2x2 unitary
    await page.getByTestId('synth-tab-unitary').click();
    await expect(page.getByTestId('unitary-matrix-grid')).toBeVisible();
    await page.getByTestId('btn-synthesize-unitary').click();
    await expect(page.getByTestId('synthesis-result-card')).toContainText('Unitary Equivalent Verified');
    await expect(page.getByTestId('synthesis-result-card')).toContainText('ZYZ Euler Angles');

    // Switch to Target State |psi> -> Circuit tab and synthesize 1-qubit / 2-qubit state
    await page.getByTestId('synth-tab-state').click();
    await page.getByTestId('btn-synthesize-state').click();
    await expect(page.getByTestId('synthesis-result-card')).toBeVisible();

    // Load synthesized native basis onto Composer and verify immediate 3-view sync
    await page.getByTestId('btn-load-native-composer').click();
    await expect(page.getByTestId('synthesis-modal')).toBeHidden();
    await expect(page.getByTestId('circuit-renderer')).toBeVisible();
    await expect(page.getByTestId('probability-histogram')).toBeVisible();
    await expect(page.getByTestId('statevector-view')).toBeVisible();

    expect(pageErrors, `Uncaught page errors: ${pageErrors.join('\n')}`).toEqual([]);
    expect(consoleErrors, `Console errors: ${consoleErrors.join('\n')}`).toEqual([]);
  });

  test('executes circuit across Qiskit Aer, PennyLane, and Cirq backends with zero errors', async ({ page }) => {
    const { consoleErrors, pageErrors } = await attachErrorCollectors(page);

    await page.goto('/');
    await expect(page.getByTestId('ide-page')).toBeVisible();

    // Build Bell state so all 3 backends execute an entangling circuit
    await page.getByTestId('palette-gate-h').dragTo(page.getByTestId('slot-0-0'));
    await page.getByTestId('palette-gate-cx').dragTo(page.getByTestId('slot-0-1'));

    for (const backendLabel of ['Qiskit Aer', 'PennyLane', 'Cirq']) {
      await page.getByTestId('top-backend-btn-visible').click();
      await page.getByTestId('top-backend-dropdown-visible').getByText(backendLabel, { exact: true }).click();
      await page.getByTestId('setup-and-run-btn').click();

      await expect(page.getByTestId('footer-execution-status')).toContainText(`Ran by ${backendLabel}`, { timeout: 15_000 });
      await expect(page.getByTestId('card-statevector')).toContainText('Simulation current', { timeout: 10_000 });
      await expect(page.getByTestId('viz-error-banner')).toHaveCount(0);
    }

    expect(pageErrors, `Uncaught page errors: ${pageErrors.join('\n')}`).toEqual([]);
    expect(consoleErrors, `Console errors: ${consoleErrors.join('\n')}`).toEqual([]);
  });
});
