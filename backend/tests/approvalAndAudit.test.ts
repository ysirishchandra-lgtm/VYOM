import { describe, expect, it } from 'vitest';
import { StateManager } from '../src/store/stateManager.js';

describe('Module 6 & 8: Human Approval Gate, Review Queue, and Audit Log', () => {
  it('never dispatches a unit without an explicit human approval or override action', () => {
    const state = new StateManager();

    // Corroborated high-confidence incident evaluates automatically to awaiting_approval
    state.ingestSignal(
      {
        source: 'caller_report',
        locationNode: 'N24',
        type: 'smoke',
        callerCertainty: 'high',
        simulatedTimeSec: 0,
      },
      { evaluateImmediately: false },
    );
    const corroborated = state.ingestSignal(
      {
        source: 'sensor_reading',
        locationNode: 'N24',
        type: 'smoke',
        readingValue: 0.9,
        simulatedTimeSec: 4,
      },
      { evaluateImmediately: true },
    );

    expect(corroborated.incident.status).toBe('awaiting_approval');
    expect(corroborated.incident.dispatchedUnitId).toBeNull();
    expect(corroborated.incident.recommendedUnitId).toBe('U1');
    expect(state.unitStore.getUnit('U1')?.status).toBe('available');

    // Only explicit approval transitions to dispatched
    const approved = state.approveDispatch(corroborated.incident.id);
    expect(approved.status).toBe('dispatched');
    expect(approved.dispatchedUnitId).toBe('U1');
    expect(approved.approvalStatus).toBe('approved');
    expect(state.unitStore.getUnit('U1')?.status).toBe('busy');
  });

  it('supports human override to another eligible unit and records override in audit log', () => {
    const state = new StateManager();

    state.ingestSignal(
      { source: 'caller_report', locationNode: 'N24', type: 'smoke', callerCertainty: 'high' },
      { evaluateImmediately: false },
    );
    const { incident } = state.ingestSignal(
      { source: 'sensor_reading', locationNode: 'N24', type: 'smoke', readingValue: 0.9 },
      { evaluateImmediately: true },
    );

    const overridden = state.overrideDispatch(incident.id, 'U2', 'Closer staging access');
    expect(overridden.status).toBe('dispatched');
    expect(overridden.dispatchedUnitId).toBe('U2');
    expect(overridden.approvalStatus).toBe('overridden');
    expect(state.unitStore.getUnit('U2')?.status).toBe('busy');
    expect(state.unitStore.getUnit('U1')?.status).toBe('available');

    const auditOverride = state
      .getAuditLog()
      .find((e) => e.action === 'DISPATCH_OVERRIDDEN');
    expect(auditOverride).toBeDefined();
    expect(auditOverride?.details.chosenUnitId).toBe('U2');
    expect(auditOverride?.details.overrideReason).toBe('Closer staging access');
  });

  it('keeps low-confidence and false-alarm incidents visible in the review queue and blocks direct approval', () => {
    const state = new StateManager();

    const low = state.ingestSignal({
      source: 'caller_report',
      locationNode: 'N12',
      type: 'alarm',
      callerCertainty: 'low',
    });

    expect(low.incident.status).toBe('under_review');
    expect(low.incident.confidence).toBeLessThan(0.6);
    expect(() => state.approveDispatch(low.incident.id)).toThrow(/review queue/);

    // Verify it stays in incidents list and is never auto-dismissed
    expect(state.getIncidents().some((i) => i.id === low.incident.id && i.status === 'under_review')).toBe(
      true,
    );
  });

  it('records all actions and exports valid JSON audit payload', () => {
    const state = new StateManager();

    const res = state.ingestSignal({
      source: 'caller_report',
      locationNode: 'N24',
      type: 'smoke',
      callerCertainty: 'high',
    });
    state.sendToReviewQueue(res.incident.id, 'Needs manual call-back');
    state.promoteFromReviewQueue(res.incident.id);
    state.rejectIncident(res.incident.id, 'Confirmed scheduled flare drill');

    const exported = state.exportAuditJson();
    expect(exported.prototypeNotice).toBe('Conceptual prototype');
    expect(exported.scenarioNotice).toBe('Synthetic');
    expect(exported.entryCount).toBe(exported.entries.length);

    const jsonString = JSON.stringify(exported);
    const parsed = JSON.parse(jsonString);
    const actions = parsed.entries.map((e: { action: string }) => e.action);
    expect(actions).toContain('SIGNAL_INGESTED');
    expect(actions).toContain('SCORING_EVALUATED');
    expect(actions).toContain('SENT_TO_REVIEW_QUEUE');
    expect(actions).toContain('REVIEW_PROMOTED');
    expect(actions).toContain('DISPATCH_RECOMMENDED');
    expect(actions).toContain('INCIDENT_REJECTED');
  });
});
