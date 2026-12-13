import React, { useEffect, useState } from 'react';
import {
  AlertOctagon,
  Check,
  Eye,
  GitFork,
  ShieldAlert,
  X,
} from 'lucide-react';
import { DispatchEvaluation, Incident } from '../types';

interface IncidentPanelProps {
  incidents: Incident[];
  selectedIncident: Incident | null;
  evaluation: DispatchEvaluation | undefined;
  busy: boolean;
  onSelectIncident: (id: string) => void;
  onApprove: (incidentId: string) => void;
  onOverride: (incidentId: string, unitId: string, reason: string) => void;
  onReject: (incidentId: string, reason: string) => void;
  onSendToReview: (incidentId: string, reason: string) => void;
}

export const IncidentPanel: React.FC<IncidentPanelProps> = ({
  incidents,
  selectedIncident,
  evaluation,
  busy,
  onSelectIncident,
  onApprove,
  onOverride,
  onReject,
  onSendToReview,
}) => {
  const [overrideUnitId, setOverrideUnitId] = useState<string>('');
  const [overrideReason, setOverrideReason] = useState<string>(
    'Dispatcher tactical staging preference',
  );
  const [showOverrideForm, setShowOverrideForm] = useState<boolean>(false);

  const alternativeRankings = (evaluation?.rankings ?? []).filter(
    (r) => r.unitId !== selectedIncident?.recommendedUnitId,
  );

  useEffect(() => {
    if (alternativeRankings.length > 0) {
      setOverrideUnitId(alternativeRankings[0].unitId);
    } else {
      setOverrideUnitId('');
    }
    setShowOverrideForm(false);
  }, [selectedIncident?.id, selectedIncident?.recommendedUnitId]);

  const severityClass = (sev: Incident['severity']) =>
    sev === 'high' ? 'sr-pill-high' : sev === 'medium' ? 'sr-pill-medium' : 'sr-pill-low';

  const approvalBadgeClass = (status: Incident['status']) => {
    if (status === 'dispatched') return 'sr-pill-dispatched';
    if (status === 'under_review') return 'sr-pill-review';
    if (status === 'rejected') return 'sr-pill-high';
    return 'sr-pill-awaiting';
  };

  return (
    <section className="sr-panel" aria-label="Incident Panel">
      <div className="sr-panel-header">
        <h2 className="sr-panel-title">
          <AlertOctagon size={16} color="#f43f5e" />
          Incident Panel
        </h2>

        {incidents.length > 0 && (
          <select
            aria-label="Select active incident"
            className="sr-select"
            value={selectedIncident?.id ?? ''}
            onChange={(e) => onSelectIncident(e.target.value)}
          >
            {incidents.map((inc) => (
              <option key={inc.id} value={inc.id}>
                {inc.id} · {inc.type.toUpperCase()} @ {inc.locationNode} ({inc.status.replace('_', ' ')})
              </option>
            ))}
          </select>
        )}
      </div>

      {!selectedIncident ? (
        <div
          style={{
            padding: '18px 12px',
            borderRadius: 8,
            border: '1px dashed var(--border-strong)',
            color: 'var(--text-muted)',
            textAlign: 'center',
          }}
        >
          No synthetic incident active. Click <strong>Start</strong> in the Scenario Runner
          or use <strong>Simulate Signal</strong> to ingest a synthetic signal.
        </div>
      ) : (
        <>
          <div className="sr-kv-grid">
            <div className="sr-kv-card">
              <div className="sr-kv-label">Incident & Type</div>
              <div className="sr-kv-value">
                {selectedIncident.id} ·{' '}
                <span style={{ textTransform: 'capitalize' }}>{selectedIncident.type}</span>
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                {selectedIncident.locationNode} · {selectedIncident.locationLabel}
              </div>
            </div>

            <div className="sr-kv-card">
              <div className="sr-kv-label">Severity & Confidence (Simulated)</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <span className={`sr-pill ${severityClass(selectedIncident.severity)}`}>
                  {selectedIncident.severity}
                </span>
                <span className="sr-kv-value" data-testid="incident-confidence">
                  {selectedIncident.confidence.toFixed(2)} (simulated)
                </span>
              </div>
            </div>

            <div className="sr-kv-card">
              <div className="sr-kv-label">Recommended Unit</div>
              <div className="sr-kv-value" data-testid="recommended-unit">
                {selectedIncident.dispatchedUnitId
                  ? `${selectedIncident.dispatchedUnitId} (Dispatched)`
                  : selectedIncident.recommendedUnitId ?? 'None yet'}
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                Sources: {selectedIncident.sources.map((s) => s.source).join(' + ')}
              </div>
            </div>

            <div className="sr-kv-card">
              <div className="sr-kv-label">Approval Status</div>
              <div>
                <span
                  className={`sr-pill ${approvalBadgeClass(selectedIncident.status)}`}
                  data-testid="approval-status"
                >
                  {selectedIncident.status.replace(/_/g, ' ')}
                </span>
              </div>
            </div>
          </div>

          <div className="sr-kv-card">
            <div className="sr-kv-label">Route Status (Simulated Travel Time)</div>
            <div style={{ fontSize: 12, color: '#e2e8f0' }} data-testid="route-status">
              {selectedIncident.routeStatus}
            </div>
          </div>

          {/* Unit rankings and filter exclusions */}
          {evaluation && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div
                style={{
                  fontSize: 12,
                  fontWeight: 700,
                  color: 'var(--text-secondary)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <GitFork size={13} color="#22d3ee" />
                Dispatch Rankings (Graph Shortest Time — Simulated)
              </div>

              <div className="sr-rank-list">
                {evaluation.rankings.map((entry) => (
                  <div
                    key={entry.unitId}
                    className={`sr-rank-item ${entry.rank === 1 ? 'top' : ''}`}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                      }}
                    >
                      <strong>
                        #{entry.rank} {entry.unitId} ({entry.callsign})
                      </strong>
                      <span className="sr-mono" style={{ color: '#67e8f9', fontWeight: 700 }}>
                        {entry.estimatedTravelTimeSec}s simulated
                      </span>
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                      {entry.reason}
                    </div>
                    <div className="sr-mono" style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                      Path: {entry.pathNodes.join(' → ')}
                    </div>
                  </div>
                ))}

                {evaluation.excludedUnits.length > 0 && (
                  <div
                    style={{
                      padding: '6px 8px',
                      borderRadius: 8,
                      background: 'rgba(15, 23, 42, 0.7)',
                      border: '1px solid var(--border-subtle)',
                      fontSize: 11,
                      color: 'var(--text-muted)',
                    }}
                  >
                    <strong style={{ color: 'var(--text-secondary)' }}>Excluded units:</strong>{' '}
                    {evaluation.excludedUnits
                      .map((u) => `${u.unitId} (${u.reason})`)
                      .join(' · ')}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Dispatcher Human-in-the-Loop Controls */}
          <div className="sr-controls-box">
            <div style={{ fontSize: 11, color: '#fbbf24', display: 'flex', gap: 6, alignItems: 'center' }}>
              <ShieldAlert size={13} />
              <span>
                Human approval required: no unit can be dispatched without clicking Approve or Override.
              </span>
            </div>

            <div className="sr-controls-row">
              <button
                type="button"
                className="sr-btn sr-btn-approve"
                disabled={
                  busy ||
                  selectedIncident.status !== 'awaiting_approval' ||
                  !selectedIncident.recommendedUnitId
                }
                onClick={() => onApprove(selectedIncident.id)}
              >
                <Check size={14} />
                Approve Dispatch
              </button>

              <button
                type="button"
                className="sr-btn sr-btn-warning"
                disabled={
                  busy ||
                  selectedIncident.status !== 'awaiting_approval' ||
                  alternativeRankings.length === 0
                }
                onClick={() => setShowOverrideForm((prev) => !prev)}
              >
                Override
              </button>

              <button
                type="button"
                className="sr-btn"
                disabled={
                  busy ||
                  selectedIncident.status === 'dispatched' ||
                  selectedIncident.status === 'rejected' ||
                  selectedIncident.status === 'under_review'
                }
                onClick={() =>
                  onSendToReview(selectedIncident.id, 'Sent to review queue by dispatcher')
                }
              >
                <Eye size={14} />
                Send to Review Queue
              </button>

              <button
                type="button"
                className="sr-btn sr-btn-danger"
                disabled={
                  busy ||
                  selectedIncident.status === 'dispatched' ||
                  selectedIncident.status === 'rejected'
                }
                onClick={() => onReject(selectedIncident.id, 'Rejected by human dispatcher')}
              >
                <X size={14} />
                Reject
              </button>
            </div>

            {showOverrideForm && alternativeRankings.length > 0 && (
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                  paddingTop: 6,
                  borderTop: '1px solid var(--border-subtle)',
                }}
              >
                <div className="sr-controls-row" style={{ alignItems: 'center' }}>
                  <label htmlFor="override-unit-select" style={{ fontSize: 12 }}>
                    Choose Unit:
                  </label>
                  <select
                    id="override-unit-select"
                    className="sr-select"
                    value={overrideUnitId}
                    onChange={(e) => setOverrideUnitId(e.target.value)}
                  >
                    {alternativeRankings.map((r) => (
                      <option key={r.unitId} value={r.unitId}>
                        {r.unitId} ({r.callsign}) — {r.estimatedTravelTimeSec}s simulated
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sr-controls-row" style={{ alignItems: 'center' }}>
                  <input
                    type="text"
                    aria-label="Override reason"
                    className="sr-input"
                    style={{ flex: 1 }}
                    value={overrideReason}
                    onChange={(e) => setOverrideReason(e.target.value)}
                    placeholder="Reason for unit override"
                  />
                  <button
                    type="button"
                    className="sr-btn sr-btn-warning"
                    disabled={busy || !overrideUnitId}
                    onClick={() =>
                      onOverride(selectedIncident.id, overrideUnitId, overrideReason)
                    }
                  >
                    Confirm Override Dispatch
                  </button>
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
};
