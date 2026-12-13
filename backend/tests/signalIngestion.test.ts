import { describe, expect, it } from 'vitest';
import { AuditLog } from '../src/audit/auditLog.js';
import { CityGraph } from '../src/graph/cityGraph.js';
import { SignalIngestionService } from '../src/signals/ingestion.js';
import { Incident } from '../src/types/domain.js';

describe('Module 4: Simulated Signal Ingestion and Deduplication', () => {
  it('accepts only caller_report and sensor_reading sources', () => {
    const graph = new CityGraph();
    const incidents = new Map<string, Incident>();
    const audit = new AuditLog();
    const ingestion = new SignalIngestionService(graph, incidents, audit);

    expect(() =>
      ingestion.ingest(
        {
          // @ts-expect-error testing runtime source guard
          source: 'live_911_feed',
          locationNode: 'N24',
          type: 'smoke',
        },
        0,
      ),
    ).toThrow(/Unsupported signal source/);
  });

  it('deduplicates signals at the same location within the time window into one incident', () => {
    const graph = new CityGraph();
    const incidents = new Map<string, Incident>();
    const audit = new AuditLog();
    const ingestion = new SignalIngestionService(graph, incidents, audit, 120);

    const first = ingestion.ingest(
      {
        source: 'caller_report',
        locationNode: 'N24',
        type: 'smoke',
        callerCertainty: 'high',
        simulatedTimeSec: 0,
      },
      0,
    );
    expect(first.deduplicated).toBe(false);
    expect(incidents.size).toBe(1);
    expect(first.incident.status).toBe('new');

    const second = ingestion.ingest(
      {
        source: 'sensor_reading',
        locationNode: 'N24',
        type: 'smoke',
        readingValue: 0.88,
        simulatedTimeSec: 4,
      },
      4,
    );
    expect(second.deduplicated).toBe(true);
    expect(second.incident.id).toBe(first.incident.id);
    expect(incidents.size).toBe(1);
    expect(second.incident.sources).toHaveLength(2);
    expect(second.incident.status).toBe('corroborated');
    expect(second.incident.severity).toBe('high');
    expect(second.incident.confidence).toBe(0.9);
  });

  it('creates separate incidents when signals are outside the time window or at different locations', () => {
    const graph = new CityGraph();
    const incidents = new Map<string, Incident>();
    const audit = new AuditLog();
    const ingestion = new SignalIngestionService(graph, incidents, audit, 120);

    const a = ingestion.ingest(
      {
        source: 'caller_report',
        locationNode: 'N24',
        type: 'smoke',
        simulatedTimeSec: 0,
      },
      0,
    );

    const diffLocation = ingestion.ingest(
      {
        source: 'sensor_reading',
        locationNode: 'N12',
        type: 'smoke',
        simulatedTimeSec: 10,
      },
      10,
    );
    expect(diffLocation.deduplicated).toBe(false);
    expect(diffLocation.incident.id).not.toBe(a.incident.id);

    const expiredWindow = ingestion.ingest(
      {
        source: 'sensor_reading',
        locationNode: 'N24',
        type: 'smoke',
        simulatedTimeSec: 200,
      },
      200,
    );
    expect(expiredWindow.deduplicated).toBe(false);
    expect(incidents.size).toBe(3);
  });

  it('places low-confidence and false-alarm signals immediately into the review queue', () => {
    const graph = new CityGraph();
    const incidents = new Map<string, Incident>();
    const audit = new AuditLog();
    const ingestion = new SignalIngestionService(graph, incidents, audit, 120);

    const result = ingestion.ingest(
      {
        source: 'sensor_reading',
        locationNode: 'N18',
        type: 'alarm',
        readingValue: 0.15,
        falseAlarmFlag: true,
        simulatedTimeSec: 5,
      },
      5,
    );

    expect(result.incident.status).toBe('under_review');
    expect(result.incident.falseAlarmFlagged).toBe(true);
    expect(result.incident.reviewReason).toContain('false alarm');
  });
});
