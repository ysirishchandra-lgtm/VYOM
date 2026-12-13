import { describe, expect, it } from 'vitest';
import { CityGraph, SCENARIO_BLOCKED_EDGE_ID } from '../src/graph/cityGraph.js';

describe('Module 1: Synthetic City Road Graph', () => {
  it('generates a synthetic weighted road graph between 40 and 80 nodes', () => {
    const graph = new CityGraph();
    const nodes = graph.getNodes();
    const edges = graph.getEdges();

    expect(nodes.length).toBe(54);
    expect(nodes.length).toBeGreaterThanOrEqual(40);
    expect(nodes.length).toBeLessThanOrEqual(80);
    expect(edges.length).toBeGreaterThan(80);

    for (const edge of edges) {
      expect(edge.baseTravelTimeSec).toBeGreaterThan(0);
      expect(edge.trafficMultiplier).toBe(1.0);
      expect(edge.blocked).toBe(false);
    }
  });

  it('supports blocking and restoring road edges', () => {
    const graph = new CityGraph();
    const initialEdge = graph.getEdge(SCENARIO_BLOCKED_EDGE_ID);
    expect(initialEdge).toBeDefined();
    expect(initialEdge?.blocked).toBe(false);
    expect(graph.getEffectiveTravelTime(initialEdge!)).toBe(50);

    const blockedEdge = graph.setEdgeBlocked(SCENARIO_BLOCKED_EDGE_ID, true);
    expect(blockedEdge.blocked).toBe(true);
    expect(graph.getEffectiveTravelTime(blockedEdge)).toBe(Number.POSITIVE_INFINITY);

    const restoredEdge = graph.setEdgeBlocked(SCENARIO_BLOCKED_EDGE_ID, false);
    expect(restoredEdge.blocked).toBe(false);
    expect(graph.getEffectiveTravelTime(restoredEdge)).toBe(50);
  });

  it('supports updating traffic multipliers per edge', () => {
    const graph = new CityGraph();
    const updated = graph.setTrafficMultiplier('E_N05_N06', 2.5);
    expect(updated.trafficMultiplier).toBe(2.5);
    expect(graph.getEffectiveTravelTime(updated)).toBe(100);

    expect(() => graph.setTrafficMultiplier('E_N05_N06', 0)).toThrow();
    expect(() => graph.setEdgeBlocked('UNKNOWN_EDGE', true)).toThrow();
  });
});
