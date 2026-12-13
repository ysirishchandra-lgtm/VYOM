import { describe, expect, it } from 'vitest';
import { CityGraph, SCENARIO_BLOCKED_EDGE_ID } from '../src/graph/cityGraph.js';
import { DispatchEngine } from '../src/dispatch/engine.js';
import { UnitStore } from '../src/units/unitStore.js';
import { Incident } from '../src/types/domain.js';

function makeSmokeIncident(locationNode = 'N24'): Incident {
  return {
    id: 'INC-001',
    locationNode,
    locationLabel: 'Warehouse 4B · Industrial Sector',
    type: 'smoke',
    severity: 'high',
    confidence: 0.9,
    confidenceLabel: 'simulated',
    sources: [],
    status: 'corroborated',
    falseAlarmFlagged: false,
    reviewReason: null,
    recommendedUnitId: null,
    dispatchedUnitId: null,
    routeStatus: 'Pending',
    approvalStatus: 'pending',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:09Z',
    simulatedCreatedAtSec: 0,
    simulatedUpdatedAtSec: 9,
  };
}

describe('Module 5: Dispatch Engine (Filtering, Shortest-Time Ranking, Re-routing)', () => {
  it('filters out out-of-service, busy, and unsuitable unit types with explicit reasons', () => {
    const graph = new CityGraph();
    const units = new UnitStore();
    units.markOutOfService('U4');
    const engine = new DispatchEngine(graph);

    const evaluation = engine.evaluate(makeSmokeIncident('N24'), units.getUnits(), 14);

    // U1 and U2 are available fire engines; U4 is out_of_service; U3 & U5 are ambulances (and U5 is busy)
    expect(evaluation.rankings.map((r) => r.unitId)).toEqual(['U1', 'U2']);
    const excludedIds = evaluation.excludedUnits.map((e) => e.unitId);
    expect(excludedIds).toContain('U3');
    expect(excludedIds).toContain('U4');
    expect(excludedIds).toContain('U5');

    const u4Reason = evaluation.excludedUnits.find((e) => e.unitId === 'U4')?.reason;
    const u3Reason = evaluation.excludedUnits.find((e) => e.unitId === 'U3')?.reason;
    const u5Reason = evaluation.excludedUnits.find((e) => e.unitId === 'U5')?.reason;
    expect(u4Reason).toContain('out of service');
    expect(u3Reason).toContain('unsuitable');
    expect(u5Reason).toContain('busy');
  });

  it('ranks units by weighted graph travel time rather than straight-line distance', () => {
    const graph = new CityGraph();
    const units = new UnitStore();
    const engine = new DispatchEngine(graph);

    // U1 at N05 is closer by Euclidean distance to N24 than U2 at N27.
    const u1Node = graph.getNode('N05')!;
    const u2Node = graph.getNode('N27')!;
    const targetNode = graph.getNode('N24')!;
    const distU1 = Math.hypot(u1Node.x - targetNode.x, u1Node.y - targetNode.y);
    const distU2 = Math.hypot(u2Node.x - targetNode.x, u2Node.y - targetNode.y);
    expect(distU1).toBeLessThan(distU2);

    // Initially U1 is faster by graph travel time (135s vs 175s)
    const initialEval = engine.evaluate(makeSmokeIncident('N24'), units.getUnits(), 14);
    expect(initialEval.recommendedUnitId).toBe('U1');
    expect(initialEval.rankings[0].estimatedTravelTimeSec).toBe(135);
    expect(initialEval.rankings[1].unitId).toBe('U2');
    expect(initialEval.rankings[1].estimatedTravelTimeSec).toBe(175);

    // Apply heavy traffic multiplier along U1's direct arterial roads so U1 is still
    // straight-line closer, yet U2 wins on graph travel time!
    graph.setTrafficMultiplier('E_N15_N24', 5.0);
    graph.setTrafficMultiplier('E_N05_N14', 4.0);

    const trafficEval = engine.evaluate(makeSmokeIncident('N24'), units.getUnits(), 16);
    expect(trafficEval.recommendedUnitId).toBe('U2');
    expect(trafficEval.rankings[0].unitId).toBe('U2');
    expect(trafficEval.rankings[0].estimatedTravelTimeSec).toBe(175);
    expect(trafficEval.rankings[1].estimatedTravelTimeSec).toBeGreaterThan(175);
  });

  it('re-routes and updates rankings and alternative route when a road edge is blocked', () => {
    const graph = new CityGraph();
    const units = new UnitStore();
    const engine = new DispatchEngine(graph);
    const incident = makeSmokeIncident('N24');

    const before = engine.evaluate(incident, units.getUnits(), 14);
    expect(before.recommendedUnitId).toBe('U1');
    expect(before.recommendedRoute?.pathEdges).toContain(SCENARIO_BLOCKED_EDGE_ID);

    // Block critical edge E_N15_N24
    graph.setEdgeBlocked(SCENARIO_BLOCKED_EDGE_ID, true);

    const after = engine.evaluate(incident, units.getUnits(), 20);
    expect(after.recommendedUnitId).toBe('U2');
    expect(after.rankings[0].unitId).toBe('U2');
    expect(after.rankings[1].unitId).toBe('U1');
    expect(after.rankings[1].pathEdges).not.toContain(SCENARIO_BLOCKED_EDGE_ID);
    expect(after.rankings[1].estimatedTravelTimeSec).toBe(220);
    expect(after.alternativeRoute?.unitId).toBe('U1');
    expect(after.routeStatus).toContain('Rerouted around blocked road');
  });
});
