import React, { useState } from 'react';
import { ClipboardList, Download, History } from 'lucide-react';
import { apiClient } from '../api/client';
import { AuditEntry } from '../types';

interface TimelineAuditPanelProps {
  entries: AuditEntry[];
}

export const TimelineAuditPanel: React.FC<TimelineAuditPanelProps> = ({ entries }) => {
  const [tab, setTab] = useState<'timeline' | 'audit'>('timeline');
  const reversed = [...entries].reverse();

  return (
    <section className="sr-panel" aria-label="Timeline and Audit Log">
      <div className="sr-panel-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            type="button"
            className={`sr-btn sr-btn-sm ${tab === 'timeline' ? 'sr-btn-primary' : ''}`}
            onClick={() => setTab('timeline')}
          >
            <History size={13} />
            Event Timeline ({entries.length})
          </button>
          <button
            type="button"
            className={`sr-btn sr-btn-sm ${tab === 'audit' ? 'sr-btn-primary' : ''}`}
            onClick={() => setTab('audit')}
          >
            <ClipboardList size={13} />
            Audit Log ({entries.length})
          </button>
        </div>

        <a
          className="sr-btn sr-btn-sm"
          href={apiClient.getAuditExportUrl()}
          download="saferoute-ai-audit-log.json"
          style={{ textDecoration: 'none' }}
        >
          <Download size={13} />
          Export Audit JSON
        </a>
      </div>

      {reversed.length === 0 ? (
        <div style={{ color: 'var(--text-muted)', fontSize: 12, padding: '8px 0' }}>
          No simulated events logged yet. Start the scenario or inject a simulated signal to
          populate the timeline and audit trail.
        </div>
      ) : (
        <div className="sr-timeline-list">
          {reversed.map((entry) => (
            <div key={entry.id} className="sr-timeline-row">
              <span className="sr-mono" style={{ color: '#67e8f9', fontWeight: 700 }}>
                T+{entry.simulatedTimeSec}s (Sim)
              </span>

              <span className="sr-pill sr-pill-low" style={{ justifySelf: 'start' }}>
                {entry.action}
              </span>

              <span style={{ color: 'var(--text-primary)' }}>
                {tab === 'audit' ? `[${entry.id}] ${entry.summary}` : entry.summary}
              </span>

              <span
                style={{
                  color: 'var(--text-muted)',
                  fontSize: 11,
                  textAlign: 'right',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
                title={`${entry.userAction} · ${entry.timestamp}`}
              >
                {entry.userAction} · {entry.timestamp.slice(11, 19)}Z
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
