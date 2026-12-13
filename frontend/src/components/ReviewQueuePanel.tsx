import React from 'react';
import { ArrowUpRight, Eye, ShieldAlert, X } from 'lucide-react';
import { Incident } from '../types';

interface ReviewQueuePanelProps {
  incidents: Incident[];
  busy: boolean;
  onSelectIncident: (id: string) => void;
  onPromote: (incidentId: string) => void;
  onReject: (incidentId: string, reason: string) => void;
}

export const ReviewQueuePanel: React.FC<ReviewQueuePanelProps> = ({
  incidents,
  busy,
  onSelectIncident,
  onPromote,
  onReject,
}) => {
  const reviewItems = incidents.filter((inc) => inc.status === 'under_review');

  return (
    <section className="sr-panel" aria-label="Review Queue">
      <div className="sr-panel-header">
        <h2 className="sr-panel-title">
          <Eye size={16} color="#c084fc" />
          Review Queue ({reviewItems.length})
        </h2>
        <span className="sr-pill sr-pill-review">Never Auto-Dismissed</span>
      </div>

      {reviewItems.length === 0 ? (
        <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
          No low-confidence or false-alarm-flagged incidents currently held in review.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {reviewItems.map((item) => (
            <div
              key={item.id}
              className="sr-kv-card"
              style={{
                borderColor: 'rgba(168, 85, 247, 0.45)',
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
              }}
            >
              <div className="sr-panel-header">
                <strong>
                  {item.id} · {item.type.toUpperCase()} @ {item.locationNode}
                </strong>
                <span className="sr-pill sr-pill-review">
                  {item.falseAlarmFlagged
                    ? 'False Alarm Flagged'
                    : `Low Confidence (${item.confidence.toFixed(2)} simulated)`}
                </span>
              </div>

              <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', display: 'flex', gap: 6, alignItems: 'center' }}>
                <ShieldAlert size={13} color="#d8b4fe" />
                <span>{item.reviewReason ?? 'Held for human verification'}</span>
              </div>

              <div className="sr-controls-row">
                <button
                  type="button"
                  className="sr-btn sr-btn-sm"
                  onClick={() => onSelectIncident(item.id)}
                >
                  Inspect
                </button>
                <button
                  type="button"
                  className="sr-btn sr-btn-sm sr-btn-primary"
                  disabled={busy}
                  onClick={() => onPromote(item.id)}
                >
                  <ArrowUpRight size={12} />
                  Evaluate for Approval
                </button>
                <button
                  type="button"
                  className="sr-btn sr-btn-sm sr-btn-danger"
                  disabled={busy}
                  onClick={() =>
                    onReject(item.id, 'Human dispatcher confirmed false alarm in review queue')
                  }
                >
                  <X size={12} />
                  Reject
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
