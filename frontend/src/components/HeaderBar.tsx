import React from 'react';
import {
  Activity,
  Download,
  FlaskConical,
  Radio,
  ShieldCheck,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { apiClient } from '../api/client';

interface HeaderBarProps {
  connected: boolean;
  dispatcherSession: string;
  onOpenSimulator: () => void;
}

export const HeaderBar: React.FC<HeaderBarProps> = ({
  connected,
  dispatcherSession,
  onOpenSimulator,
}) => {
  return (
    <header className="sr-header">
      <div className="sr-brand-group">
        <div className="sr-logo">
          <ShieldCheck size={20} color="#22d3ee" />
          <span>SafeRoute AI</span>
        </div>

        <span className="sr-badge sr-badge-prototype">
          <FlaskConical size={12} />
          Conceptual prototype
        </span>

        <span className="sr-badge sr-badge-synthetic">
          <Activity size={12} />
          Synthetic
        </span>

        <span
          className={`sr-badge ${connected ? 'sr-badge-live' : 'sr-badge-offline'}`}
          title="Live WebSocket status"
        >
          {connected ? <Wifi size={12} /> : <WifiOff size={12} />}
          {connected ? 'Live WS' : 'Offline / Polling'}
        </span>

        <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>
          Session: <strong style={{ color: 'var(--text-secondary)' }}>{dispatcherSession}</strong>
        </span>
      </div>

      <div className="sr-header-actions">
        <button
          type="button"
          className="sr-btn sr-btn-primary"
          onClick={onOpenSimulator}
        >
          <Radio size={14} />
          Simulate Signal
        </button>

        <a
          className="sr-btn"
          href={apiClient.getAuditExportUrl()}
          download="saferoute-ai-audit-log.json"
          style={{ textDecoration: 'none' }}
        >
          <Download size={14} />
          Export Audit JSON
        </a>
      </div>
    </header>
  );
};
