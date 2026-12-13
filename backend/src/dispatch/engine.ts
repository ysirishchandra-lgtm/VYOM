import { CityGraph } from '../graph/cityGraph.js';
import {
  CityEdge,
  DispatchEvaluation,
  ExcludedUnitEntry,
  Incident,
  IncidentType,
  ResponseUnit,
  RoutePreview,
  UnitRankEntry,
  UnitType,
} from '../types/domain.js';

const SUITABLE_UNIT_TYPES: Record<IncidentType, readonly UnitType[]> = {
  smoke: ['fire_engine'],
  alarm: ['fire_engine'],
  hazard: ['fire_engine'],
  medical: ['ambulance'],
};

export interface ShortestPathResult {
  totalTimeSec: number;
  pathNodes: string[];
  pathEdges: string[];
}

/**
 * Computes shortest travel-time path using Dijkstra's algorithm on effective edge weights
 * (`baseTravelTimeSec * trafficMultiplier`), skipping blocked edges and optional excluded edges.
 * Straight-line (Euclidean) distance is intentionally never used.
 */
export function findShortestTravelTimePath(
  graph: CityGraph,
  startNode: string,
  targetNode: string,
  extraBlockedEdgeIds: ReadonlySet<string> = new Set(),
): ShortestPathResult | null {
  if (!graph.hasNode(startNode) || !graph.hasNode(targetNode)) {
    return null;
  }

  if (startNode === targetNode) {
    return {
      totalTimeSec: 0,
      pathNodes: [startNode],
      pathEdges: [],
    };
  }

  const dist = new Map<string, number>();
  const prevNode = new Map<string, string>();
  const prevEdge = new Map<string, string>();
  const visited = new Set<string>();

  for (const node of graph.getNodes()) {
    dist.set(node.id, Number.POSITIVE_INFINITY);
  }
  dist.set(startNode, 0);

  // Min-priority queue via small frontier array (54 nodes makes O(V log V) / array min fast and transparent)
  const queue: Array<{ nodeId: string; cost: number }> = [{ nodeId: startNode, cost: 0 }];

  while (queue.length > 0) {
    queue.sort((a, b) => a.cost - b.cost);
    const current = queue.shift()!;

    if (visited.has(current.nodeId)) {
      continue;
    }
    visited.add(current.nodeId);

    if (current.nodeId === targetNode) {
      break;
    }

    const currentCost = dist.get(current.nodeId) ?? Number.POSITIVE_INFINITY;
    if (!Number.isFinite(currentCost)) {
      break;
    }

    const incidentEdges: CityEdge[] = graph.getIncidentEdges(current.nodeId);
    for (const edge of incidentEdges) {
      if (edge.blocked || extraBlockedEdgeIds.has(edge.id)) {
        continue;
      }
      const neighbor = edge.from === current.nodeId ? edge.to : edge.from;
      if (visited.has(neighbor)) {
        continue;
      }

      const weight = graph.getEffectiveTravelTime(edge);
      if (!Number.isFinite(weight)) {
        continue;
      }

      const candidateCost = Math.round((currentCost + weight) * 100) / 100;
      const bestKnown = dist.get(neighbor) ?? Number.POSITIVE_INFINITY;
      if (candidateCost < bestKnown) {
        dist.set(neighbor, candidateCost);
        prevNode.set(neighbor, current.nodeId);
        prevEdge.set(neighbor, edge.id);
        queue.push({ nodeId: neighbor, cost: candidateCost });
      }
    }
  }

  const finalCost = dist.get(targetNode) ?? Number.POSITIVE_INFINITY;
  if (!Number.isFinite(finalCost)) {
    return null;
  }

  const pathNodes: string[] = [];
  const pathEdges: string[] = [];
  let cursor: string | undefined = targetNode;

  while (cursor !== undefined) {
    pathNodes.unshift(cursor);
    if (cursor === startNode) {
      break;
    }
    const edgeId = prevEdge.get(cursor);
    const parent = prevNode.get(cursor);
    if (!edgeId || !parent) {
      return null;
    }
    pathEdges.unshift(edgeId);
    cursor = parent;
  }

  return {
    totalTimeSec: finalCost,
    pathNodes,
    pathEdges,
  };
}

/**
 * Finds a second-best alternative path for a single unit by excluding each edge
 * on the primary shortest path one at a time and picking the fastest valid detour.
 */
export function findBackupAlternativePath(
  graph: CityGraph,
  startNode: string,
  targetNode: string,
  primaryPathEdges: readonly string[],
): ShortestPathResult | null {
  let bestBackup: ShortestPathResult | null = null;

  for (const edgeToSkip of primaryPathEdges) {
    const candidate = findShortestTravelTimePath(
      graph,
      startNode,
      targetNode,
      new Set([edgeToSkip]),
    );
    if (!candidate) {
      continue;
    }
    if (!bestBackup || candidate.totalTimeSec < bestBackup.totalTimeSec) {
      bestBackup = candidate;
    }
  }

  return bestBackup;
}

export class DispatchEngine {
  constructor(
    private readonly graph: CityGraph,
    private readonly nowProvider: () => Date = () => new Date(),
  ) {}

  public isUnitTypeSuitable(unitType: UnitType, incidentType: IncidentType): boolean {
    return SUITABLE_UNIT_TYPES[incidentType].includes(unitType);
  }

  public evaluate(
    incident: Incident,
    units: ResponseUnit[],
    simulatedTimeSec: number,
  ): DispatchEvaluation {
    const excludedUnits: ExcludedUnitEntry[] = [];
    const candidateRankings: Array<{
      unit: ResponseUnit;
      path: ShortestPathResult;
    }> = [];

    for (const unit of units) {
      if (unit.status === 'out_of_service') {
        excludedUnits.push({
          unitId: unit.id,
          callsign: unit.callsign,
          type: unit.type,
          status: unit.status,
          locationNode: unit.locationNode,
          reason: 'Excluded: unit is out of service',
        });
        continue;
      }

      if (unit.status === 'busy') {
        excludedUnits.push({
          unitId: unit.id,
          callsign: unit.callsign,
          type: unit.type,
          status: unit.status,
          locationNode: unit.locationNode,
          reason: unit.assignedIncidentId
            ? `Excluded: unit is busy (${unit.assignedIncidentId})`
            : 'Excluded: unit is busy',
        });
        continue;
      }

      if (!this.isUnitTypeSuitable(unit.type, incident.type)) {
        excludedUnits.push({
          unitId: unit.id,
          callsign: unit.callsign,
          type: unit.type,
          status: unit.status,
          locationNode: unit.locationNode,
          reason: `Excluded: ${unit.type} is unsuitable for ${incident.type} incident`,
        });
        continue;
      }

      const path = findShortestTravelTimePath(
        this.graph,
        unit.locationNode,
        incident.locationNode,
      );

      if (!path) {
        excludedUnits.push({
          unitId: unit.id,
          callsign: unit.callsign,
          type: unit.type,
          status: unit.status,
          locationNode: unit.locationNode,
          reason: 'Excluded: no passable graph route (all paths blocked)',
        });
        continue;
      }

      candidateRankings.push({ unit, path });
    }

    candidateRankings.sort((a, b) => {
      if (a.path.totalTimeSec !== b.path.totalTimeSec) {
        return a.path.totalTimeSec - b.path.totalTimeSec;
      }
      if (a.path.pathEdges.length !== b.path.pathEdges.length) {
        return a.path.pathEdges.length - b.path.pathEdges.length;
      }
      return a.unit.id.localeCompare(b.unit.id);
    });

    const fastestTime =
      candidateRankings.length > 0 ? candidateRankings[0].path.totalTimeSec : 0;

    const rankings: UnitRankEntry[] = candidateRankings.map(({ unit, path }, idx) => {
      const rank = idx + 1;
      const hops = path.pathEdges.length;
      const delta = Math.round((path.totalTimeSec - fastestTime) * 100) / 100;
      const reason =
        rank === 1
          ? `Rank #1: Shortest simulated graph travel time (${path.totalTimeSec}s across ${hops} road segments)`
          : `Rank #${rank}: +${delta}s slower than Rank #1 (${path.totalTimeSec}s across ${hops} road segments)`;

      return {
        rank,
        unitId: unit.id,
        callsign: unit.callsign,
        type: unit.type,
        locationNode: unit.locationNode,
        estimatedTravelTimeSec: path.totalTimeSec,
        pathNodes: path.pathNodes,
        pathEdges: path.pathEdges,
        hopCount: hops,
        reason,
      };
    });

    const top = rankings[0] ?? null;
    const second = rankings[1] ?? null;

    const recommendedRoute: RoutePreview | null = top
      ? {
          unitId: top.unitId,
          estimatedTravelTimeSec: top.estimatedTravelTimeSec,
          pathNodes: top.pathNodes,
          pathEdges: top.pathEdges,
          label: `Recommended: ${top.unitId} (${top.estimatedTravelTimeSec}s simulated)`,
        }
      : null;

    let alternativeRoute: RoutePreview | null = null;
    if (second) {
      alternativeRoute = {
        unitId: second.unitId,
        estimatedTravelTimeSec: second.estimatedTravelTimeSec,
        pathNodes: second.pathNodes,
        pathEdges: second.pathEdges,
        label: `Alternative: ${second.unitId} (${second.estimatedTravelTimeSec}s simulated)`,
      };
    } else if (top) {
      const backup = findBackupAlternativePath(
        this.graph,
        top.locationNode,
        incident.locationNode,
        top.pathEdges,
      );
      if (backup) {
        alternativeRoute = {
          unitId: top.unitId,
          estimatedTravelTimeSec: backup.totalTimeSec,
          pathNodes: backup.pathNodes,
          pathEdges: backup.pathEdges,
          label: `Alternative detour: ${top.unitId} (${backup.totalTimeSec}s simulated)`,
        };
      }
    }

    const blockedEdges = this.graph.getEdges().filter((e) => e.blocked);
    const blockedEdgeIdsInvolved = blockedEdges.map((e) => e.id);

    let routeStatus: string;
    if (!top) {
      routeStatus = 'No eligible reachable unit available';
    } else if (blockedEdges.length > 0) {
      const blockedNames = blockedEdges
        .map((e) => `${e.roadName} (${e.from}-${e.to})`)
        .join(', ');
      routeStatus = `Rerouted around blocked road [${blockedNames}] — ${top.unitId} ranked #1 (${top.estimatedTravelTimeSec}s simulated)`;
    } else {
      routeStatus = `Route active — ${top.unitId} ranked #1 (${top.estimatedTravelTimeSec}s simulated)`;
    }

    return {
      incidentId: incident.id,
      evaluatedAt: this.nowProvider().toISOString(),
      simulatedTimeSec,
      recommendedUnitId: top?.unitId ?? null,
      rankings,
      excludedUnits,
      recommendedRoute,
      alternativeRoute,
      routeStatus,
      blockedEdgeIdsInvolved,
    };
  }
}
