import React from 'react';
import { AlertTriangle, CheckCircle2, Clock, Pause, Play, RotateCcw } from 'lucide-react';
import { ScenarioState } from '../types';

interface ScenarioControlsProps {
  scenario: ScenarioState;
  busy: boolean;
  onStart: () => void;
  onPause: () => void;
  onReset: () => void;
}

export const ScenarioControls: React.FC<ScenarioControlsProps> = ({
  scenario,
  busy,
  onStart,
  onPause,
  onReset,
}) => {
  const canStart =
    scenario.status === 'idle' ||
    scenario.status === 'paused' ||
    scenario.status === 'completed';
  const canPause = scenario.status === 'running';

  return (
    <section className="sr-scenario-bar" aria-label="Scenario Runner">
      <div className="sr-scenario-top">
        <div className="sr-scenario-title">
          <strong style={{ fontSize: 13, color: '#ffffff' }}>
            Scenario Runner: {scenario.name}
          </strong>
          <span className="sr-badge sr-badge-synthetic">Synthetic scenario</span>
          <span className="sr-sim-clock" data-testid="simulated-time">
            <Clock size={13} />
            Simulated time: T+{scenario.simulatedTimeSec}s
          </span>
          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            Status:{' '}
            <strong style={{ color: '#e2e8f0', textTransform: 'uppercase' }}>
              {scenario.status.replace('_', ' ')}
            </strong>
          </span>
        </div>

        <div className="sr-header-actions">
          <button
            type="button"
            className="sr-btn sr-btn-primary"
            disabled={!canStart || busy}
            onClick={onStart}
          >
            <Play size={14} />
            {scenario.status === 'paused' ? 'Resume' : 'Start'}
          </button>

          <button
            type="button"
            className="sr-btn"
            disabled={!canPause || busy}
            onClick={onPause}
          >
            <Pause size={14} />
            Pause
          </button>

          <button
            type="button"
            className="sr-btn"
            disabled={busy}
            onClick={onReset}
          >
            <RotateCcw size={14} />
            Reset
          </button>
        </div>
      </div>

      {scenario.awaitingHumanApproval && (
        <div className="sr-alert-banner" role="status">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <AlertTriangle size={16} />
            <span>
              <strong>Human Approval Gate (T+28s Simulated):</strong> Dispatch cannot proceed
              automatically. Review the recalculated route and click{' '}
              <strong>Approve Dispatch</strong> or <strong>Override</strong> in the Incident Panel.
            </span>
          </div>
        </div>
      )}

      <div className="sr-steps-track">
        {scenario.steps.map((step) => {
          const isGateWaiting =
            step.key === 'dispatcher_approval' &&
            scenario.awaitingHumanApproval &&
            !step.completed;
          return (
            <div
              key={step.key}
              className={`sr-step-pill ${step.completed ? 'done' : ''} ${isGateWaiting ? 'gate' : ''}`}
            >
              {step.completed ? (
                <CheckCircle2 size={13} color="#34d399" style={{ flexShrink: 0 }} />
              ) : (
                <Clock size={13} style={{ flexShrink: 0, opacity: 0.75 }} />
              )}
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {step.label}
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
};
