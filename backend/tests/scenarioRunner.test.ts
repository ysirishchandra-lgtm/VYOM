import { describe, expect, it } from 'vitest';
import { SCENARIO_BLOCKED_EDGE_ID } from '../src/graph/cityGraph.js';
import { ScenarioRunner } from '../src/scenario/runner.js';
import { StateManager } from '../src/store/stateManager.js';

describe('Module 7: Warehouse Smoke Incident Scenario Runner', () => {
  it('runs T+0s through T+20s automatically and pauses at T+28s awaiting explicit human approval', () => {
    const state = new StateManager();
    const runner = new ScenarioRunner(state, 1000);

    // T+0s: emergency report received
    const s0 = runner.start(false);
    expect(s0.status).toBe('running');
    expect(s0.simulatedTimeSec).toBe(0);
    expect(s0.steps[0].completed).toBe(true);
    expect(s0.activeIncidentId).toBe('INC-001');
    expect(state.getIncident('INC-001')?.status).toBe('new');

    // T+4s: sensor corroborates
    runner.advanceBy(4);
    expect(state.getSimulatedTimeSec()).toBe(4);
    expect(runner.getState().steps[1].completed).toBe(true);
    expect(state.getIncident('INC-001')?.status).toBe('corroborated');
    expect(state.getIncident('INC-001')?.sources).toHaveLength(2);

    // T+9s: incident created/classified with severity high
    runner.advanceBy(5);
    expect(state.getSimulatedTimeSec()).toBe(9);
    expect(runner.getState().steps[2].completed).toBe(true);
    expect(state.getIncident('INC-001')?.severity).toBe('high');
    expect(state.getIncident('INC-001')?.confidence).toBe(0.9);

    // T+14s: unit recommended (U1 initially fastest)
    runner.advanceBy(5);
    expect(state.getSimulatedTimeSec()).toBe(14);
    expect(runner.getState().steps[3].completed).toBe(true);
    const inc14 = state.getIncident('INC-001')!;
    expect(inc14.status).toBe('awaiting_approval');
    expect(inc14.recommendedUnitId).toBe('U1');
    expect(inc14.dispatchedUnitId).toBeNull();

    // T+20s: road blocked and route recalculated (U2 promoted to #1, U1 rerouted as alternative)
    runner.advanceBy(6);
    expect(state.getSimulatedTimeSec()).toBe(20);
    expect(runner.getState().steps[4].completed).toBe(true);
    expect(state.graph.getEdge(SCENARIO_BLOCKED_EDGE_ID)?.blocked).toBe(true);
    const inc20 = state.getIncident('INC-001')!;
    expect(inc20.recommendedUnitId).toBe('U2');
    expect(inc20.status).toBe('awaiting_approval');
    expect(inc20.dispatchedUnitId).toBeNull();
    const eval20 = state.getEvaluation('INC-001')!;
    expect(eval20.rankings[0].unitId).toBe('U2');
    expect(eval20.rankings[1].unitId).toBe('U1');
    expect(eval20.alternativeRoute?.unitId).toBe('U1');

    // T+28s (even advancing past 28s): waits at human approval gate and NEVER auto-dispatches
    runner.advanceBy(15);
    expect(state.getSimulatedTimeSec()).toBe(28);
    expect(runner.getState().status).toBe('awaiting_approval');
    expect(runner.getState().awaitingHumanApproval).toBe(true);
    expect(runner.getState().steps[5].completed).toBe(false);
    expect(state.getIncident('INC-001')?.status).toBe('awaiting_approval');
    expect(state.unitStore.getUnit('U2')?.status).toBe('available');

    // Explicit human approval completes dispatch and scenario
    const dispatched = state.approveDispatch('INC-001');
    runner.handleHumanDecision('INC-001', 'approved');
    expect(dispatched.status).toBe('dispatched');
    expect(dispatched.dispatchedUnitId).toBe('U2');
    expect(state.unitStore.getUnit('U2')?.status).toBe('busy');
    expect(runner.getState().status).toBe('completed');
    expect(runner.getState().steps[5].completed).toBe(true);

    const exported = state.exportAuditJson();
    const actions = exported.entries.map((e) => e.action);
    expect(actions).toContain('SCENARIO_STARTED');
    expect(actions).toContain('SIGNAL_INGESTED');
    expect(actions).toContain('SIGNAL_DEDUPLICATED');
    expect(actions).toContain('DISPATCH_RECOMMENDED');
    expect(actions).toContain('ROAD_BLOCKED');
    expect(actions).toContain('ROUTE_RECALCULATED');
    expect(actions).toContain('SCENARIO_AWAITING_APPROVAL');
    expect(actions).toContain('DISPATCH_APPROVED');
    expect(actions).toContain('SCENARIO_COMPLETED');

    runner.dispose();
  });

  it('supports pause and reset controls cleanly', () => {
    const state = new StateManager();
    const runner = new ScenarioRunner(state, 1000);

    runner.start(false);
    runner.advanceBy(5);
    expect(state.getSimulatedTimeSec()).toBe(5);

    const paused = runner.pause();
    expect(paused.status).toBe('paused');
    runner.advanceBy(5);
    expect(state.getSimulatedTimeSec()).toBe(5);

    const reset = runner.reset();
    expect(reset.status).toBe('idle');
    expect(reset.simulatedTimeSec).toBe(0);
    expect(state.getIncidents()).toHaveLength(0);
    expect(state.graph.getEdge(SCENARIO_BLOCKED_EDGE_ID)?.blocked).toBe(false);

    runner.dispose();
  });
});
