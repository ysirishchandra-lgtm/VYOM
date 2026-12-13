import React, { useEffect, useMemo, useState } from 'react';
import { apiClient } from './api/client';
import { CityMapGraph } from './components/CityMapGraph';
import { HeaderBar } from './components/HeaderBar';
import { IncidentPanel } from './components/IncidentPanel';
import { ReviewQueuePanel } from './components/ReviewQueuePanel';
import { ScenarioControls } from './components/ScenarioControls';
import { SignalSimulatorModal } from './components/SignalSimulatorModal';
import { TimelineAuditPanel } from './components/TimelineAuditPanel';
import { useDispatchSocket } from './hooks/useDispatchSocket';
import { PlatformStateSnapshot, SimulatedSignalInput, UnitStatus } from './types';

export const App: React.FC = () => {
  const { snapshot, connected, loading, error, applySnapshot } = useDispatchSocket();
  const [selectedIncidentId, setSelectedIncidentId] = useState<string | null>(null);
  const [actionBusy, setActionBusy] = useState<boolean>(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [simulatorOpen, setSimulatorOpen] = useState<boolean>(false);

  const incidents = snapshot?.incidents ?? [];

  useEffect(() => {
    if (incidents.length === 0) {
      setSelectedIncidentId(null);
      return;
    }
    const stillExists = incidents.some((inc) => inc.id === selectedIncidentId);
    if (!stillExists) {
      const preferred =
        incidents.find((inc) => inc.status === 'awaiting_approval') ?? incidents[0];
      setSelectedIncidentId(preferred.id);
    }
  }, [incidents, selectedIncidentId]);

  const selectedIncident = useMemo(
    () => incidents.find((inc) => inc.id === selectedIncidentId) ?? null,
    [incidents, selectedIncidentId],
  );

  const runAction = async (fn: () => Promise<{ snapshot: PlatformStateSnapshot }>) => {
    setActionBusy(true);
    setActionError(null);
    try {
      const result = await fn();
      if (result.snapshot) {
        applySnapshot(result.snapshot);
      }
    } catch (err) {
      setActionError((err as Error).message);
    } finally {
      setActionBusy(false);
    }
  };

  if (loading && !snapshot) {
    return (
      <div className="sr-shell" style={{ justifyContent: 'center', alignItems: 'center' }}>
        <div>Loading SafeRoute AI Conceptual Prototype (Synthetic City)...</div>
      </div>
    );
  }

  if (!snapshot) {
    return (
      <div className="sr-shell" style={{ justifyContent: 'center', alignItems: 'center' }}>
        <div className="sr-panel" style={{ maxWidth: 460 }}>
          <h2 className="sr-panel-title">Connection Error</h2>
          <p style={{ color: 'var(--text-muted)' }}>
            Unable to connect to SafeRoute AI backend: {error ?? 'Unknown error'}
          </p>
        </div>
      </div>
    );
  }

  const selectedEvaluation = selectedIncident
    ? snapshot.evaluations[selectedIncident.id]
    : undefined;

  return (
    <div className="sr-shell">
      <HeaderBar
        connected={connected}
        dispatcherSession={snapshot.dispatcherSession}
        onOpenSimulator={() => setSimulatorOpen(true)}
      />

      <ScenarioControls
        scenario={snapshot.scenario}
        busy={actionBusy}
        onStart={() => void runAction(() => apiClient.startScenario())}
        onPause={() => void runAction(() => apiClient.pauseScenario())}
        onReset={() => void runAction(() => apiClient.resetScenario())}
      />

      {actionError && (
        <div
          className="sr-alert-banner"
          style={{
            borderColor: 'rgba(244, 63, 94, 0.6)',
            background: 'rgba(136, 19, 55, 0.35)',
            color: '#fecdd3',
          }}
          role="alert"
        >
          <span>{actionError}</span>
          <button
            type="button"
            className="sr-btn sr-btn-sm"
            onClick={() => setActionError(null)}
          >
            Dismiss
          </button>
        </div>
      )}

      <main className="sr-main-grid">
        <CityMapGraph
          nodes={snapshot.nodes}
          edges={snapshot.edges}
          units={snapshot.units}
          incidents={snapshot.incidents}
          selectedIncidentId={selectedIncident?.id ?? null}
          evaluation={selectedEvaluation}
          onSelectIncident={(id) => setSelectedIncidentId(id)}
          onToggleEdgeBlock={(edgeId, blocked) =>
            void runAction(() => apiClient.setEdgeBlocked(edgeId, blocked))
          }
          onUpdateEdgeTraffic={(edgeId, mult) =>
            void runAction(() => apiClient.setEdgeTraffic(edgeId, mult))
          }
          onSetUnitStatus={(unitId, status: UnitStatus) =>
            void runAction(() => apiClient.setUnitStatus(unitId, status))
          }
        />

        <div className="sr-right-stack">
          <IncidentPanel
            incidents={snapshot.incidents}
            selectedIncident={selectedIncident}
            evaluation={selectedEvaluation}
            busy={actionBusy}
            onSelectIncident={(id) => setSelectedIncidentId(id)}
            onApprove={(id) => void runAction(() => apiClient.approveDispatch(id))}
            onOverride={(id, unitId, reason) =>
              void runAction(() => apiClient.overrideDispatch(id, unitId, reason))
            }
            onReject={(id, reason) =>
              void runAction(() => apiClient.rejectIncident(id, reason))
            }
            onSendToReview={(id, reason) =>
              void runAction(() => apiClient.sendToReviewQueue(id, reason))
            }
          />

          <ReviewQueuePanel
            incidents={snapshot.incidents}
            busy={actionBusy}
            onSelectIncident={(id) => setSelectedIncidentId(id)}
            onPromote={(id) =>
              void runAction(() => apiClient.promoteFromReviewQueue(id))
            }
            onReject={(id, reason) =>
              void runAction(() => apiClient.rejectIncident(id, reason))
            }
          />
        </div>
      </main>

      <TimelineAuditPanel entries={snapshot.auditLog} />

      <SignalSimulatorModal
        open={simulatorOpen}
        nodes={snapshot.nodes}
        busy={actionBusy}
        onClose={() => setSimulatorOpen(false)}
        onSubmit={async (signal: SimulatedSignalInput) => {
          await runAction(() => apiClient.ingestSignal(signal));
        }}
      />
    </div>
  );
};

export default App;
