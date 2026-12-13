import { AuditAction, AuditEntry } from '../types/domain.js';

export interface RecordAuditParams {
  simulatedTimeSec: number;
  action: AuditAction;
  userAction: string;
  incidentId?: string | null;
  unitId?: string | null;
  edgeId?: string | null;
  summary: string;
  details?: Record<string, unknown>;
}

export interface AuditExportPayload {
  prototypeNotice: 'Conceptual prototype';
  scenarioNotice: 'Synthetic';
  exportedAt: string;
  entryCount: number;
  entries: AuditEntry[];
}

export class AuditLog {
  private entries: AuditEntry[] = [];
  private seq = 0;

  constructor(private readonly nowProvider: () => Date = () => new Date()) {}

  public reset(): void {
    this.entries = [];
    this.seq = 0;
  }

  public record(params: RecordAuditParams): AuditEntry {
    this.seq += 1;
    const entry: AuditEntry = {
      id: `AUD-${String(this.seq).padStart(4, '0')}`,
      timestamp: this.nowProvider().toISOString(),
      simulatedTimeSec: params.simulatedTimeSec,
      action: params.action,
      userAction: params.userAction,
      incidentId: params.incidentId ?? null,
      unitId: params.unitId ?? null,
      edgeId: params.edgeId ?? null,
      summary: params.summary,
      details: params.details ?? {},
    };
    this.entries.push(entry);
    return { ...entry, details: { ...entry.details } };
  }

  public getEntries(): AuditEntry[] {
    return this.entries.map((e) => ({ ...e, details: { ...e.details } }));
  }

  public exportJson(): AuditExportPayload {
    return {
      prototypeNotice: 'Conceptual prototype',
      scenarioNotice: 'Synthetic',
      exportedAt: this.nowProvider().toISOString(),
      entryCount: this.entries.length,
      entries: this.getEntries(),
    };
  }
}
