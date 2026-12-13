import { AuditExportPayload, AuditLog } from '../audit/auditLog.js';
import { DispatchEngine } from '../dispatch/engine.js';
import { CityGraph } from '../graph/cityGraph.js';
import { CONFIDENCE_DISPATCH_THRESHOLD } from '../incidents/rules.js';
import { IngestSignalResult, SignalIngestionService } from '../signals/ingestion.js';
import {
  AuditEntry,
  DispatchEvaluation,
  Incident,
  PlatformStateSnapshot,
  ResponseUnit,
  ScenarioState,
  SimulatedSignalInput,
  UnitStatus,
} from '../types/domain.js';
import { UnitStore } from '../units/unitStore.js';

export type StateChangeListener = (snapshot: PlatformStateSnapshot) => void;

export interface IngestOptions {
  evaluateImmediately?: boolean;
  userAction?: string;
}

export interface EvaluateOptions {
  bypassReviewGate?: boolean;
  isRecalculation?: boolean;
  userAction?: string;
}

export class StateManager {
  public readonly graph: CityGraph;
  public readonly unitStore: UnitStore;
  public readonly auditLog: AuditLog;
  public readonly dispatchEngine: DispatchEngine;
  public readonly ingestionService: SignalIngestionService;

  private readonly incidents: Map<string, Incident> = new Map();
  private readonly evaluations: Map<string, DispatchEvaluation> = new Map();
  private readonly listeners: Set<StateChangeListener> = new Set();

  private simulatedTimeSec = 0;
  private dispatcherSession = 'Demo Dispatcher (Synthetic)';
  private scenarioStateProvider: (() => ScenarioState) | null = null;

  constructor(private readonly nowProvider: () => Date = () => new Date()) {
    this.graph = new CityGraph();
    this.unitStore = new UnitStore();
    this.auditLog = new AuditLog(nowProvider);
    this.dispatchEngine = new DispatchEngine(this.graph, nowProvider);
    this.ingestionService = new SignalIngestionService(
      this.graph,
      this.incidents,
      this.auditLog,
      120,
      nowProvider,
    );
  }

  public setScenarioStateProvider(provider: () => ScenarioState): void {
    this.scenarioStateProvider = provider;
  }

  public subscribe(listener: StateChangeListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public notifyListeners(): void {
    const snap = this.getSnapshot();
    for (const listener of this.listeners) {
      listener(snap);
    }
  }

  public getSimulatedTimeSec(): number {
    return this.simulatedTimeSec;
  }

  public setSimulatedTimeSec(sec: number): void {
    this.simulatedTimeSec = sec;
  }

  public resetAll(): void {
    this.graph.reset();
    this.unitStore.reset();
    this.auditLog.reset();
    this.incidents.clear();
    this.evaluations.clear();
    this.ingestionService.resetCounters();
    this.simulatedTimeSec = 0;
    this.notifyListeners();
  }

  public getIncidents(): Incident[] {
    return Array.from(this.incidents.values()).map((inc) => ({
      ...inc,
      sources: inc.sources.map((s) => ({ ...s })),
    }));
  }

  public getIncident(id: string): Incident | undefined {
    const inc = this.incidents.get(id);
    if (!inc) {
      return undefined;
    }
    return {
      ...inc,
      sources: inc.sources.map((s) => ({ ...s })),
    };
  }

  public getEvaluation(incidentId: string): DispatchEvaluation | undefined {
    return this.evaluations.get(incidentId);
  }

  public ingestSignal(
    input: SimulatedSignalInput,
    options: IngestOptions = {},
  ): IngestSignalResult {
    const evaluateImmediately = options.evaluateImmediately ?? true;
    const result = this.ingestionService.ingest(
      input,
      this.simulatedTimeSec,
      options.userAction,
    );

    if (evaluateImmediately) {
      const liveIncident = this.incidents.get(result.incident.id)!;
      if (
        liveIncident.confidence < CONFIDENCE_DISPATCH_THRESHOLD ||
        liveIncident.falseAlarmFlagged
      ) {
        liveIncident.status = 'under_review';
        liveIncident.approvalStatus = 'under_review';
        liveIncident.routeStatus = 'Held in review queue (requires human verification)';
      } else {
        this.evaluateIncidentForDispatch(liveIncident.id);
      }
    }

    this.notifyListeners();
    return {
      ...result,
      incident: this.getIncident(result.incident.id)!,
    };
  }

  /**
   * Scenario milestone helper (T+9s) to confirm scoring/severity on an ingested incident.
   */
  public confirmIncidentScoring(incidentId: string): Incident {
    const incident = this.incidents.get(incidentId);
    if (!incident) {
      throw new Error(`Unknown incident: ${incidentId}`);
    }
    incident.updatedAt = this.nowProvider().toISOString();
    incident.simulatedUpdatedAtSec = this.simulatedTimeSec;
    this.auditLog.record({
      simulatedTimeSec: this.simulatedTimeSec,
      action: 'SCORING_EVALUATED',
      userAction: 'System (Simulated): Incident Triage',
      incidentId: incident.id,
      summary: `Incident ${incident.id} classified with severity ${incident.severity} (confidence ${incident.confidence.toFixed(2)} simulated)`,
      details: {
        severity: incident.severity,
        confidence: incident.confidence,
        confidenceLabel: 'simulated',
      },
    });
    this.notifyListeners();
    return this.getIncident(incident.id)!;
  }

  public evaluateIncidentForDispatch(
    incidentId: string,
    options: EvaluateOptions = {},
  ): DispatchEvaluation | null {
    const incident = this.incidents.get(incidentId);
    if (!incident) {
      throw new Error(`Unknown incident: ${incidentId}`);
    }
    if (incident.status === 'dispatched' || incident.status === 'rejected') {
      return this.evaluations.get(incidentId) ?? null;
    }

    const blockedByReviewGate =
      !options.bypassReviewGate &&
      (incident.falseAlarmFlagged || incident.confidence < CONFIDENCE_DISPATCH_THRESHOLD);

    if (blockedByReviewGate) {
      incident.status = 'under_review';
      incident.approvalStatus = 'under_review';
      incident.routeStatus = 'Held in review queue';
      incident.updatedAt = this.nowProvider().toISOString();
      incident.simulatedUpdatedAtSec = this.simulatedTimeSec;
      this.notifyListeners();
      return null;
    }

    const evaluation = this.dispatchEngine.evaluate(
      incident,
      this.unitStore.getUnits(),
      this.simulatedTimeSec,
    );
    this.evaluations.set(incidentId, evaluation);

    const prevRecommended = incident.recommendedUnitId;
    incident.recommendedUnitId = evaluation.recommendedUnitId;
    incident.routeStatus = evaluation.routeStatus;
    incident.status = 'awaiting_approval';
    incident.approvalStatus = 'pending';
    incident.updatedAt = this.nowProvider().toISOString();
    incident.simulatedUpdatedAtSec = this.simulatedTimeSec;

    this.auditLog.record({
      simulatedTimeSec: this.simulatedTimeSec,
      action: options.isRecalculation ? 'ROUTE_RECALCULATED' : 'DISPATCH_RECOMMENDED',
      userAction:
        options.userAction ?? 'System (Simulated): Dispatch Engine (Awaiting Human Approval)',
      incidentId: incident.id,
      unitId: evaluation.recommendedUnitId,
      summary: options.isRecalculation
        ? `Recalculated routes for ${incident.id}: ${evaluation.routeStatus} (previous: ${prevRecommended ?? 'none'} -> new: ${evaluation.recommendedUnitId ?? 'none'})`
        : `Recommended ${evaluation.recommendedUnitId ?? 'no unit'} for ${incident.id} (${evaluation.routeStatus}) — awaiting explicit human approval`,
      details: {
        recommendedUnitId: evaluation.recommendedUnitId,
        previousRecommendedUnitId: prevRecommended,
        rankings: evaluation.rankings.map((r) => ({
          rank: r.rank,
          unitId: r.unitId,
          estimatedTravelTimeSec: r.estimatedTravelTimeSec,
          reason: r.reason,
        })),
        blockedEdgeIds: evaluation.blockedEdgeIdsInvolved,
      },
    });

    this.notifyListeners();
    return evaluation;
  }

  public setEdgeBlocked(
    edgeId: string,
    blocked: boolean,
    userAction = 'Human Dispatcher: Road Network Control',
  ) {
    const edge = this.graph.setEdgeBlocked(edgeId, blocked);
    this.auditLog.record({
      simulatedTimeSec: this.simulatedTimeSec,
      action: blocked ? 'ROAD_BLOCKED' : 'ROAD_RESTORED',
      userAction,
      edgeId: edge.id,
      summary: blocked
        ? `Road blocked: ${edge.roadName} (${edge.from} <-> ${edge.to})`
        : `Road restored: ${edge.roadName} (${edge.from} <-> ${edge.to})`,
      details: {
        edgeId: edge.id,
        roadName: edge.roadName,
        from: edge.from,
        to: edge.to,
        blocked,
      },
    });

    this.recalculateOpenIncidents(userAction);
    this.notifyListeners();
    return edge;
  }

  public setTrafficMultiplier(
    edgeId: string,
    multiplier: number,
    userAction = 'Human Dispatcher: Traffic Multiplier Control',
  ) {
    const edge = this.graph.setTrafficMultiplier(edgeId, multiplier);
    this.auditLog.record({
      simulatedTimeSec: this.simulatedTimeSec,
      action: 'TRAFFIC_UPDATED',
      userAction,
      edgeId: edge.id,
      summary: `Traffic multiplier on ${edge.roadName} (${edge.from} <-> ${edge.to}) set to ${edge.trafficMultiplier}x (simulated)`,
      details: {
        edgeId: edge.id,
        trafficMultiplier: edge.trafficMultiplier,
        effectiveTravelTimeSec: this.graph.getEffectiveTravelTime(edge),
      },
    });

    this.recalculateOpenIncidents(userAction);
    this.notifyListeners();
    return edge;
  }

  public setUnitStatus(
    unitId: string,
    status: UnitStatus,
    userAction = 'Human Dispatcher: Unit Status Control',
  ): ResponseUnit {
    const unit = this.unitStore.setUnitStatus(unitId, status, null);
    this.auditLog.record({
      simulatedTimeSec: this.simulatedTimeSec,
      action: 'UNIT_STATUS_UPDATED',
      userAction,
      unitId: unit.id,
      summary: `Unit ${unit.id} (${unit.callsign}) status updated to ${unit.status}`,
      details: { unitId: unit.id, status: unit.status },
    });

    this.recalculateOpenIncidents(userAction);
    this.notifyListeners();
    return unit;
  }

  private recalculateOpenIncidents(triggerActor: string): void {
    for (const incident of this.incidents.values()) {
      if (
        incident.status === 'awaiting_approval' ||
        incident.status === 'corroborated'
      ) {
        this.evaluateIncidentForDispatch(incident.id, {
          bypassReviewGate: true,
          isRecalculation: true,
          userAction: `${triggerActor} -> Auto-Reroute`,
        });
      }
    }
  }

  /**
   * HARD CONSTRAINT GATE:
   * Only explicit human approval actions (`approveDispatch` or `overrideDispatch`)
   * may transition an incident to `dispatched` and assign a unit.
   */
  public approveDispatch(
    incidentId: string,
    userAction = 'Human Dispatcher: Approve Dispatch',
  ): Incident {
    const incident = this.incidents.get(incidentId);
    if (!incident) {
      throw new Error(`Unknown incident: ${incidentId}`);
    }
    if (incident.status === 'under_review') {
      throw new Error(
        `Incident ${incidentId} is in the review queue; promote it for dispatch evaluation before approving`,
      );
    }
    if (incident.status !== 'awaiting_approval') {
      throw new Error(
        `Incident ${incidentId} cannot be approved from status "${incident.status}"`,
      );
    }
    if (!incident.recommendedUnitId) {
      throw new Error(`Incident ${incidentId} has no recommended unit available to dispatch`);
    }

    const evaluation = this.evaluations.get(incidentId);
    const chosenRank = evaluation?.rankings.find(
      (r) => r.unitId === incident.recommendedUnitId,
    );

    const dispatchedUnit = this.unitStore.dispatchUnit(
      incident.recommendedUnitId,
      incident.id,
    );

    incident.status = 'dispatched';
    incident.dispatchedUnitId = dispatchedUnit.id;
    incident.approvalStatus = 'approved';
    incident.routeStatus = chosenRank
      ? `Dispatched ${dispatchedUnit.id} (${chosenRank.estimatedTravelTimeSec}s simulated ETA)`
      : `Dispatched ${dispatchedUnit.id}`;
    incident.updatedAt = this.nowProvider().toISOString();
    incident.simulatedUpdatedAtSec = this.simulatedTimeSec;

    this.auditLog.record({
      simulatedTimeSec: this.simulatedTimeSec,
      action: 'DISPATCH_APPROVED',
      userAction,
      incidentId: incident.id,
      unitId: dispatchedUnit.id,
      summary: `Human dispatcher APPROVED dispatch of ${dispatchedUnit.id} (${dispatchedUnit.callsign}) to ${incident.id}`,
      details: {
        unitId: dispatchedUnit.id,
        estimatedTravelTimeSec: chosenRank?.estimatedTravelTimeSec ?? null,
        pathNodes: chosenRank?.pathNodes ?? [],
      },
    });

    this.notifyListeners();
    return this.getIncident(incident.id)!;
  }

  public overrideDispatch(
    incidentId: string,
    targetUnitId: string,
    reason = 'Dispatcher operational judgment override',
    userAction = 'Human Dispatcher: Override Dispatch',
  ): Incident {
    const incident = this.incidents.get(incidentId);
    if (!incident) {
      throw new Error(`Unknown incident: ${incidentId}`);
    }
    if (incident.status === 'under_review') {
      throw new Error(
        `Incident ${incidentId} is in the review queue; promote it before dispatching`,
      );
    }
    if (incident.status !== 'awaiting_approval') {
      throw new Error(
        `Incident ${incidentId} cannot be overridden from status "${incident.status}"`,
      );
    }

    const unit = this.unitStore.getUnit(targetUnitId);
    if (!unit) {
      throw new Error(`Unknown response unit: ${targetUnitId}`);
    }
    if (unit.status !== 'available') {
      throw new Error(`Cannot override to unit ${targetUnitId} (status: ${unit.status})`);
    }
    if (!this.dispatchEngine.isUnitTypeSuitable(unit.type, incident.type)) {
      throw new Error(
        `Cannot override to unit ${targetUnitId} (${unit.type} unsuitable for ${incident.type})`,
      );
    }

    const evaluation = this.evaluations.get(incidentId);
    const chosenRank = evaluation?.rankings.find((r) => r.unitId === targetUnitId);
    if (!chosenRank) {
      throw new Error(
        `Cannot override to unit ${targetUnitId}: no passable route to ${incident.locationNode}`,
      );
    }

    const previousRecommended = incident.recommendedUnitId;
    const dispatchedUnit = this.unitStore.dispatchUnit(targetUnitId, incident.id);

    incident.status = 'dispatched';
    incident.dispatchedUnitId = dispatchedUnit.id;
    incident.approvalStatus = 'overridden';
    incident.routeStatus = `Override dispatched ${dispatchedUnit.id} (${chosenRank.estimatedTravelTimeSec}s simulated ETA)`;
    incident.updatedAt = this.nowProvider().toISOString();
    incident.simulatedUpdatedAtSec = this.simulatedTimeSec;

    this.auditLog.record({
      simulatedTimeSec: this.simulatedTimeSec,
      action: 'DISPATCH_OVERRIDDEN',
      userAction,
      incidentId: incident.id,
      unitId: dispatchedUnit.id,
      summary: `Human dispatcher OVERRODE recommendation (${previousRecommended ?? 'none'}) and dispatched ${dispatchedUnit.id} to ${incident.id}`,
      details: {
        previousRecommendedUnitId: previousRecommended,
        chosenUnitId: dispatchedUnit.id,
        overrideReason: reason,
        estimatedTravelTimeSec: chosenRank.estimatedTravelTimeSec,
      },
    });

    this.notifyListeners();
    return this.getIncident(incident.id)!;
  }

  public rejectIncident(
    incidentId: string,
    reason = 'Rejected by human dispatcher',
    userAction = 'Human Dispatcher: Reject Incident',
  ): Incident {
    const incident = this.incidents.get(incidentId);
    if (!incident) {
      throw new Error(`Unknown incident: ${incidentId}`);
    }
    if (incident.status === 'dispatched') {
      throw new Error(`Cannot reject incident ${incidentId}: already dispatched`);
    }

    incident.status = 'rejected';
    incident.approvalStatus = 'rejected';
    incident.routeStatus = `Rejected: ${reason}`;
    incident.updatedAt = this.nowProvider().toISOString();
    incident.simulatedUpdatedAtSec = this.simulatedTimeSec;

    this.auditLog.record({
      simulatedTimeSec: this.simulatedTimeSec,
      action: 'INCIDENT_REJECTED',
      userAction,
      incidentId: incident.id,
      summary: `Human dispatcher REJECTED ${incident.id}: ${reason}`,
      details: { reason },
    });

    this.notifyListeners();
    return this.getIncident(incident.id)!;
  }

  public sendToReviewQueue(
    incidentId: string,
    reason = 'Sent to review queue by human dispatcher',
    userAction = 'Human Dispatcher: Send to Review Queue',
  ): Incident {
    const incident = this.incidents.get(incidentId);
    if (!incident) {
      throw new Error(`Unknown incident: ${incidentId}`);
    }
    if (incident.status === 'dispatched') {
      throw new Error(`Cannot move dispatched incident ${incidentId} to review queue`);
    }

    incident.status = 'under_review';
    incident.approvalStatus = 'under_review';
    incident.reviewReason = reason;
    incident.routeStatus = 'Held in review queue';
    incident.updatedAt = this.nowProvider().toISOString();
    incident.simulatedUpdatedAtSec = this.simulatedTimeSec;

    this.auditLog.record({
      simulatedTimeSec: this.simulatedTimeSec,
      action: 'SENT_TO_REVIEW_QUEUE',
      userAction,
      incidentId: incident.id,
      summary: `Sent ${incident.id} to review queue: ${reason}`,
      details: { reason },
    });

    this.notifyListeners();
    return this.getIncident(incident.id)!;
  }

  public promoteFromReviewQueue(
    incidentId: string,
    userAction = 'Human Dispatcher: Promote from Review Queue',
  ): Incident {
    const incident = this.incidents.get(incidentId);
    if (!incident) {
      throw new Error(`Unknown incident: ${incidentId}`);
    }
    if (incident.status !== 'under_review') {
      throw new Error(`Incident ${incidentId} is not in the review queue`);
    }

    this.auditLog.record({
      simulatedTimeSec: this.simulatedTimeSec,
      action: 'REVIEW_PROMOTED',
      userAction,
      incidentId: incident.id,
      summary: `Human dispatcher promoted ${incident.id} from review queue for dispatch evaluation`,
      details: {
        confidence: incident.confidence,
        falseAlarmFlagged: incident.falseAlarmFlagged,
      },
    });

    this.evaluateIncidentForDispatch(incidentId, {
      bypassReviewGate: true,
      userAction,
    });

    return this.getIncident(incidentId)!;
  }

  public getAuditLog(): AuditEntry[] {
    return this.auditLog.getEntries();
  }

  public exportAuditJson(): AuditExportPayload {
    return this.auditLog.exportJson();
  }

  public getSnapshot(): PlatformStateSnapshot {
    const evaluationRecord: Record<string, DispatchEvaluation> = {};
    for (const [key, value] of this.evaluations.entries()) {
      evaluationRecord[key] = value;
    }

    const defaultScenario: ScenarioState = {
      name: 'Warehouse smoke incident',
      status: 'idle',
      simulatedTimeSec: this.simulatedTimeSec,
      activeIncidentId: null,
      awaitingHumanApproval: false,
      steps: [],
    };

    return {
      prototypeNotice: 'Conceptual prototype',
      scenarioNotice: 'Synthetic',
      dispatcherSession: this.dispatcherSession,
      simulatedTimeSec: this.simulatedTimeSec,
      nodes: this.graph.getNodes(),
      edges: this.graph.getEdges(),
      units: this.unitStore.getUnits(),
      incidents: this.getIncidents(),
      evaluations: evaluationRecord,
      scenario: this.scenarioStateProvider ? this.scenarioStateProvider() : defaultScenario,
      auditLog: this.auditLog.getEntries(),
    };
  }
}
