import type { CircuitRequest } from '../circuit/types';
import type { OptimizationResponse } from '../../api/optimization';

export interface OptimizationState {
  isOpen: boolean;
  status: 'idle' | 'analyzing' | 'success' | 'error';
  data: OptimizationResponse | null;
  error: string | null;
  selectedGateIndex: number | null;
}

export interface GateDiffItem {
  id: string;
  type: 'unchanged' | 'removed' | 'combined' | 'modified' | 'added';
  originalGate?: {
    gate: string;
    targets: number[];
    angle?: number;
  };
  optimizedGate?: {
    gate: string;
    targets: number[];
    angle?: number;
  };
  passName?: string;
  description?: string;
}

/**
 * Compare original vs optimized gates using LCS sequence alignment so early cancellations
 * do not shift every subsequent unchanged gate into a false "modified" diff.
 */
export function buildGateDiffList(
  original?: CircuitRequest,
  optimized?: CircuitRequest,
  passes?: string[]
): GateDiffItem[] {
  const origGates = original?.gates || [];
  const optGates = optimized?.gates || [];
  const appliedPasses = passes || [];
  const m = origGates.length;
  const n = optGates.length;

  const isSameGate = (a: (typeof origGates)[number], b: (typeof optGates)[number]) => {
    const aName = (a.gate || (a as any).type || '').toLowerCase();
    const bName = (b.gate || (b as any).type || '').toLowerCase();
    if (aName !== bName) return false;
    if (JSON.stringify(a.targets || []) !== JSON.stringify(b.targets || [])) return false;
    const aAng = a.angle ?? null;
    const bAng = b.angle ?? null;
    if (aAng === null && bAng === null) return true;
    if (aAng === null || bAng === null) return false;
    return Math.abs(aAng - bAng) < 1e-5;
  };

  // DP table for LCS
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (isSameGate(origGates[i], optGates[j])) {
        dp[i][j] = 1 + dp[i + 1][j + 1];
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const diffs: GateDiffItem[] = [];
  let i = 0;
  let j = 0;
  let diffIdx = 0;

  while (i < m || j < n) {
    if (i < m && j < n && isSameGate(origGates[i], optGates[j])) {
      diffs.push({
        id: `diff-${diffIdx++}`,
        type: 'unchanged',
        originalGate: origGates[i],
        optimizedGate: optGates[j],
      });
      i++;
      j++;
    } else if (
      i < m &&
      j < n &&
      dp[i + 1][j] === dp[i][j + 1] &&
      (origGates[i].gate || '').toLowerCase() === (optGates[j].gate || '').toLowerCase() &&
      JSON.stringify(origGates[i].targets || []) === JSON.stringify(optGates[j].targets || [])
    ) {
      diffs.push({
        id: `diff-${diffIdx++}`,
        type: 'combined',
        originalGate: origGates[i],
        optimizedGate: optGates[j],
        description: `Combined rotation angle (${origGates[i].angle?.toFixed(3) ?? ''} → ${optGates[j].angle?.toFixed(3) ?? ''})`,
      });
      i++;
      j++;
    } else if (i < m && (j === n || dp[i + 1][j] >= dp[i][j + 1])) {
      const origName = (origGates[i].gate || (origGates[i] as any).type || 'gate').toUpperCase();
      diffs.push({
        id: `diff-${diffIdx++}`,
        type: 'removed',
        originalGate: origGates[i],
        description: `Cancelled or reduced redundant ${origName} via ${appliedPasses[0] || 'algebraic simplification'}`,
      });
      i++;
    } else if (j < n) {
      const optName = (optGates[j].gate || (optGates[j] as any).type || 'gate').toUpperCase();
      diffs.push({
        id: `diff-${diffIdx++}`,
        type: 'added',
        optimizedGate: optGates[j],
        description: `Optimized synthesis transformation (${optName})`,
      });
      j++;
    }
  }

  return diffs;
}
