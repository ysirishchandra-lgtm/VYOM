export type ZoneType = 'industrial' | 'civic' | 'residential' | 'harbor' | 'station';

export interface CityNode {
  id: string;
  label: string;
  district: string;
  x: number;
  y: number;
  zoneType: ZoneType;
}

export interface CityEdge {
  id: string;
  from: string;
  to: string;
  roadName: string;
  baseTravelTimeSec: number;
  trafficMultiplier: number;
  blocked: boolean;
}

export type UnitType = 'fire_engine' | 'ambulance';
export type UnitStatus = 'available' | 'busy' | 'out_of_service';

export interface ResponseUnit {
  id: string;
  callsign: string;
  type: UnitType;
  status: UnitStatus;
  locationNode: string;
  assignedIncidentId: string | null;
}

export type IncidentType = 'smoke' | 'alarm' | 'medical' | 'hazard';
export type IncidentSeverity = 'low' | 'medium' | 'high';
export type IncidentStatus =
  | 'new'
  | 'corroborated'
  | 'awaiting_approval'
  | 'dispatched'
  | 'rejected'
  | 'under_review';

export type SignalSourceType = 'caller_report' | 'sensor_reading';

export interface IncidentSource {
  signalId: string;
  source: SignalSourceType;
  receivedAt: string;
  simulatedTimeSec: number;
  summary: string;
  readingValue?: number;
  falseAlarmFlag?: boolean;
  callerCertainty?: 'high' | 'medium' | 'low';
}

export type ApprovalStatus =
  | 'pending'
  | 'approved'
  | 'overridden'
  | 'rejected'
  | 'under_review';

export interface Incident {
  id: string;
  locationNode: string;
  locationLabel: string;
  type: IncidentType;
  severity: IncidentSeverity;
  confidence: number;
  confidenceLabel: 'simulated';
  sources: IncidentSource[];
  status: IncidentStatus;
  falseAlarmFlagged: boolean;
  reviewReason: string | null;
  recommendedUnitId: string | null;
  dispatchedUnitId: string | null;
  routeStatus: string;
  approvalStatus: ApprovalStatus;
  createdAt: string;
  updatedAt: string;
  simulatedCreatedAtSec: number;
  simulatedUpdatedAtSec: number;
}

export interface SimulatedSignalInput {
  source: SignalSourceType;
  locationNode: string;
  type: IncidentType;
  summary?: string;
  readingValue?: number;
  falseAlarmFlag?: boolean;
  callerCertainty?: 'high' | 'medium' | 'low';
  simulatedTimeSec?: number;
}

export interface UnitRankEntry {
  rank: number;
  unitId: string;
  callsign: string;
  type: UnitType;
  locationNode: string;
  estimatedTravelTimeSec: number;
  pathNodes: string[];
  pathEdges: string[];
  hopCount: number;
  reason: string;
}

export interface ExcludedUnitEntry {
  unitId: string;
  callsign: string;
  type: UnitType;
  status: UnitStatus;
  locationNode: string;
  reason: string;
}

export interface RoutePreview {
  unitId: string;
  estimatedTravelTimeSec: number;
  pathNodes: string[];
  pathEdges: string[];
  label: string;
}

export interface DispatchEvaluation {
  incidentId: string;
  evaluatedAt: string;
  simulatedTimeSec: number;
  recommendedUnitId: string | null;
  rankings: UnitRankEntry[];
  excludedUnits: ExcludedUnitEntry[];
  recommendedRoute: RoutePreview | null;
  alternativeRoute: RoutePreview | null;
  routeStatus: string;
  blockedEdgeIdsInvolved: string[];
}

export type ScenarioStatusKind =
  | 'idle'
  | 'running'
  | 'paused'
  | 'awaiting_approval'
  | 'completed';

export interface ScenarioStepState {
  timeSec: number;
  key: string;
  label: string;
  completed: boolean;
  completedAtSec: number | null;
}

export interface ScenarioState {
  name: string;
  status: ScenarioStatusKind;
  simulatedTimeSec: number;
  activeIncidentId: string | null;
  awaitingHumanApproval: boolean;
  steps: ScenarioStepState[];
}

export type AuditAction =
  | 'SIGNAL_INGESTED'
  | 'SIGNAL_DEDUPLICATED'
  | 'SCORING_EVALUATED'
  | 'INCIDENT_CREATED'
  | 'DISPATCH_RECOMMENDED'
  | 'ROUTE_RECALCULATED'
  | 'DISPATCH_APPROVED'
  | 'DISPATCH_OVERRIDDEN'
  | 'INCIDENT_REJECTED'
  | 'SENT_TO_REVIEW_QUEUE'
  | 'REVIEW_PROMOTED'
  | 'ROAD_BLOCKED'
  | 'ROAD_RESTORED'
  | 'TRAFFIC_UPDATED'
  | 'UNIT_STATUS_UPDATED'
  | 'SCENARIO_STARTED'
  | 'SCENARIO_PAUSED'
  | 'SCENARIO_RESET'
  | 'SCENARIO_AWAITING_APPROVAL'
  | 'SCENARIO_COMPLETED';

export interface AuditEntry {
  id: string;
  timestamp: string;
  simulatedTimeSec: number;
  action: AuditAction;
  userAction: string;
  incidentId: string | null;
  unitId: string | null;
  edgeId: string | null;
  summary: string;
  details: Record<string, unknown>;
}

export interface PlatformStateSnapshot {
  prototypeNotice: 'Conceptual prototype';
  scenarioNotice: 'Synthetic';
  dispatcherSession: string;
  simulatedTimeSec: number;
  nodes: CityNode[];
  edges: CityEdge[];
  units: ResponseUnit[];
  incidents: Incident[];
  evaluations: Record<string, DispatchEvaluation>;
  scenario: ScenarioState;
  auditLog: AuditEntry[];
}
