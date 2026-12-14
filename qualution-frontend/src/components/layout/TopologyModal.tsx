import React, { useState } from 'react';
import { Network, X, ArrowRightLeft, Cpu, Layers } from 'lucide-react';
import type { CircuitRequest, Gate } from '../../features/circuit/types';
import { DigitalTwinTopologyOverlay } from '../circuit/DigitalTwinTopologyOverlay';
import { DigitalTwinComparisonView } from '../circuit/DigitalTwinComparisonView';

export interface TopologyModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedTopology?: string;
  onSelectTopology?: (topology: string) => void;
  transpiledInstructions?: Gate[] | null;
  circuit: CircuitRequest;
  initialTab?: 'topology' | 'digital-twin';
}

const TOPOLOGIES = [
  'Fake Manila 5Q (Falcon r5.4 - IBM Calibration)',
  'Linear (5Q)',
  'Cross (5Q)',
  'Heavy-Hex (16Q)',
  'None (Ideal All-to-All)',
];

export const TopologyModal: React.FC<TopologyModalProps> = ({
  isOpen,
  onClose,
  selectedTopology = 'Fake Manila 5Q (Falcon r5.4 - IBM Calibration)',
  onSelectTopology,
  transpiledInstructions,
  circuit,
  initialTab = 'topology',
}) => {
  const [activeTab, setActiveTab] = useState<'topology' | 'digital-twin'>(initialTab);

  if (!isOpen) return null;

  const renderFallbackTopologyGraph = (topologyName: string) => {
    switch (topologyName) {
      case 'Linear (5Q)':
        return (
          <svg viewBox="0 0 200 60" width="100%" height="80" style={{ margin: '10px 0' }}>
            <line x1="20" y1="30" x2="180" y2="30" stroke="var(--wb-border-strong)" strokeWidth="2" />
            {[0, 1, 2, 3, 4].map(i => (
              <g key={i} transform={`translate(${20 + i * 40}, 30)`}>
                <circle r="12" fill="var(--wb-bg-elevated)" stroke="var(--wb-status-cyan)" strokeWidth="2" />
                <text y="4" textAnchor="middle" fill="var(--wb-text-primary)" fontSize="10">{i}</text>
              </g>
            ))}
          </svg>
        );
      case 'Cross (5Q)':
        return (
          <svg viewBox="0 0 200 120" width="100%" height="110" style={{ margin: '10px 0' }}>
            <line x1="100" y1="20" x2="100" y2="100" stroke="var(--wb-border-strong)" strokeWidth="2" />
            <line x1="60" y1="60" x2="140" y2="60" stroke="var(--wb-border-strong)" strokeWidth="2" />
            <g transform="translate(100, 60)">
              <circle r="12" fill="var(--wb-bg-elevated)" stroke="var(--wb-status-cyan)" strokeWidth="2" />
              <text y="4" textAnchor="middle" fill="var(--wb-text-primary)" fontSize="10">0</text>
            </g>
            <g transform="translate(100, 20)">
              <circle r="12" fill="var(--wb-bg-elevated)" stroke="var(--wb-text-secondary)" strokeWidth="2" />
              <text y="4" textAnchor="middle" fill="var(--wb-text-primary)" fontSize="10">1</text>
            </g>
            <g transform="translate(140, 60)">
              <circle r="12" fill="var(--wb-bg-elevated)" stroke="var(--wb-text-secondary)" strokeWidth="2" />
              <text y="4" textAnchor="middle" fill="var(--wb-text-primary)" fontSize="10">2</text>
            </g>
            <g transform="translate(100, 100)">
              <circle r="12" fill="var(--wb-bg-elevated)" stroke="var(--wb-text-secondary)" strokeWidth="2" />
              <text y="4" textAnchor="middle" fill="var(--wb-text-primary)" fontSize="10">3</text>
            </g>
            <g transform="translate(60, 60)">
              <circle r="12" fill="var(--wb-bg-elevated)" stroke="var(--wb-text-secondary)" strokeWidth="2" />
              <text y="4" textAnchor="middle" fill="var(--wb-text-primary)" fontSize="10">4</text>
            </g>
          </svg>
        );
      case 'Heavy-Hex (16Q)':
        return (
          <svg viewBox="0 0 360 120" width="100%" height="110" style={{ margin: '10px 0' }}>
            <path d="M40,60 L80,60 L120,60 L120,20" stroke="var(--wb-border-strong)" strokeWidth="2" fill="none" />
            <path d="M120,60 L160,60 L200,60 L200,100" stroke="var(--wb-border-strong)" strokeWidth="2" fill="none" />
            <path d="M200,60 L240,60 L280,60 L280,20" stroke="var(--wb-border-strong)" strokeWidth="2" fill="none" />
            <path d="M280,60 L320,60" stroke="var(--wb-border-strong)" strokeWidth="2" fill="none" />
            {[
              { i: 0, x: 40, y: 60 },
              { i: 1, x: 80, y: 60 },
              { i: 2, x: 120, y: 60 },
              { i: 3, x: 120, y: 20 },
              { i: 4, x: 160, y: 60 },
              { i: 5, x: 200, y: 60 },
              { i: 6, x: 200, y: 100 },
              { i: 7, x: 240, y: 60 },
              { i: 8, x: 280, y: 60 },
              { i: 9, x: 280, y: 20 },
              { i: 10, x: 320, y: 60 },
            ].map(n => (
              <g key={n.i} transform={`translate(${n.x}, ${n.y})`}>
                <circle r="10" fill="var(--wb-bg-elevated)" stroke={n.i === 0 ? "var(--wb-status-cyan)" : "var(--wb-text-secondary)"} strokeWidth="2" />
                <text y="3" textAnchor="middle" fill="var(--ide-text)" fontSize="9">{n.i}</text>
              </g>
            ))}
          </svg>
        );
      default:
        return (
          <div style={{ padding: '16px', textAlign: 'center', color: 'var(--ide-text-secondary)', fontSize: '13px' }}>
            All-to-all connectivity (Ideal Unconstrained Simulation)
          </div>
        );
    }
  };

  const isManilaSelected = selectedTopology.includes('Manila') || selectedTopology.includes('Linear');

  return (
    <div
      className="modal-overlay"
      data-testid="hardware-topology-feature-modal"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1000,
        background: 'rgba(0, 0, 0, 0.72)',
        backdropFilter: 'blur(8px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <div
        className="modal-content feature-modal-card"
        style={{
          maxWidth: 960,
          width: '94%',
          height: '86vh',
          maxHeight: '90vh',
          background: 'var(--wb-bg-panel, #16181d)',
          border: '1px solid var(--wb-border-strong, #2f343e)',
          borderRadius: 12,
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.35)',
          color: 'var(--wb-text-primary, #f4f7fa)',
          overflow: 'hidden',
        }}
      >
        {/* ── Modal Header Bar ── */}
        <div
          className="modal-header"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '14px 20px',
            borderBottom: '1px solid var(--wb-border, #262c36)',
            background: 'var(--wb-bg-elevated, #101216)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div
              style={{
                width: 32,
                height: 32,
                borderRadius: 6,
                background: 'rgba(17, 146, 232, 0.15)',
                color: 'var(--wb-status-cyan, #1192e8)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                border: '1px solid rgba(17, 146, 232, 0.3)',
              }}
            >
              <Network size={18} />
            </div>
            <div>
              <div style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--wb-text-primary, #f4f7fa)' }}>
                Quantum Hardware Topology &amp; Digital Twin Studio
              </div>
              <div style={{ fontSize: '0.75rem', color: 'var(--wb-text-secondary, #888)' }}>
                Physical Qubit Connectivity (Falcon r5.4) &bull; Gate Routing Penalties &bull; Real Hardware Calibration Snapshot
              </div>
            </div>
          </div>

          <button
            type="button"
            className="btn-modal-close"
            onClick={onClose}
            aria-label="Close"
            data-testid="dt-modal-close-btn"
            style={{
              background: 'transparent',
              border: 'none',
              color: 'var(--wb-text-secondary, #aaa)',
              cursor: 'pointer',
              padding: 6,
              borderRadius: 4,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <X size={18} />
          </button>
        </div>

        {/* ── Segmented Navigation Tabs ── */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '10px 20px',
            borderBottom: '1px solid var(--wb-border, #262c36)',
            background: 'var(--wb-bg-surface, rgba(255, 255, 255, 0.02))',
          }}
        >
          <button
            type="button"
            className={`tab-btn ${activeTab === 'topology' ? 'active' : ''}`}
            onClick={() => setActiveTab('topology')}
            data-testid="tab-topology-routing"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '6px 14px',
              borderRadius: 6,
              fontSize: '0.82rem',
              fontWeight: 600,
              cursor: 'pointer',
              background: activeTab === 'topology' ? 'rgba(17, 146, 232, 0.16)' : 'transparent',
              color: activeTab === 'topology' ? 'var(--wb-status-cyan, #1192e8)' : 'var(--wb-text-secondary, #888)',
              border: activeTab === 'topology' ? '1px solid rgba(17, 146, 232, 0.45)' : '1px solid transparent',
              transition: 'all 0.15s ease',
            }}
          >
            <Network size={14} />
            <span>QPU Coupling Topology &amp; SWAP Routing</span>
          </button>

          <button
            type="button"
            className={`tab-btn ${activeTab === 'digital-twin' ? 'active' : ''}`}
            onClick={() => setActiveTab('digital-twin')}
            data-testid="tab-digital-twin-sim"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '6px 14px',
              borderRadius: 6,
              fontSize: '0.82rem',
              fontWeight: 600,
              cursor: 'pointer',
              background: activeTab === 'digital-twin' ? 'rgba(17, 146, 232, 0.16)' : 'transparent',
              color: activeTab === 'digital-twin' ? 'var(--wb-status-cyan, #1192e8)' : 'var(--wb-text-secondary, #888)',
              border: activeTab === 'digital-twin' ? '1px solid rgba(17, 146, 232, 0.45)' : '1px solid transparent',
              transition: 'all 0.15s ease',
            }}
          >
            <Cpu size={14} />
            <span>Digital Twin Noise Simulation &amp; Fidelity</span>
          </button>
        </div>

        {/* ── Modal Body Content ── */}
        <div
          className="modal-body"
          style={{
            flex: 1,
            overflowY: 'auto',
            padding: 16,
            display: 'flex',
            flexDirection: 'column',
            gap: 16,
            minHeight: 0,
            background: 'var(--wb-bg-canvas, #101216)',
          }}
        >
          {activeTab === 'topology' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {/* Topology Selector & Description Strip */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 16,
                  padding: '10px 14px',
                  background: 'var(--wb-bg-panel, #101216)',
                  borderRadius: 8,
                  border: '1px solid var(--wb-border, #262c36)',
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <Layers size={15} color="var(--wb-status-cyan, #1192e8)" />
                  <span style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--wb-text-primary, #eee)' }}>
                    Physical Coupling Topology:
                  </span>
                  <select
                    value={selectedTopology}
                    onChange={(e) => onSelectTopology?.(e.target.value)}
                    style={{
                      background: 'var(--wb-bg-elevated, #1b1e24)',
                      border: '1px solid var(--wb-border-strong, #333)',
                      color: 'var(--wb-text-primary, #eee)',
                      padding: '4px 10px',
                      borderRadius: 4,
                      fontSize: '0.8rem',
                      outline: 'none',
                    }}
                  >
                    {TOPOLOGIES.map((top) => (
                      <option key={top} value={top}>
                        {top}
                      </option>
                    ))}
                  </select>
                </div>

                <div style={{ fontSize: '0.75rem', color: 'var(--wb-text-secondary, #888)' }}>
                  Active Circuit: <strong style={{ color: 'var(--wb-text-primary)' }}>{circuit.qubits} Qubits</strong>, <strong style={{ color: 'var(--wb-text-primary)' }}>{circuit.gates.length} Gates</strong>
                </div>
              </div>

              {/* Real Falcon r5.4 Topology Overlay with active circuit SWAP routing */}
              {isManilaSelected ? (
                <DigitalTwinTopologyOverlay
                  isOpen={true}
                  circuit={circuit}
                  backendName="fake_manila"
                  onOpenComparison={() => setActiveTab('digital-twin')}
                />
              ) : (
                <div
                  style={{
                    background: 'var(--wb-bg-panel, #101216)',
                    borderRadius: 8,
                    border: '1px solid var(--wb-border, #262c36)',
                    padding: 16,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <div style={{ width: '100%', maxWidth: 500 }}>
                    {renderFallbackTopologyGraph(selectedTopology)}
                  </div>
                </div>
              )}

              {/* Transpiled SWAP routing instructions if available */}
              {transpiledInstructions && transpiledInstructions.length > 0 && (
                <div
                  style={{
                    borderTop: '1px solid var(--wb-border, #262c36)',
                    paddingTop: 12,
                  }}
                >
                  <div style={{ fontSize: '0.82rem', fontWeight: 700, marginBottom: 8, color: 'var(--wb-text-primary, #eee)' }}>
                    Transpiled Hardware Instruction Stream
                  </div>
                  <div
                    style={{
                      background: 'var(--wb-bg-panel, #101216)',
                      border: '1px solid var(--wb-border, #262c36)',
                      borderRadius: 6,
                      padding: 10,
                      maxHeight: 140,
                      overflowY: 'auto',
                      fontFamily: 'monospace',
                      fontSize: '0.75rem',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 4,
                    }}
                  >
                    {transpiledInstructions.map((inst, idx) => {
                      const isSwap = inst.gate.toUpperCase() === 'SWAP';
                      return (
                        <div
                          key={idx}
                          style={{
                            display: 'flex',
                            padding: '3px 8px',
                            background: isSwap ? 'rgba(255, 0, 128, 0.15)' : 'transparent',
                            color: isSwap ? 'var(--wb-status-magenta, #ff007f)' : 'var(--wb-text-primary, #ccc)',
                            borderRadius: 4,
                            alignItems: 'center',
                          }}
                        >
                          <span style={{ width: 30, color: 'var(--wb-text-secondary, #777)' }}>{idx}:</span>
                          <strong style={{ width: 45 }}>{inst.gate.toUpperCase()}</strong>
                          <span>q[{inst.targets.join('], q[')}]</span>
                          {isSwap && <ArrowRightLeft size={12} style={{ marginLeft: 'auto' }} />}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'digital-twin' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {/* Full Digital Twin Comparison View with Ideal vs Noisy Histograms and Fidelity */}
              <DigitalTwinComparisonView circuit={circuit} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
