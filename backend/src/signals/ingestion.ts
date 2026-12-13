import { AuditLog } from '../audit/auditLog.js';
import { CityGraph } from '../graph/cityGraph.js';
import { evaluateDeterministicRules } from '../incidents/rules.js';
import {
  Incident,
  IncidentSource,
  SignalSourceType,
  SimulatedSignalInput,
} from '../types/domain.js';

export const DEFAULT_DEDUP_WINDOW_SEC = 120;
const ALLOWED_SOURCES: readonly SignalSourceType[] = ['caller_report', 'sensor_reading'];

export interface IngestSignalResult {
  incident: Incident;
  deduplicated: boolean;
  signal: IncidentSource;
}

export class SignalIngestionService {
  private signalSeq = 0;
  private incidentSeq = 0;

  constructor(
    private readonly graph: CityGraph,
    private readonly incidents: Map<string, Incident>,
    private readonly auditLog: AuditLog,
    private readonly dedupWindowSec: number = DEFAULT_DEDUP_WINDOW_SEC,
    private readonly nowProvider: () => Date = () => new Date(),
  ) {}

  public resetCounters(): void {
    this.signalSeq = 0;
    this.incidentSeq = 0;
  }

  public ingest(
    input: SimulatedSignalInput,
    currentSimulatedTimeSec: number,
    userAction = 'System (Simulated): Signal Ingestion',
  ): IngestSignalResult {
    if (!ALLOWED_SOURCES.includes(input.source)) {
      throw new Error(
        `Unsupported signal source "${String(input.source)}". Allowed simulated sources: caller_report, sensor_reading`,
      );
    }

    const node = this.graph.getNode(input.locationNode);
    if (!node) {
      throw new Error(`Unknown synthetic location node: ${input.locationNode}`);
    }

    const simTime = input.simulatedTimeSec ?? currentSimulatedTimeSec;
    const nowIso = this.nowProvider().toISOString();

    this.signalSeq += 1;
    const signal: IncidentSource = {
      signalId: `SIG-${String(this.signalSeq).padStart(3, '0')}`,
      source: input.source,
      receivedAt: nowIso,
      simulatedTimeSec: simTime,
      summary:
        input.summary?.trim() ||
        (input.source === 'caller_report'
          ? `Simulated caller reported ${input.type} at ${node.label}`
          : `Simulated sensor detected ${input.type} at ${node.label}`),
      readingValue: input.readingValue,
      falseAlarmFlag: input.falseAlarmFlag,
      callerCertainty: input.callerCertainty,
    };

    this.auditLog.record({
      simulatedTimeSec: simTime,
      action: 'SIGNAL_INGESTED',
      userAction,
      unitId: null,
      edgeId: null,
      summary: `Ingested ${input.source} (${signal.signalId}) for ${input.type} at ${input.locationNode}`,
      details: {
        signalId: signal.signalId,
        source: input.source,
        locationNode: input.locationNode,
        type: input.type,
        readingValue: input.readingValue ?? null,
        falseAlarmFlag: input.falseAlarmFlag ?? false,
        callerCertainty: input.callerCertainty ?? null,
      },
    });

    // Find active incident at the same location within the deduplication time window.
    const existing = this.findDeduplicationTarget(input.locationNode, simTime);
    if (existing) {
      existing.sources.push(signal);
      // If an alarm was followed by a more specific hazard/smoke sensor, adopt the higher-specificity type.
      if (existing.type === 'alarm' && input.type !== 'alarm') {
        existing.type = input.type;
      }

      const scoring = evaluateDeterministicRules(existing.type, existing.sources);
      existing.confidence = scoring.confidence;
      existing.severity = scoring.severity;
      existing.falseAlarmFlagged = scoring.falseAlarmFlagged;
      existing.reviewReason = scoring.reviewReason;
      existing.updatedAt = nowIso;
      existing.simulatedUpdatedAtSec = simTime;

      const hasCallerAndSensor =
        existing.sources.some((s) => s.source === 'caller_report') &&
        existing.sources.some((s) => s.source === 'sensor_reading');

      if (scoring.falseAlarmFlagged) {
        existing.status = 'under_review';
        existing.approvalStatus = 'under_review';
      } else if (hasCallerAndSensor && !scoring.requiresReview) {
        existing.status = 'corroborated';
        if (existing.approvalStatus === 'under_review') {
          existing.approvalStatus = 'pending';
        }
      } else if (scoring.immediateReview) {
        existing.status = 'under_review';
        existing.approvalStatus = 'under_review';
      }

      this.auditLog.record({
        simulatedTimeSec: simTime,
        action: 'SIGNAL_DEDUPLICATED',
        userAction: 'System (Simulated): Signal Deduplication',
        incidentId: existing.id,
        summary: `Deduplicated ${signal.signalId} (${input.source}) into ${existing.id} at ${existing.locationNode}`,
        details: {
          signalId: signal.signalId,
          sourceCount: existing.sources.length,
          status: existing.status,
        },
      });

      this.auditLog.record({
        simulatedTimeSec: simTime,
        action: 'SCORING_EVALUATED',
        userAction: 'System (Simulated): Deterministic Rule Engine',
        incidentId: existing.id,
        summary: `Scored ${existing.id}: ${scoring.ruleSummary}`,
        details: {
          confidence: scoring.confidence,
          confidenceLabel: 'simulated',
          severity: scoring.severity,
          falseAlarmFlagged: scoring.falseAlarmFlagged,
          requiresReview: scoring.requiresReview,
        },
      });

      return {
        incident: this.cloneIncident(existing),
        deduplicated: true,
        signal,
      };
    }

    // Create new incident
    this.incidentSeq += 1;
    const id = `INC-${String(this.incidentSeq).padStart(3, '0')}`;
    const scoring = evaluateDeterministicRules(input.type, [signal]);

    const initialStatus = scoring.immediateReview ? 'under_review' : 'new';
    const initialApproval = scoring.immediateReview ? 'under_review' : 'pending';

    const created: Incident = {
      id,
      locationNode: input.locationNode,
      locationLabel: node.label,
      type: input.type,
      severity: scoring.severity,
      confidence: scoring.confidence,
      confidenceLabel: 'simulated',
      sources: [signal],
      status: initialStatus,
      falseAlarmFlagged: scoring.falseAlarmFlagged,
      reviewReason: scoring.reviewReason,
      recommendedUnitId: null,
      dispatchedUnitId: null,
      routeStatus: initialStatus === 'under_review' ? 'Held in review queue' : 'Pending dispatch evaluation',
      approvalStatus: initialApproval,
      createdAt: nowIso,
      updatedAt: nowIso,
      simulatedCreatedAtSec: simTime,
      simulatedUpdatedAtSec: simTime,
    };

    this.incidents.set(created.id, created);

    this.auditLog.record({
      simulatedTimeSec: simTime,
      action: 'INCIDENT_CREATED',
      userAction: 'System (Simulated): Signal Ingestion',
      incidentId: created.id,
      summary: `Created ${created.id} (${created.type}) at ${created.locationNode} with status ${created.status}`,
      details: {
        locationNode: created.locationNode,
        type: created.type,
        status: created.status,
      },
    });

    this.auditLog.record({
      simulatedTimeSec: simTime,
      action: 'SCORING_EVALUATED',
      userAction: 'System (Simulated): Deterministic Rule Engine',
      incidentId: created.id,
      summary: `Scored ${created.id}: ${scoring.ruleSummary}`,
      details: {
        confidence: scoring.confidence,
        confidenceLabel: 'simulated',
        severity: scoring.severity,
        falseAlarmFlagged: scoring.falseAlarmFlagged,
        requiresReview: scoring.requiresReview,
      },
    });

    return {
      incident: this.cloneIncident(created),
      deduplicated: false,
      signal,
    };
  }

  private findDeduplicationTarget(locationNode: string, simTime: number): Incident | undefined {
    for (const incident of this.incidents.values()) {
      if (incident.locationNode !== locationNode) {
        continue;
      }
      if (incident.status === 'dispatched' || incident.status === 'rejected') {
        continue;
      }
      if (Math.abs(simTime - incident.simulatedUpdatedAtSec) <= this.dedupWindowSec) {
        return incident;
      }
    }
    return undefined;
  }

  private cloneIncident(incident: Incident): Incident {
    return {
      ...incident,
      sources: incident.sources.map((s) => ({ ...s })),
    };
  }
}
