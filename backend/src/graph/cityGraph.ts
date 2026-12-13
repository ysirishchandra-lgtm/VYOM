import { CityEdge, CityNode, ZoneType } from '../types/domain.js';

const GRID_ROWS = 6;
const GRID_COLS = 9;

export const SCENARIO_TARGET_INCIDENT_NODE = 'N24';
export const SCENARIO_BLOCKED_EDGE_ID = 'E_N15_N24';

interface DistrictSpec {
  name: string;
  zoneType: ZoneType;
}

function getDistrictForCell(row: number, col: number): DistrictSpec {
  if (row <= 2 && col >= 4) {
    return { name: 'North Industrial', zoneType: 'industrial' };
  }
  if (row >= 3 && col >= 6) {
    return { name: 'Harbor Logistics', zoneType: 'harbor' };
  }
  if (row <= 2 && col <= 3) {
    return { name: 'Westgate Heights', zoneType: 'residential' };
  }
  if (row >= 2 && row <= 4 && col >= 3 && col <= 5) {
    return { name: 'Central Civic', zoneType: 'civic' };
  }
  return { name: 'Southgate District', zoneType: 'residential' };
}

const SPECIAL_NODE_LABELS: Record<string, { label: string; zoneType?: ZoneType }> = {
  N05: { label: 'Station North (U1 Base)', zoneType: 'station' },
  N06: { label: 'North Foundry Junction' },
  N15: { label: 'Foundry Corridor North' },
  N20: { label: 'Westgate Clinic (U5 Base)', zoneType: 'station' },
  N24: { label: 'Warehouse 4B · Industrial Sector', zoneType: 'industrial' },
  N27: { label: 'Harbor Fire Station (U2 Base)', zoneType: 'station' },
  N31: { label: 'Central Med Hub (U3 Base)', zoneType: 'station' },
  N48: { label: 'Southgate Station (U4 Base)', zoneType: 'station' },
};

const STREET_NAMES_EW = [
  'Northgate Pkwy',
  'Foundry Ave',
  'Warehouse Blvd',
  'Civic Center Way',
  'Midtown St',
  'Harbor Belt Rd',
];

const STREET_NAMES_NS = [
  '1st West St',
  '2nd Oak St',
  '3rd Cedar Ave',
  '4th Civic Blvd',
  '5th Ironworks Rd',
  '6th Logistics Way',
  '7th Canal St',
  '8th Dockside Ave',
  '9th Pier Rd',
];

function nodeId(row: number, col: number): string {
  const num = row * GRID_COLS + col + 1;
  return `N${String(num).padStart(2, '0')}`;
}

/**
 * Deterministic offset table so the 54-node grid reads like an organic city
 * road map without overlapping labels.
 */
function deterministicOffset(row: number, col: number): { dx: number; dy: number } {
  const seed = (row * 17 + col * 31) % 7;
  const dx = ((seed - 3) * 4);
  const dy = (((row * 13 + col * 19) % 5) - 2) * 4;
  return { dx, dy };
}

/**
 * Compute deterministic base travel time in simulated seconds between two nodes.
 * Tuned so scenario unit U1 (from N05) initially reaches N24 faster than U2 (from N27),
 * while blocking E_N15_N24 reroutes U1 to a longer path and promotes U2 to Rank #1.
 */
function baseTravelTimeForEdge(a: string, b: string, isDiagonal = false): number {
  const pair = [a, b].sort().join('_');
  const overrides: Record<string, number> = {
    N05_N06: 40,
    N06_N15: 45,
    N15_N24: 50,
    N26_N27: 55,
    N25_N26: 60,
    N24_N25: 60,
    N05_N14: 75,
    N14_N23: 75,
    N23_N24: 70,
    N14_N15: 70,
    N06_N07: 55,
    N07_N16: 65,
    N15_N16: 60,
    N16_N25: 65,
    N24_N33: 65,
    N32_N33: 60,
    N23_N32: 65,
  };
  if (overrides[pair] !== undefined) {
    return overrides[pair];
  }
  return isDiagonal ? 82 : 62;
}

export class CityGraph {
  private nodes: Map<string, CityNode> = new Map();
  private edges: Map<string, CityEdge> = new Map();
  private adjacency: Map<string, string[]> = new Map();

  constructor() {
    this.initializeSyntheticCity();
  }

  public reset(): void {
    this.nodes.clear();
    this.edges.clear();
    this.adjacency.clear();
    this.initializeSyntheticCity();
  }

  private initializeSyntheticCity(): void {
    const startX = 80;
    const startY = 70;
    const stepX = 105;
    const stepY = 100;

    for (let r = 0; r < GRID_ROWS; r++) {
      for (let c = 0; c < GRID_COLS; c++) {
        const id = nodeId(r, c);
        const districtSpec = getDistrictForCell(r, c);
        const special = SPECIAL_NODE_LABELS[id];
        const { dx, dy } = deterministicOffset(r, c);

        const node: CityNode = {
          id,
          label: special?.label ?? `${districtSpec.name} ${id}`,
          district: districtSpec.name,
          x: startX + c * stepX + dx,
          y: startY + r * stepY + dy,
          zoneType: special?.zoneType ?? districtSpec.zoneType,
        };
        this.nodes.set(id, node);
        this.adjacency.set(id, []);
      }
    }

    // East-West streets
    for (let r = 0; r < GRID_ROWS; r++) {
      for (let c = 0; c < GRID_COLS - 1; c++) {
        const from = nodeId(r, c);
        const to = nodeId(r, c + 1);
        this.addEdge({
          id: `E_${from}_${to}`,
          from,
          to,
          roadName: STREET_NAMES_EW[r],
          baseTravelTimeSec: baseTravelTimeForEdge(from, to),
          trafficMultiplier: 1.0,
          blocked: false,
        });
      }
    }

    // North-South avenues
    for (let r = 0; r < GRID_ROWS - 1; r++) {
      for (let c = 0; c < GRID_COLS; c++) {
        const from = nodeId(r, c);
        const to = nodeId(r + 1, c);
        this.addEdge({
          id: `E_${from}_${to}`,
          from,
          to,
          roadName: STREET_NAMES_NS[c],
          baseTravelTimeSec: baseTravelTimeForEdge(from, to),
          trafficMultiplier: 1.0,
          blocked: false,
        });
      }
    }

    // Selected synthetic arterial connectors (non-grid diagonals for realistic routing)
    const connectors: Array<[string, string, string]> = [
      ['N11', 'N21', 'Westgate Bypass'],
      ['N29', 'N39', 'Civic Diagonal'],
      ['N34', 'N44', 'Harbor Expressway'],
      ['N16', 'N26', 'Logistics Link'],
    ];
    for (const [from, to, roadName] of connectors) {
      this.addEdge({
        id: `E_${from}_${to}`,
        from,
        to,
        roadName,
        baseTravelTimeSec: baseTravelTimeForEdge(from, to, true),
        trafficMultiplier: 1.0,
        blocked: false,
      });
    }
  }

  private addEdge(edge: CityEdge): void {
    this.edges.set(edge.id, edge);
    this.adjacency.get(edge.from)?.push(edge.id);
    this.adjacency.get(edge.to)?.push(edge.id);
  }

  public getNodes(): CityNode[] {
    return Array.from(this.nodes.values());
  }

  public getNode(id: string): CityNode | undefined {
    return this.nodes.get(id);
  }

  public hasNode(id: string): boolean {
    return this.nodes.has(id);
  }

  public getEdges(): CityEdge[] {
    return Array.from(this.edges.values());
  }

  public getEdge(id: string): CityEdge | undefined {
    return this.edges.get(id);
  }

  public getIncidentEdges(nodeIdValue: string): CityEdge[] {
    const edgeIds = this.adjacency.get(nodeIdValue) ?? [];
    return edgeIds
      .map((id) => this.edges.get(id))
      .filter((edge): edge is CityEdge => Boolean(edge));
  }

  public getEffectiveTravelTime(edge: CityEdge): number {
    if (edge.blocked) {
      return Number.POSITIVE_INFINITY;
    }
    return Math.round(edge.baseTravelTimeSec * edge.trafficMultiplier * 100) / 100;
  }

  public setEdgeBlocked(edgeId: string, blocked: boolean): CityEdge {
    const edge = this.edges.get(edgeId);
    if (!edge) {
      throw new Error(`Unknown road edge: ${edgeId}`);
    }
    edge.blocked = blocked;
    return { ...edge };
  }

  public setTrafficMultiplier(edgeId: string, multiplier: number): CityEdge {
    if (!Number.isFinite(multiplier) || multiplier < 0.25 || multiplier > 10) {
      throw new Error(`Traffic multiplier must be between 0.25 and 10.0 (received ${multiplier})`);
    }
    const edge = this.edges.get(edgeId);
    if (!edge) {
      throw new Error(`Unknown road edge: ${edgeId}`);
    }
    edge.trafficMultiplier = Math.round(multiplier * 100) / 100;
    return { ...edge };
  }
}
