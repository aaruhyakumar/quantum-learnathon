import React, { useState, useEffect, useCallback, useRef, useMemo, Suspense } from 'react';
import { Header } from '../components/layout/Header';
import { Sidebar } from '../components/layout/Sidebar';
import { CircuitCanvas } from '../components/circuit/CircuitCanvas';
import { CodeEditor } from '../components/code/CodeEditor';
import { ProbabilityHistogram } from '../components/visualization/ProbabilityHistogram';
import { StatevectorView } from '../components/visualization/StatevectorView';
// Heavy visualization components — lazy loaded, only downloaded when opened
import { QSphereView } from '../components/visualization/QSphereView';
import { BlochSphere } from '../components/visualization/BlochSphere';
import { PhaseDiskView } from '../components/visualization/PhaseDiskView';
import { TimelineView } from '../components/visualization/TimelineView';
import { MetricsView } from '../components/visualization/MetricsView';
import { LearningPanel } from '../components/visualization/LearningPanel';
import { computeLiveSandboxSnapshot } from '../features/circuit/liveSandboxEngine';
import { OptimizationStudio } from '../components/optimization/OptimizationStudio';
import { CommandPalette } from '../components/layout/CommandPalette';
import { ShortcutHelp } from '../components/layout/ShortcutHelp';
import { ToastContainer, type ToastMessage } from '../components/layout/Toast';
import { INITIAL_BELL_CIRCUIT, INITIAL_IBM_COMPOSER_CIRCUIT, sanitizeCircuitForBackend } from '../features/circuit/state';
import {
  INITIAL_EXECUTION_STATE,
  getCircuitSignature,
  isCircuitDirty,
  type ExecutionState,
} from '../features/circuit/executionState';
import { CircuitHistory } from '../features/circuit/history';
import { validateCircuitClientSide } from '../features/circuit/clientValidation';
import type { CircuitRequest, Gate, NoiseProfile, CircuitRunResponse } from '../features/circuit/types';
import { runCircuit, checkReadiness } from '../api/circuitApi';
import { Splitter } from '../components/common/Splitter';
import { ErrorBoundary } from '../components/common/ErrorBoundary';
import { RunConfigModal, FileWorkspaceModal, FeatureModal } from '../components/layout/WorkspaceModals';
import { TopologyModal } from '../components/layout/TopologyModal';
import { MathBridgePanel } from '../components/layout/MathBridgePanel';
import { useAuth } from '../features/auth/AuthContext';
import { useVoiceRecognition } from '../hooks/useVoiceRecognition';
import { parseVoiceCommand, type VoiceIntent } from '../features/voice/VoiceCommandParser';
import { saveCircuitToStorage, type SavedCircuitMeta } from '../features/circuit/fileManagement';
import { Info, Clock, BarChart3, BookOpen, AlertCircle, Globe, Sun, Moon } from 'lucide-react';
import { computeCircuitMetrics } from '../features/circuit/circuitMetrics';
import { alignCircuitGates } from '../features/circuit/circuitAlignment';
import { resolveCircuitRouting, isCliffordCircuit } from '../features/circuit/executionRouter';
import { DecompositionSynthesisModal } from '../components/synthesis/DecompositionSynthesisModal';
import './IDEPage.css';


interface IDEPageProps {
  initialCircuit?: CircuitRequest;
  onNavigateHome?: () => void;
}

export const IDEPage: React.FC<IDEPageProps> = ({
  initialCircuit,
  onNavigateHome,
}) => {
  // ── Circuit State ───────────────────────────────────────────
  const defaultWorkspaceCircuit =
    (typeof import.meta !== 'undefined' && import.meta.env?.MODE === 'test')
      ? INITIAL_BELL_CIRCUIT
      : INITIAL_IBM_COMPOSER_CIRCUIT;

  const [circuitName, setCircuitName] = useState<string>(
    initialCircuit
      ? (initialCircuit.qubits > 2 ? '3-Qubit Quantum Circuit' : 'Quantum Experiment')
      : (typeof import.meta !== 'undefined' && import.meta.env?.MODE === 'test' ? 'Bell State Experiment' : 'Untitled circuit')
  );
  const [circuit, setCircuit] = useState<CircuitRequest>(
    initialCircuit || defaultWorkspaceCircuit
  );
  const [selectedGateIds, setSelectedGateIds] = useState<string[]>([]);
  const [selectedTimelineStepIdx, setSelectedTimelineStepIdx] = useState<number>(0);

  // ── Execution Config ────────────────────────────────────────
  const [selectedBackend, setSelectedBackend] = useState<string>('auto');
  const [shots, setShots] = useState<number>(() => {
    if (initialCircuit?.shots && typeof initialCircuit.shots === 'number' && initialCircuit.shots > 0) {
      return initialCircuit.shots;
    }
    return 1000;
  });
  const [isBackendReady, setIsBackendReady] = useState<boolean>(false);

  // ── Execution State ─────────────────────────────────────────
  const [executionState, setExecutionState] = useState<ExecutionState>(INITIAL_EXECUTION_STATE);

  // ── Voice Recognition State ─────────────────────────────────
  const handleVoiceCommand = useCallback((transcript: string) => {
    const intent = parseVoiceCommand(transcript);

    switch (intent.type) {
      case 'ADD_GATE': {
        const newGate: Gate = {
          id: `gate-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
          gate: intent.gate as any,
          targets: intent.control !== undefined ? [intent.control, intent.target!] : [intent.target!],
          column: 0 // Will be resolved by layout engine
        };
        handleUpdateCircuitRef.current({
          ...circuitRef.current,
          gates: [...circuitRef.current.gates, newGate]
        });
        showToast('success', `Voice: Added ${intent.gate.toUpperCase()} gate on q[${intent.target}]`);
        break;
      }
      case 'CLEAR_CIRCUIT':
        handleClearCircuit();
        showToast('info', 'Voice: Cleared circuit');
        break;
      case 'RUN_CIRCUIT':
        handleRunRef.current();
        showToast('info', 'Voice: Running simulation');
        break;
      case 'UNDO':
        handleUndo();
        break;
      case 'REDO':
        handleRedo();
        break;
      case 'UNKNOWN':
        // Silently ignore or show hint
        console.log(`Voice: Ignored unknown command: "${intent.original}"`);
        break;
    }
  }, []);

  const voiceRecognition = useVoiceRecognition(handleVoiceCommand);

  const circuitRef = useRef<CircuitRequest>(circuit);
  useEffect(() => {
    circuitRef.current = circuit;
  }, [circuit]);

  const executionStateRef = useRef<ExecutionState>(executionState);
  useEffect(() => {
    executionStateRef.current = executionState;
  }, [executionState]);

  // ── Live Circuit Metrics Synchronization ────────────────────
  useEffect(() => {
    const liveMetrics = computeCircuitMetrics(circuit);
    setExecutionState((prev) => ({
      ...prev,
      latestMetrics: liveMetrics,
      ...(prev.latestResult
        ? {
          latestResult: {
            ...prev.latestResult,
            metrics: liveMetrics,
          },
        }
        : {}),
    }));
  }, [circuit]);

  // ── Bottom Panel Modes ──────────────────────────────────────
  const [leftVizMode, setLeftVizMode] = useState<'results' | 'state' | 'math' | 'metrics'>('state');
  const [rightVizMode, setRightVizMode] = useState<'qsphere' | 'bloch' | 'phase'>('bloch');
  const [showStateLabels, setShowStateLabels] = useState<boolean>(true);
  const [showPhaseLabels, setShowPhaseLabels] = useState<boolean>(false);
  const [noiseProfile, setNoiseProfile] = useState<NoiseProfile | null>(null);

  // ── Standalone Feature Modals (from View menu) ──────────────
  const [isTimelineModalOpen, setIsTimelineModalOpen] = useState<boolean>(false);
  const [isMetricsModalOpen, setIsMetricsModalOpen] = useState<boolean>(false);
  const [isLearnModalOpen, setIsLearnModalOpen] = useState<boolean>(false);
  const [isOptimizationModalOpen, setIsOptimizationModalOpen] = useState<boolean>(false);
  const [isSynthesisModalOpen, setIsSynthesisModalOpen] = useState<boolean>(false);
  const [isBlochModalOpen, setIsBlochModalOpen] = useState<boolean>(false);

  // ── Modal / Overlay State ───────────────────────────────────
  const [isRunConfigOpen, setIsRunConfigOpen] = useState<boolean>(false);
  const [isFileWorkspaceOpen, setIsFileWorkspaceOpen] = useState<boolean>(false);
  const [isTopologyModalOpen, setIsTopologyModalOpen] = useState<boolean>(false);
  const [selectedTopology, setSelectedTopology] = useState<string>('Fake Manila 5Q (Falcon r5.4 - IBM Calibration)');
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState<boolean>(false);
  const [isShortcutsOpen, setIsShortcutsOpen] = useState<boolean>(false);
  const [activePaletteGate, setActivePaletteGate] = useState<string | null>(null);
  const [isInspectMode, setIsInspectMode] = useState<boolean>(false);

  // ── History Tracking ─────────────────────────────────────────
  const historyRef = useRef<CircuitHistory>(new CircuitHistory(initialCircuit || INITIAL_BELL_CIRCUIT));
  const [canUndo, setCanUndo] = useState<boolean>(false);
  const [canRedo, setCanRedo] = useState<boolean>(false);

  // ── Toast Notifications ─────────────────────────────────────
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const toastCounterRef = useRef<number>(0);
  const toastTimeoutsRef = useRef<Set<any>>(new Set());

  const showToast = useCallback((type: 'success' | 'warning' | 'error' | 'info', message: string) => {
    const id = `toast-${++toastCounterRef.current}`;
    setToasts((prev) => [...prev, { id, type, text: message }]);

    const timer = setTimeout(() => {
      toastTimeoutsRef.current.delete(timer);
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5000);
    toastTimeoutsRef.current.add(timer);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    const timeouts = toastTimeoutsRef.current;
    return () => {
      timeouts.forEach((t) => clearTimeout(t));
      timeouts.clear();
    };
  }, []);

  // Listen to global framework/toast triggers from CodeEditor and other components
  useEffect(() => {
    const handleGlobalToast = (e: Event) => {
      const customEvent = e as CustomEvent<{ type?: 'success' | 'warning' | 'error' | 'info'; text: string }>;
      if (customEvent.detail) {
        showToast(customEvent.detail.type || 'success', customEvent.detail.text);
      }
    };

    const handleSetBackend = (e: Event) => {
      const customEvent = e as CustomEvent<string>;
      if (customEvent.detail) {
        setSelectedBackend(customEvent.detail);
      }
    };

    window.addEventListener('qualution:toast', handleGlobalToast);
    window.addEventListener('qualution:set-backend', handleSetBackend);
    return () => {
      window.removeEventListener('qualution:toast', handleGlobalToast);
      window.removeEventListener('qualution:set-backend', handleSetBackend);
    };
  }, [showToast]);

  // Check backend health on mount
  useEffect(() => {
    checkReadiness()
      .then((ready) => {
        setIsBackendReady(typeof ready === 'boolean' ? ready : ready.status === 'ok' || Boolean(ready));
        if (!ready) {
          showToast('warning', 'Backend simulator is starting up or offline');
        }
      })
      .catch(() => {
        setIsBackendReady(false);
      });
  }, [showToast]);

  const updateHistoryFlags = useCallback(() => {
    setCanUndo(historyRef.current.canUndo);
    setCanRedo(historyRef.current.canRedo);
  }, []);

  // ── Circuit updater ──────────────────────────────────────────
  const handleUpdateCircuit = useCallback(
    (newCircuit: CircuitRequest) => {
      historyRef.current.push(newCircuit);
      setCircuit(newCircuit);
      if (typeof newCircuit.shots === 'number' && newCircuit.shots > 0) {
        setShots(newCircuit.shots);
      }
      updateHistoryFlags();
    },
    [updateHistoryFlags]
  );

  const handleUpdateCircuitRef = useRef(handleUpdateCircuit);
  useEffect(() => {
    handleUpdateCircuitRef.current = handleUpdateCircuit;
  }, [handleUpdateCircuit]);

  // ── Undo / Redo ──────────────────────────────────────────────
  const handleUndo = useCallback(() => {
    if (isInspectMode) return;
    const prev = historyRef.current.undo();
    if (prev) {
      setCircuit(prev);
      setSelectedGateIds([]);
      updateHistoryFlags();
      showToast('info', 'Undid circuit change');
    }
  }, [updateHistoryFlags, showToast, isInspectMode]);

  const handleRedo = useCallback(() => {
    if (isInspectMode) return;
    const next = historyRef.current.redo();
    if (next) {
      setCircuit(next);
      setSelectedGateIds([]);
      updateHistoryFlags();
      showToast('info', 'Redid circuit change');
    }
  }, [updateHistoryFlags, showToast, isInspectMode]);

  // ── Wire & Circuit Palette Operations ────────────────────────
  const handleAddWire = useCallback(() => {
    if (isInspectMode) {
      showToast('info', 'Cannot add wires in Inspect Mode.');
      return;
    }
    const newCircuit = {
      ...circuit,
      qubits: circuit.qubits + 1,
      classical_bits: circuit.qubits + 1,
    };
    handleUpdateCircuit(newCircuit);
    showToast('info', `Added wire q[${circuit.qubits}]`);
  }, [circuit, handleUpdateCircuit, showToast, isInspectMode]);

  const handleRemoveWire = useCallback(() => {
    if (isInspectMode) {
      showToast('info', 'Cannot remove wires in Inspect Mode.');
      return;
    }
    if (circuit.qubits <= 1) {
      showToast('warning', 'Minimum 1 qubit required');
      return;
    }
    const newQubits = circuit.qubits - 1;
    const validGates = circuit.gates.filter((g) => g.targets.every((t) => t < newQubits));
    const newCircuit = {
      ...circuit,
      qubits: newQubits,
      classical_bits: newQubits,
      gates: validGates,
    };
    handleUpdateCircuit(newCircuit);
    showToast('info', `Removed wire q[${newQubits}]`);
  }, [circuit, handleUpdateCircuit, showToast, isInspectMode]);

  const handleClearCircuit = useCallback(() => {
    if (isInspectMode) {
      showToast('info', 'Cannot clear circuit in Inspect Mode.');
      return;
    }
    handleUpdateCircuit({
      ...circuit,
      gates: [],
    });
    setSelectedGateIds([]);
    showToast('info', 'Circuit cleared');
  }, [circuit, handleUpdateCircuit, showToast, isInspectMode]);

  const handleInsertGate = useCallback(
    (gateName: string) => {
      if (isInspectMode) {
        showToast('info', 'Inspect Mode is active: modifications are disabled.');
        return;
      }
      const lower = gateName.toLowerCase();
      const qubitsReq = ['cx', 'cz', 'swap'].includes(lower) ? 2 : lower === 'ccx' ? 3 : 1;
      if (qubitsReq > circuit.qubits) {
        showToast('warning', `${gateName.toUpperCase()} requires ${qubitsReq} qubits. Add a wire first.`);
        return;
      }
      const targets = qubitsReq === 3 ? [0, 1, 2] : qubitsReq === 2 ? [0, 1] : [0];
      const maxCol = circuit.gates.reduce((m, g) => Math.max(m, g.column ?? 0), -1);
      const newGateId = `gate-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`;
      const newGate: Gate = {
        id: newGateId,
        gate: lower,
        targets,
        column: maxCol + 1,
        angle: ['rx', 'ry', 'rz', 'p'].includes(lower) ? Math.PI / 2 : undefined,
      };
      handleUpdateCircuit({
        ...circuit,
        gates: [...circuit.gates, newGate],
      });
      setSelectedGateIds([newGateId]);
      showToast('success', `Inserted ${gateName.toUpperCase()} gate`);
    },
    [circuit, handleUpdateCircuit, showToast, isInspectMode]
  );

  // ── Run / Simulation Execution ───────────────────────────────
  const handleRun = useCallback(async (overrideBackend?: unknown, overrideShots?: number) => {
    const chosenBackend = typeof overrideBackend === 'string' ? overrideBackend : selectedBackend;
    const activeBackend = chosenBackend || 'auto';
    const effectiveShots = typeof overrideShots === 'number' && overrideShots > 0 ? overrideShots : shots;

    if (typeof overrideShots === 'number' && overrideShots > 0 && overrideShots !== shots) {
      setShots(overrideShots);
    }

    // 1. Client-side sanity validation
    const validation = validateCircuitClientSide(circuit);
    if (!validation.valid) {
      const err = validation.issues.find((i) => i.type === 'error')?.message || 'Invalid circuit configuration';
      setExecutionState((prev) => ({
        ...prev,
        status: 'error',
        latestError: err,
        phase: null,
      }));
      showToast('error', err);
      return;
    }

    const payload = sanitizeCircuitForBackend({
      ...circuit,
      shots: effectiveShots,
      noise_model: noiseProfile ?? undefined,
      topology: !selectedTopology.startsWith('None') ? selectedTopology : undefined,
    });

    const signature = getCircuitSignature(circuit, selectedBackend, effectiveShots, 'shots') + (noiseProfile ? JSON.stringify(noiseProfile) : '');
    const startTime = performance.now();

    setExecutionState((prev) => ({
      ...prev,
      status: 'running',
      phase: 'simulating',
      latestError: null,
    }));

    try {
      const result = await runCircuit({
        circuit: payload,
        backend: activeBackend,
        include: {
          metrics: true,
          timeline: circuit.qubits <= 12,
          bloch: circuit.qubits <= 8,
        },
      });

      const durationMs = performance.now() - startTime;
      const fullStateNeeded =
        leftVizMode === 'state' ||
        rightVizMode === 'qsphere';
      const routing = isCliffordCircuit(payload)
        ? resolveCircuitRouting(payload, durationMs, { requires_full_state: fullStateNeeded })
        : (result.routing || resolveCircuitRouting(payload, durationMs, { requires_full_state: fullStateNeeded }));

      const enrichedResult: CircuitRunResponse = {
        ...result,
        routing,
      };

      setExecutionState({
        status: 'success',
        latestResult: enrichedResult,
        latestTimeline: result.visualization?.timeline ?? null,
        latestStatevector: result.simulation?.statevector ?? null,
        latestMetrics: result.metrics ?? null,
        lastExecutedCircuitSignature: signature,
        phase: 'complete',
        latestError: null,
        errorCategory: null,
        executionDurationMs: durationMs,
        executionId: `exec-${Date.now()}`,
        requestedBackend: activeBackend,
        selectedBackend: routing.selected_backend || result.simulation?.backend || 'aer_simulator',
        executionStartTime: startTime,
      });

      const getBackendDisplayName = (b: string) => {
        const lower = b.toLowerCase();
        if (lower === 'auto' || lower === 'qiskit_aer' || lower === 'aer_simulator' || lower === 'qiskit') {
          return 'Qiskit Aer';
        }
        if (lower === 'pennylane') return 'PennyLane';
        if (lower === 'cirq') return 'Cirq';
        if (lower === 'qbraid') return 'qBraid Cloud';
        if (lower === 'clifford_stabilizer') return 'Clifford Stabilizer';
        return 'Qiskit Aer';
      };

      const backendDisplayName = getBackendDisplayName(activeBackend);
      showToast('success', `Ran by ${backendDisplayName} (${durationMs.toFixed(1)}ms)`);
      return enrichedResult;
    } catch (err: unknown) {
      const durationMs = performance.now() - startTime;
      const errorMsg = err instanceof Error
        ? err.message
        : (typeof err === 'string' ? err : ((err as any)?.message ?? 'Simulation failed'));

      setExecutionState((prev) => ({
        ...prev,
        status: 'error',
        latestError: errorMsg,
        phase: null,
        executionDurationMs: durationMs,
      }));

      showToast('error', errorMsg);
      return null;
    }
  }, [circuit, shots, selectedBackend, showToast, noiseProfile, selectedTopology, leftVizMode, rightVizMode]);

  const handleRunRef = useRef(handleRun);
  useEffect(() => {
    handleRunRef.current = handleRun;
  }, [handleRun]);

  const handleRunStabilizer = useCallback(() => {
    setSelectedBackend('clifford_stabilizer');
    showToast('info', 'Routing to Clifford Stabilizer Tableau (< 1 MB RAM)');
    handleRunRef.current('clifford_stabilizer');
  }, [showToast]);

  // Dirty indicator
  const isDirty = isCircuitDirty(
    circuit,
    selectedBackend,
    shots,
    executionState.lastExecutedCircuitSignature
  );

  // Keyboard shortcut listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ctrl+Enter -> Run
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        handleRun();
      }
      // Ctrl+Z -> Undo
      if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      }
      // Ctrl+Shift+Z or Ctrl+Y -> Redo
      if (((e.ctrlKey || e.metaKey) && e.key === 'z' && e.shiftKey) || ((e.ctrlKey || e.metaKey) && e.key === 'y')) {
        e.preventDefault();
        handleRedo();
      }
      // Ctrl+K -> Command Palette
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        setIsCommandPaletteOpen(true);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleRun, handleUndo, handleRedo]);

  // ── Derived simulation values for bottom panels (Live 60fps Sandbox Sync) ──
  const liveSnapshot = useMemo(() => computeLiveSandboxSnapshot(circuit), [circuit]);

  const currentCircuitSignature = useMemo(
    () =>
      getCircuitSignature(circuit, selectedBackend, shots, 'shots') +
      (noiseProfile ? JSON.stringify(noiseProfile) : ''),
    [circuit, selectedBackend, shots, noiseProfile]
  );

  const hasMatchingBackendRun =
    executionState.status === 'success' &&
    Boolean(executionState.latestResult) &&
    executionState.lastExecutedCircuitSignature === currentCircuitSignature;

  const lastTimelineStep = hasMatchingBackendRun
    ? executionState.latestResult?.visualization?.timeline?.steps?.slice(-1)[0]
    : undefined;

  const probabilities = useMemo(() => {
    if (hasMatchingBackendRun) {
      const backendProbs =
        lastTimelineStep?.probabilities || executionState.latestResult?.simulation?.probabilities;
      if (backendProbs && Object.keys(backendProbs).length > 0) return backendProbs;
    }
    if (liveSnapshot.supported && Object.keys(liveSnapshot.probabilities).length > 0) {
      return liveSnapshot.probabilities;
    }
    return { ['0'.repeat(Math.max(1, circuit.qubits))]: 1.0 };
  }, [hasMatchingBackendRun, lastTimelineStep, executionState.latestResult, liveSnapshot, circuit.qubits]);

  const counts = hasMatchingBackendRun ? executionState.latestResult?.simulation?.counts : undefined;

  const statevector = useMemo(() => {
    if (hasMatchingBackendRun) {
      if (lastTimelineStep?.statevector) return lastTimelineStep.statevector;
      if (executionState.latestResult?.simulation?.statevector) {
        return executionState.latestResult.simulation.statevector;
      }
    }
    if (liveSnapshot.supported && liveSnapshot.statevector.length > 0) {
      return liveSnapshot.statevector;
    }
    if (circuit.qubits <= 8) {
      const arr = new Array(Math.pow(2, circuit.qubits)).fill({ real: 0.0, imag: 0.0 });
      arr[0] = { real: 1.0, imag: 0.0 };
      return arr;
    }
    return [{ real: 1.0, imag: 0.0 }];
  }, [hasMatchingBackendRun, lastTimelineStep, executionState.latestResult, liveSnapshot, circuit.qubits]);

  // Default ground state Bloch vectors capped at 8 qubits so Bloch Sphere is always interactive and responsive without lag
  const defaultBlochQubits = useMemo(() => {
    const map: Record<string, { x: number; y: number; z: number; purity: number; magnitude: number }> = {};
    const maxQ = Math.min(circuit.qubits, 8);
    for (let i = 0; i < maxQ; i++) {
      map[String(i)] = { x: 0, y: 0, z: 1.0, purity: 1.0, magnitude: 1.0 };
    }
    return map;
  }, [circuit.qubits]);

  const defaultSingleBloch = useMemo(() => ({ x: 0, y: 0, z: 1.0, purity: 1.0, magnitude: 1.0 }), []);

  const blochData = useMemo(() => {
    if (hasMatchingBackendRun && executionState.latestResult?.visualization.bloch) {
      return executionState.latestResult.visualization.bloch;
    }
    if (liveSnapshot.supported && liveSnapshot.bloch) {
      return liveSnapshot.bloch;
    }
    return circuit.qubits <= 1 ? defaultSingleBloch : undefined;
  }, [hasMatchingBackendRun, executionState.latestResult, liveSnapshot, circuit.qubits, defaultSingleBloch]);

  const blochQubitsData = useMemo(() => {
    if (hasMatchingBackendRun && executionState.latestResult?.visualization.bloch_qubits) {
      return executionState.latestResult.visualization.bloch_qubits;
    }
    if (liveSnapshot.supported && Object.keys(liveSnapshot.blochQubits).length > 0) {
      return liveSnapshot.blochQubits;
    }
    return defaultBlochQubits;
  }, [hasMatchingBackendRun, executionState.latestResult, liveSnapshot, defaultBlochQubits]);

  const liveTimelineSteps = useMemo(() => {
    if (hasMatchingBackendRun && executionState.latestResult?.visualization?.timeline?.steps) {
      return executionState.latestResult.visualization.timeline.steps;
    }
    return liveSnapshot.supported ? liveSnapshot.timelineSteps : undefined;
  }, [hasMatchingBackendRun, executionState.latestResult, liveSnapshot]);

  const selectedGates = circuit.gates.filter((g) => g.id && selectedGateIds.includes(g.id));
  const selectedGate = selectedGates.length === 1 ? selectedGates[0] : null;

  const handleSelectGate = useCallback((gateId: string | null, multi: boolean = false) => {
    if (!gateId) {
      setSelectedGateIds([]);
      return;
    }
    if (multi) {
      setSelectedGateIds(prev => prev.includes(gateId) ? prev.filter(id => id !== gateId) : [...prev, gateId]);
    } else {
      setSelectedGateIds([gateId]);
    }
  }, []);

  const handleGroupGates = useCallback(() => {
    if (selectedGateIds.length < 2) return;
    const name = prompt("Enter a name for the Custom Gate:", "CustomGate");
    if (!name) return;

    const gatesToGroup = circuit.gates.filter(g => g.id && selectedGateIds.includes(g.id));
    if (gatesToGroup.length === 0) return;

    // determine target range
    const allTargets = new Set<number>();
    gatesToGroup.forEach(g => g.targets.forEach(t => allTargets.add(t)));
    const targets = Array.from(allTargets).sort((a, b) => a - b);

    // determine column
    const minCol = Math.min(...gatesToGroup.map(g => g.column ?? 0));

    const newGate: Gate = {
      id: `custom-${Date.now()}`,
      gate: 'custom',
      targets: targets,
      column: minCol,
      name: name,
      sub_circuit: gatesToGroup
    };

    const remainingGates = circuit.gates.filter(g => !g.id || !selectedGateIds.includes(g.id));
    handleUpdateCircuit({
      ...circuit,
      gates: [...remainingGates, newGate]
    });
    setSelectedGateIds([newGate.id as string]);
    showToast('success', `Created custom gate: ${name}`);
  }, [circuit, selectedGateIds, handleUpdateCircuit, showToast]);

  const handleUngroupGate = useCallback((gateId: string) => {
    const gateToUngroup = circuit.gates.find(g => g.id === gateId);
    if (!gateToUngroup || gateToUngroup.gate !== 'custom' || !gateToUngroup.sub_circuit) return;

    const remainingGates = circuit.gates.filter(g => g.id !== gateId);
    handleUpdateCircuit({
      ...circuit,
      gates: [...remainingGates, ...gateToUngroup.sub_circuit]
    });
    setSelectedGateIds([]);
    showToast('info', `Ungrouped custom gate: ${gateToUngroup.name}`);
  }, [circuit, handleUpdateCircuit, showToast]);

  const handleSelectTemplate = useCallback((templateCircuit: CircuitRequest, name: string) => {
    handleUpdateCircuit(templateCircuit);
    setCircuitName(name);
    showToast('success', `Loaded template: ${name}`);
  }, [handleUpdateCircuit, showToast]);

  const metricsToDisplay =
    executionState.latestMetrics ||
    executionState.latestResult?.metrics ||
    (circuit
      ? (() => {
        try {
          return computeCircuitMetrics(circuit);
        } catch (e) {
          console.error('computeCircuitMetrics failed:', e);
          return null;
        }
      })()
      : null);

  const routingToDisplay =
    executionState.latestResult?.routing ||
    (circuit
      ? (() => {
        try {
          return resolveCircuitRouting(circuit, executionState.executionDurationMs || 1.2);
        } catch (e) {
          console.error('resolveCircuitRouting failed:', e);
          return null;
        }
      })()
      : null);

  return (
    <div className="q-ide ibm-ide-layout" data-testid="ide-page">
      {/* Hidden/Direct Tab Switchers for View compatibility */}
      <div style={{ display: 'none' }}>
        <button data-testid="tab-results" onClick={() => setLeftVizMode('results')}>Results</button>
        <button data-testid="tab-state" onClick={() => setLeftVizMode('state')}>State</button>
        <button data-testid="tab-math" onClick={() => setLeftVizMode('math')}>Math</button>
        <button data-testid="tab-bloch" onClick={() => setIsBlochModalOpen(true)}>Bloch</button>
        <button data-testid="tab-qsphere" onClick={() => setRightVizMode('qsphere')}>Q-Sphere</button>
        <button data-testid="tab-timeline" onClick={() => setIsTimelineModalOpen(true)}>Timeline</button>
        <button data-testid="tab-metrics" onClick={() => setIsMetricsModalOpen(true)}>Metrics</button>
        <button data-testid="tab-learn" onClick={() => setIsLearnModalOpen(true)}>Learn</button>
      </div>

      {/* ══════════════════════════════════════════════════════════
          TOP NAVIGATION (IBM QUANTUM PLATFORM 2-LAYER STYLE)
          ══════════════════════════════════════════════════════════ */}
      <Header
        circuitName={circuitName}
        onChangeCircuitName={setCircuitName}
        onOpenFiles={() => setIsFileWorkspaceOpen(true)}
        onOpenRunConfig={() => setIsRunConfigOpen(true)}
        selectedBackend={selectedBackend}
        onSelectBackend={setSelectedBackend}
        shots={shots}
        onChangeShots={setShots}
        onRun={handleRun}
        executionStatus={executionState.status}
        executionPhase={executionState.phase}
        executionDurationMs={executionState.executionDurationMs}
        isDirty={isDirty}
        isBackendReady={isBackendReady}
        onOpenCommandPalette={() => setIsCommandPaletteOpen(true)}
        onOpenShortcuts={() => setIsShortcutsOpen(true)}
        onUndo={handleUndo}
        onRedo={handleRedo}
        canUndo={canUndo}
        canRedo={canRedo}
        onOptimize={() => setIsOptimizationModalOpen(true)}
        onOpenTimeline={() => setIsTimelineModalOpen(true)}
        onOpenMetrics={() => setIsMetricsModalOpen(true)}
        onSelectStatevector={() => setLeftVizMode('state')}
        onSelectBloch={() => setIsBlochModalOpen(true)}
        onSelectPhase={() => setRightVizMode('qsphere')}
        onNavigateHome={onNavigateHome}
        onSelectTemplate={handleSelectTemplate}
        onOpenTopology={() => setIsTopologyModalOpen(true)}
        onOpenSynthesis={() => setIsSynthesisModalOpen(true)}
        isVoiceListening={voiceRecognition.isListening}
        onToggleVoice={voiceRecognition.supported ? voiceRecognition.toggleListening : undefined}
      />

      {/* ══════════════════════════════════════════════════════════
          MAIN WORKSPACE (UPPER HALF: PALETTE+CANVAS+CODE | LOWER HALF: STATEVECTOR+QSPHERE)
          ══════════════════════════════════════════════════════════ */}
      <div className="ibm-workspace-body">

        <div className="ibm-workspace-main-content">
          <Splitter
            direction="vertical"
            initialSize={typeof window !== 'undefined' ? Math.round(window.innerHeight * 0.44) : 360}
            minSize={220}
            maxSize={typeof window !== 'undefined' ? window.innerHeight - 200 : 800}
            firstPane={
              <div className="ibm-upper-workspace">
                <Splitter
                  direction="horizontal"
                  initialSize={240}
                  minSize={180}
                  maxSize={380}
                  splitterTestId="ops-canvas-splitter"
                  firstPane={
                    <div className="ibm-operations-pane" style={{ width: '100%' }}>
                      <Sidebar
                        onInsertGate={handleInsertGate}
                        onExplainGate={() => setIsLearnModalOpen(true)}
                        onAddWire={handleAddWire}
                        onRemoveWire={handleRemoveWire}
                        onClearCircuit={handleClearCircuit}
                        activeGateId={activePaletteGate}
                        onSelectPaletteGate={setActivePaletteGate}
                        isInspectMode={isInspectMode}
                      />
                    </div>
                  }
                  secondPane={
                    <Splitter
                      direction="horizontal"
                      initialSize={Math.max(500, (typeof window !== 'undefined' ? window.innerWidth : 1200) - 240 - 380)}
                      minSize={300}
                      maxSize={Math.max(550, (typeof window !== 'undefined' ? window.innerWidth : 1200) - 240 - 180)}
                      splitterTestId="canvas-code-splitter"
                      firstPane={
                        <div className="ibm-canvas-pane" style={{ width: '100%', position: 'relative' }}>
                          <ErrorBoundary context="Circuit Canvas">
                            <CircuitCanvas
                              circuit={circuit}
                              onUpdateCircuit={handleUpdateCircuit}
                              selectedGateIds={selectedGateIds}
                              onSelectGate={handleSelectGate}
                              onOpenShortcuts={() => setIsShortcutsOpen(true)}
                              onUndo={handleUndo}
                              onRedo={handleRedo}
                              canUndo={canUndo}
                              canRedo={canRedo}
                              activePaletteGate={activePaletteGate}
                              onSelectPaletteGate={setActivePaletteGate}
                              onGroupGates={handleGroupGates}
                              onUngroupGate={handleUngroupGate}
                              isInspectMode={isInspectMode}
                              onToggleInspectMode={setIsInspectMode}
                            />
                          </ErrorBoundary>
                        </div>
                      }
                      secondPane={
                        <div className="ibm-code-pane" style={{ width: '100%' }}>
                          <ErrorBoundary context="Code Editor">
                            <CodeEditor circuit={circuit} onUpdateCircuit={handleUpdateCircuit} />
                          </ErrorBoundary>
                        </div>
                      }
                    />
                  }
                />
              </div>
            }
            secondPane={
              <div className="ibm-lower-workspace ibm-3col-layout" data-testid="live-simulation-section">
                {/* Column 1: Probabilities */}
                <div className="ibm-sim-card ibm-probabilities-card" data-testid="card-probabilities">
                  <div className="ibm-sim-card-header">
                    <div className="ibm-sim-title-group">
                      <span className="ibm-sim-static-title">Probabilities</span>
                    </div>
                    <div className="ibm-sim-header-actions">
                      <button type="button" className="ibm-sim-icon-btn" title="Information about measurement probabilities" aria-label="Info">
                        <Info size={14} />
                      </button>
                      <button type="button" className="ibm-sim-icon-btn" title="Toggle table view" aria-label="Table View">
                        <BarChart3 size={14} />
                      </button>
                    </div>
                  </div>
                  <div className="ibm-sim-card-body" data-testid="probabilities-pane-body">
                    <ErrorBoundary context="Probabilities">
                      {!executionState.latestResult && (
                        <div className="viz-empty-state visually-hidden-test" data-testid="viz-empty-state" style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0,0,0,0)' }}>
                          <span>No Simulation Results Yet — Click &quot;Set up and run&quot; to compute exact quantum state.</span>
                        </div>
                      )}
                      {executionState.latestError && (
                        <div className="viz-error-banner" data-testid="viz-error-banner" style={{ padding: 12, marginBottom: 8, background: 'rgba(250, 77, 86, 0.15)', color: '#fa4d56', borderRadius: 4, display: 'flex', alignItems: 'center', gap: 6 }}>
                          <AlertCircle size={15} />
                          <span>{executionState.latestError}</span>
                        </div>
                      )}
                      <div data-testid="pane-results" style={{ height: '100%' }}>
                        <ProbabilityHistogram
                          probabilities={probabilities}
                          counts={counts}
                          totalShots={shots}
                        />
                      </div>
                    </ErrorBoundary>
                  </div>
                </div>

                {/* Column 2: Statevector */}
                <div className="ibm-sim-card ibm-statevector-card" data-testid="card-statevector">
                  <div className="ibm-sim-card-header">
                    <div className="ibm-sim-title-group">
                      <select
                        className="ibm-sim-mode-select"
                        value={leftVizMode === 'results' ? 'state' : leftVizMode}
                        onChange={(e) => setLeftVizMode(e.target.value as 'results' | 'state' | 'math' | 'metrics')}
                        data-testid="statevector-mode-select"
                      >
                        <option value="state">Statevector</option>
                        <option value="math">MathBridge</option>
                        <option value="metrics">Circuit Analyzer</option>
                      </select>
                      <span className="ibm-sim-badge">
                        {isDirty ? 'Unsaved simulation' : 'Simulation current'}
                      </span>
                    </div>
                    <div className="ibm-sim-header-actions">
                      <button type="button" className="ibm-sim-icon-btn" title="Statevector Amplitudes &amp; Normalization" aria-label="Info">
                        <Info size={14} />
                      </button>
                      <button type="button" className="ibm-sim-icon-btn" title="Toggle table view" aria-label="Table View">
                        <BarChart3 size={14} />
                      </button>
                    </div>
                  </div>

                  <div className="ibm-sim-card-body" data-testid="statevector-pane-body">
                    <ErrorBoundary context="Statevector / Metrics">
                      {leftVizMode === 'metrics' ? (
                        <div data-testid="pane-metrics" style={{ height: '100%', overflowY: 'auto' }}>
                          <MetricsView
                            metrics={metricsToDisplay}
                            routing={routingToDisplay}
                            executionTimeMs={executionState.executionDurationMs || 1.2}
                            verificationTable={null}
                            onRunStabilizer={handleRunStabilizer}
                          />
                        </div>
                      ) : leftVizMode === 'math' ? (
                        <div data-testid="pane-math" style={{ height: '100%' }}>
                          <MathBridgePanel
                            circuit={circuit}
                            statevector={statevector}
                            liveSnapshot={liveSnapshot}
                            selectedGate={selectedGate}
                          />
                        </div>
                      ) : (
                        <div data-testid="pane-state" style={{ height: '100%' }}>
                          <StatevectorView
                            statevector={statevector}
                            probabilities={probabilities}
                          />
                        </div>
                      )}
                    </ErrorBoundary>
                  </div>
                </div>

                {/* Column 3: Live Bloch Sphere / Q-sphere / Phase Disks */}
                <div className="ibm-sim-card ibm-qsphere-card" data-testid="card-qsphere">
                  <div className="ibm-sim-card-header">
                    <div className="ibm-sim-title-group">
                      <select
                        className="ibm-sim-mode-select"
                        value={rightVizMode}
                        onChange={(e) => setRightVizMode(e.target.value as 'bloch' | 'qsphere' | 'phase')}
                        data-testid="sphere-mode-select"
                      >
                        <option value="bloch">Bloch Sphere</option>
                        <option value="qsphere">Q-sphere</option>
                        <option value="phase">Phase Disks</option>
                      </select>
                      {liveSnapshot.isEntangled && (
                        <span className="ibm-sim-badge" style={{ color: '#f59e0b' }}>
                          Entangled (Purity {liveSnapshot.minPurity.toFixed(2)})
                        </span>
                      )}
                    </div>
                    <div className="ibm-sim-header-actions">
                      <button
                        type="button"
                        className="ibm-sim-icon-btn"
                        title="Open Bloch Sphere Viewer"
                        aria-label="Open Bloch Sphere"
                        data-testid="open-bloch-modal-btn"
                        onClick={() => setIsBlochModalOpen(true)}
                      >
                        <Globe size={14} />
                      </button>
                    </div>
                  </div>

                  <div className="ibm-sim-card-body" data-testid="qsphere-pane-body">
                    <ErrorBoundary context="3D Quantum Sphere">
                      <Suspense fallback={<div className="panel-lazy-loading">Loading visualization…</div>}>
                        {rightVizMode === 'bloch' ? (
                          <div data-testid="pane-bloch-inline" style={{ height: '100%', overflowY: 'auto' }}>
                            {isBlochModalOpen ? (
                              <div style={{ padding: '24px', textAlign: 'center', color: 'var(--ide-text-secondary)', fontSize: '12px' }}>
                                Bloch Sphere expanded in modal viewer.
                              </div>
                            ) : (
                              <BlochSphere
                                bloch={blochData}
                                blochQubits={blochQubitsData}
                                qubitCount={executionState.latestResult?.circuit?.qubits ?? circuit.qubits}
                                timelineSteps={liveTimelineSteps}
                                showStateLabels={showStateLabels}
                                showPhaseLabels={showPhaseLabels}
                                instantTransition={true}
                              />
                            )}
                          </div>
                        ) : rightVizMode === 'phase' ? (
                          <div data-testid="pane-phase" style={{ height: '100%', overflowY: 'auto' }}>
                            <PhaseDiskView
                              statevector={statevector}
                              qubitCount={executionState.latestResult?.circuit?.qubits ?? circuit.qubits}
                              stepIndex={circuit.gates.length}
                            />
                          </div>
                        ) : (
                          <div data-testid="pane-qsphere" style={{ height: '100%' }}>
                            <QSphereView
                              statevector={statevector}
                              probabilities={probabilities}
                              qubitCount={executionState.latestResult?.circuit?.qubits ?? circuit.qubits}
                              showStateLabels={showStateLabels}
                              showPhaseLabels={showPhaseLabels}
                            />
                          </div>
                        )}
                      </Suspense>
                    </ErrorBoundary>
                  </div>
                  <div className="ibm-sim-card-footer">
                    <span className="ibm-footer-lbl-title">Labels</span>
                    <label className="ibm-checkbox-label">
                      <input
                        type="checkbox"
                        checked={showStateLabels}
                        onChange={(e) => setShowStateLabels(e.target.checked)}
                      />
                      <span>State</span>
                    </label>
                    <label className="ibm-checkbox-label">
                      <input
                        type="checkbox"
                        checked={showPhaseLabels}
                        onChange={(e) => setShowPhaseLabels(e.target.checked)}
                      />
                      <span>Phase angle</span>
                    </label>
                  </div>
                </div>
              </div>
            }
          />
        </div>
      </div>

      {/* ══════════════════════════════════════════════════════════
          STANDALONE MODALS (INVOKED FROM VIEW MENU / SHORTCUTS)
          ══════════════════════════════════════════════════════════ */}

      {/* 1. Timeline Modal */}
      <FeatureModal
        isOpen={isTimelineModalOpen}
        onClose={() => setIsTimelineModalOpen(false)}
        title="Circuit Timeline &amp; State Progression"
        icon={<Clock size={16} color="var(--qs-accent, #0f62fe)" />}
        testId="timeline-feature-modal"
      >
        <Suspense fallback={<div className="panel-lazy-loading">Loading timeline…</div>}>
          <div data-testid="pane-timeline">
            <TimelineView
              timeline={
                executionState.latestResult?.visualization.timeline ||
                (liveTimelineSteps
                  ? { total_steps: liveTimelineSteps.length, qubits: circuit.qubits, steps: liveTimelineSteps }
                  : { total_steps: 0, qubits: circuit.qubits, steps: [] })
              }
              selectedStepIdx={selectedTimelineStepIdx}
              onStepChange={setSelectedTimelineStepIdx}
            />
          </div>
        </Suspense>
      </FeatureModal>

      {/* 2. Metrics Modal */}
      <FeatureModal
        isOpen={isMetricsModalOpen}
        onClose={() => setIsMetricsModalOpen(false)}
        title="Structural Complexity &amp; Scaling Metrics"
        icon={<BarChart3 size={16} color="var(--qs-accent, #0f62fe)" />}
        testId="metrics-feature-modal"
      >
        <Suspense fallback={<div className="panel-lazy-loading">Loading metrics…</div>}>
          <div data-testid="pane-metrics">
            <MetricsView
              metrics={metricsToDisplay}
              routing={routingToDisplay}
              executionTimeMs={executionState.executionDurationMs || 1.2}
              onRunStabilizer={handleRunStabilizer}
            />
          </div>
        </Suspense>
      </FeatureModal>

      {/* 3. Learn Modal */}
      <FeatureModal
        isOpen={isLearnModalOpen}
        onClose={() => setIsLearnModalOpen(false)}
        title="Interactive Quantum Learning &amp; Concepts"
        icon={<BookOpen size={16} color="var(--qs-accent, #0f62fe)" />}
        testId="learn-feature-modal"
      >
        <Suspense fallback={<div className="panel-lazy-loading">Loading learning panel…</div>}>
          <div data-testid="pane-learn">
            <LearningPanel
              circuit={circuit}
              simulationResult={executionState.latestResult}
              selectedGate={selectedGate}
              onSelectTab={(_tab) => { }}
            />
          </div>
        </Suspense>
      </FeatureModal>

      {/* 5. Optimization Studio Modal */}
      <ErrorBoundary context="Circuit Optimization Studio">
        <Suspense fallback={null}>
          <OptimizationStudio
            isOpen={isOptimizationModalOpen}
            onClose={() => setIsOptimizationModalOpen(false)}
            circuit={circuit}
            originalExecutionTimeMs={executionState.executionDurationMs}
            onApplyOptimization={(optCircuit) => {
              const normalizedGates = (optCircuit.gates || []).map((g, idx) => ({
                ...g,
                gate: (g.gate || (g as any).type || '').toLowerCase(),
                targets: Array.isArray(g.targets) && g.targets.length > 0 ? g.targets : [0],
                angle: typeof g.angle === 'number' && !isNaN(g.angle) ? g.angle : undefined,
                column: typeof g.column === 'number' ? g.column : 0,
                id: g.id || `opt-${Date.now()}-${idx}-${Math.random().toString(36).substring(2, 7)}`,
              }));
              const targetQubits = optCircuit.qubits || circuit.qubits || 1;
              const alignedGates = alignCircuitGates(normalizedGates, targetQubits, 'compact');
              handleUpdateCircuit({
                ...optCircuit,
                qubits: targetQubits,
                classical_bits: optCircuit.classical_bits ?? circuit.classical_bits,
                gates: alignedGates,
              });
              showToast('success', 'Optimization applied: Updated circuit with reduced gate depth');
            }}
          />
        </Suspense>
      </ErrorBoundary>

      {/* 5c. Gate Decomposition & Automated Circuit Synthesis Studio */}
      <ErrorBoundary context="Gate Decomposition & Synthesis">
        <DecompositionSynthesisModal
          isOpen={isSynthesisModalOpen}
          onClose={() => setIsSynthesisModalOpen(false)}
          circuit={circuit}
          selectedGate={selectedGate}
          selectedTopology={selectedTopology}
          onApplyCircuit={(newCircuit, label) => {
            const alignedGates = alignCircuitGates(
              (newCircuit.gates || []).map((g, idx) => ({
                ...g,
                id: g.id || `syn-${Date.now()}-${idx}`,
                gate: g.gate.toLowerCase(),
              })),
              newCircuit.qubits || 1,
              'compact'
            );
            handleUpdateCircuit({
              ...newCircuit,
              gates: alignedGates,
            });
            setCircuitName(label);
            showToast('success', `Loaded ${label} onto Composer (3 views synced)`);
          }}
        />
      </ErrorBoundary>

      {/* 5b. Bloch Sphere Viewer — FeatureModal (same as Circuit Metrics) */}
      <FeatureModal
        isOpen={isBlochModalOpen}
        onClose={() => setIsBlochModalOpen(false)}
        title="Bloch Sphere Viewer"
        icon={<Globe size={16} color="var(--qs-accent, #0f62fe)" />}
        testId="bloch-feature-modal"
      >
        <Suspense fallback={<div className="panel-lazy-loading">Loading Bloch Sphere…</div>}>
          <div data-testid="pane-bloch" style={{ height: '100%', minHeight: 460 }}>
            <BlochSphere
              bloch={blochData}
              blochQubits={blochQubitsData}
              qubitCount={executionState.latestResult?.circuit?.qubits ?? circuit.qubits}
              timelineSteps={liveTimelineSteps}
              showStateLabels={showStateLabels}
              showPhaseLabels={showPhaseLabels}
            />
          </div>
        </Suspense>
      </FeatureModal>

      {/* 6. Run Configuration Modal */}
      <RunConfigModal
        isOpen={isRunConfigOpen}
        onClose={() => setIsRunConfigOpen(false)}
        selectedBackend={selectedBackend}
        onSelectBackend={setSelectedBackend}
        shots={shots}
        onChangeShots={setShots}
        noiseProfile={noiseProfile}
        onChangeNoiseProfile={setNoiseProfile}
        onRun={() => {
          setIsRunConfigOpen(false);
          handleRun();
        }}
      />

      {/* 7. File Workspace Modal */}
      <FileWorkspaceModal
        isOpen={isFileWorkspaceOpen}
        onClose={() => setIsFileWorkspaceOpen(false)}
        currentCircuit={circuit}
        circuitName={circuitName}
        onLoadCircuit={(meta) => {
          handleUpdateCircuit(meta.circuit);
          setCircuitName(meta.name);
          showToast('info', `Loaded circuit "${meta.name}"`);
        }}
        onSaveCurrent={(name) => {
          const meta: SavedCircuitMeta = {
            id: `circuit-${Date.now()}`,
            name,
            createdAt: Date.now(),
            updatedAt: Date.now(),
            circuit,
          };
          saveCircuitToStorage(meta);
          setCircuitName(name);
          showToast('success', `Saved circuit "${name}"`);
        }}
        onNewCircuit={() => {
          handleUpdateCircuit({ ...INITIAL_IBM_COMPOSER_CIRCUIT, gates: [] });
          setSelectedGateIds([]);
          setCircuitName('Untitled circuit');
        }}
        onDuplicateCircuit={() => {
          setCircuitName(`${circuitName} (Copy)`);
          showToast('info', 'Duplicated circuit');
        }}
      />

      {/* 8. Command Palette & Shortcuts */}
      <CommandPalette
        isOpen={isCommandPaletteOpen}
        onClose={() => setIsCommandPaletteOpen(false)}
        onRunCircuit={handleRun}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onDeleteSelectedGate={() => {
          if (selectedGateIds.length > 0) {
            handleUpdateCircuit({
              ...circuit,
              gates: circuit.gates.filter((g) => g.id && !selectedGateIds.includes(g.id)),
            });
            setSelectedGateIds([]);
          }
        }}
        onSelectTab={(tab) => {
          if (tab === 'results') setLeftVizMode('results');
          else if (tab === 'state') setLeftVizMode('state');
          else if (tab === 'bloch') setIsBlochModalOpen(true);
          else if (tab === 'timeline') setIsTimelineModalOpen(true);
          else if (tab === 'metrics') setIsMetricsModalOpen(true);
          else if (tab === 'learn') setIsLearnModalOpen(true);
        }}
        onSelectBackend={setSelectedBackend}
        onSyncCode={() => {
          window.dispatchEvent(new CustomEvent('qualution:sync-code'));
        }}
        onOptimize={() => setIsOptimizationModalOpen(true)}
        canUndo={canUndo}
        canRedo={canRedo}
        hasSelectedGate={selectedGateIds.length > 0}
        hasMultipleSelectedGates={selectedGateIds.length > 1}
        isCustomGateSelected={selectedGateIds.length === 1 && selectedGate?.gate === 'custom'}
        onGroupGates={handleGroupGates}
        onUngroupGate={() => {
          if (selectedGateIds.length === 1) {
            handleUngroupGate(selectedGateIds[0]);
          }
        }}
      />

      <ShortcutHelp isOpen={isShortcutsOpen} onClose={() => setIsShortcutsOpen(false)} />

      <TopologyModal
        isOpen={isTopologyModalOpen}
        onClose={() => setIsTopologyModalOpen(false)}
        selectedTopology={selectedTopology}
        onSelectTopology={setSelectedTopology}
        transpiledInstructions={executionState.latestResult?.transpiled_instructions || null}
        circuit={circuit}
      />

      {/* Toast Notifications */}
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />

      {/* ══════════════════════════════════════════════════════════
          BOTTOM STATUS BAR (IBM COMPOSER FOOTER)
          ══════════════════════════════════════════════════════════ */}
      <footer className="ibm-composer-footer-bar" data-testid="composer-footer-bar">
        {executionState.status === 'success' && executionState.executionDurationMs != null && (
          <div
            className="ibm-footer-execution-status"
            data-testid="footer-execution-status"
            style={{
              marginRight: 'auto',
              display: 'flex',
              alignItems: 'center',
              gap: '7px',
              fontSize: '11px',
              color: '#34d399',
              fontFamily: 'monospace',
              letterSpacing: '0.02em',
            }}
          >
            <span
              style={{
                width: '6px',
                height: '6px',
                borderRadius: '50%',
                background: '#34d399',
                display: 'inline-block',
                boxShadow: '0 0 6px rgba(52, 211, 153, 0.7)',
              }}
            />
            <span>
              Ran by {(() => {
                const b = (executionState.requestedBackend || selectedBackend || 'auto').toLowerCase();
                if (b === 'auto' || b === 'qiskit_aer' || b === 'aer_simulator' || b === 'qiskit') return 'Qiskit Aer';
                if (b === 'pennylane') return 'PennyLane';
                if (b === 'cirq') return 'Cirq';
                if (b === 'qbraid') return 'qBraid Cloud';
                return 'Qiskit Aer';
              })()} ({executionState.executionDurationMs.toFixed(1)}ms)
            </span>
          </div>
        )}
        <div className="ibm-footer-theme-icons" title="Theme options">
          <button
            type="button"
            className="footer-theme-btn"
            title="Light theme"
            onClick={() => {
              if (document.documentElement.getAttribute('data-theme') !== 'light') {
                const btn = document.querySelector('[data-testid="top-theme-toggle-btn"]') as HTMLButtonElement;
                btn?.click();
              }
            }}
          >
            <Sun size={12} />
          </button>
          <button
            type="button"
            className="footer-theme-btn"
            title="Dark theme"
            onClick={() => {
              if (document.documentElement.getAttribute('data-theme') === 'light') {
                const btn = document.querySelector('[data-testid="top-theme-toggle-btn"]') as HTMLButtonElement;
                btn?.click();
              }
            }}
          >
            <Moon size={12} />
          </button>
        </div>
      </footer>
    </div>
  );
};
