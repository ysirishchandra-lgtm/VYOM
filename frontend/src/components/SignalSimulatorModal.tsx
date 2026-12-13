import React, { useState } from 'react';
import { Radio, X } from 'lucide-react';
import {
  CityNode,
  IncidentType,
  SignalSourceType,
  SimulatedSignalInput,
} from '../types';

interface SignalSimulatorModalProps {
  open: boolean;
  nodes: CityNode[];
  busy: boolean;
  onClose: () => void;
  onSubmit: (signal: SimulatedSignalInput) => Promise<void>;
}

export const SignalSimulatorModal: React.FC<SignalSimulatorModalProps> = ({
  open,
  nodes,
  busy,
  onClose,
  onSubmit,
}) => {
  const [source, setSource] = useState<SignalSourceType>('caller_report');
  const [locationNode, setLocationNode] = useState<string>('N18');
  const [type, setType] = useState<IncidentType>('alarm');
  const [callerCertainty, setCallerCertainty] = useState<'high' | 'medium' | 'low'>('low');
  const [readingValue, setReadingValue] = useState<number>(0.22);
  const [falseAlarmFlag, setFalseAlarmFlag] = useState<boolean>(false);
  const [summary, setSummary] = useState<string>(
    'Synthetic low-certainty caller report near sector N18',
  );

  if (!open) return null;

  const submitPreset = async (preset: SimulatedSignalInput) => {
    await onSubmit(preset);
    onClose();
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSubmit({
      source,
      locationNode,
      type,
      summary,
      callerCertainty: source === 'caller_report' ? callerCertainty : undefined,
      readingValue: source === 'sensor_reading' ? readingValue : undefined,
      falseAlarmFlag,
    });
    onClose();
  };

  return (
    <div className="sr-modal-backdrop" role="dialog" aria-modal="true" aria-label="Simulate Signal">
      <div className="sr-modal">
        <div className="sr-panel-header">
          <h3 className="sr-panel-title">
            <Radio size={16} color="#22d3ee" />
            Simulated Signal Ingestion (2 Sources Only)
          </h3>
          <button type="button" className="sr-btn sr-btn-sm" onClick={onClose}>
            <X size={14} />
          </button>
        </div>

        <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
          Accepts only simulated <code>caller_report</code> or <code>sensor_reading</code>{' '}
          payloads. Low-confidence or false-alarm signals go directly to the Review Queue.
        </div>

        <div className="sr-controls-box">
          <strong style={{ fontSize: 12 }}>Quick Synthetic Presets</strong>
          <div className="sr-controls-row">
            <button
              type="button"
              className="sr-btn sr-btn-sm sr-btn-warning"
              disabled={busy}
              onClick={() =>
                void submitPreset({
                  source: 'caller_report',
                  locationNode: 'N18',
                  type: 'smoke',
                  callerCertainty: 'low',
                  summary: 'Synthetic caller report: uncertain if faint steam or smoke at N18.',
                })
              }
            >
              Inject Low-Confidence Caller (Review Queue)
            </button>

            <button
              type="button"
              className="sr-btn sr-btn-sm"
              disabled={busy}
              onClick={() =>
                void submitPreset({
                  source: 'sensor_reading',
                  locationNode: 'N32',
                  type: 'alarm',
                  readingValue: 0.15,
                  falseAlarmFlag: true,
                  summary: 'Synthetic sensor spike flagged as probable dust false alarm at N32.',
                })
              }
            >
              Inject False-Alarm Sensor (Review Queue)
            </button>
          </div>
        </div>

        <form onSubmit={(e) => void handleFormSubmit(e)} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="sr-kv-grid">
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Signal Source</span>
              <select
                className="sr-select"
                value={source}
                onChange={(e) => setSource(e.target.value as SignalSourceType)}
              >
                <option value="caller_report">caller_report (Simulated)</option>
                <option value="sensor_reading">sensor_reading (Simulated)</option>
              </select>
            </label>

            <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Synthetic Location Node</span>
              <select
                className="sr-select"
                value={locationNode}
                onChange={(e) => setLocationNode(e.target.value)}
              >
                {nodes.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.id} · {n.label}
                  </option>
                ))}
              </select>
            </label>

            <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Incident Category</span>
              <select
                className="sr-select"
                value={type}
                onChange={(e) => setType(e.target.value as IncidentType)}
              >
                <option value="smoke">smoke</option>
                <option value="alarm">alarm</option>
                <option value="hazard">hazard</option>
                <option value="medical">medical</option>
              </select>
            </label>

            {source === 'caller_report' ? (
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Caller Certainty</span>
                <select
                  className="sr-select"
                  value={callerCertainty}
                  onChange={(e) =>
                    setCallerCertainty(e.target.value as 'high' | 'medium' | 'low')
                  }
                >
                  <option value="low">low (0.32 simulated)</option>
                  <option value="medium">medium (0.42 simulated)</option>
                  <option value="high">high (0.48 simulated)</option>
                </select>
              </label>
            ) : (
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  Sensor Reading (0.0 – 1.0)
                </span>
                <input
                  type="number"
                  min={0}
                  max={1}
                  step={0.05}
                  className="sr-input"
                  value={readingValue}
                  onChange={(e) => setReadingValue(Number(e.target.value))}
                />
              </label>
            )}
          </div>

          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
            <input
              type="checkbox"
              checked={falseAlarmFlag}
              onChange={(e) => setFalseAlarmFlag(e.target.checked)}
            />
            Flag as potential false alarm (forces Review Queue)
          </label>

          <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Synthetic Summary</span>
            <input
              type="text"
              className="sr-input"
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
            />
          </label>

          <div className="sr-controls-row" style={{ justifyContent: 'flex-end' }}>
            <button type="button" className="sr-btn" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="sr-btn sr-btn-primary" disabled={busy}>
              Ingest Simulated Signal
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
