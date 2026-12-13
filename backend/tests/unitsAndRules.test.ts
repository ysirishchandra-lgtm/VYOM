import { describe, expect, it } from 'vitest';
import { UnitStore } from '../src/units/unitStore.js';
import { evaluateDeterministicRules } from '../src/incidents/rules.js';
import { IncidentSource } from '../src/types/domain.js';

describe('Module 2 & 3: Response Units and Deterministic Incident Rules', () => {
  it('initializes at least 3 synthetic units and supports out-of-service transitions', () => {
    const store = new UnitStore();
    const units = store.getUnits();
    expect(units.length).toBeGreaterThanOrEqual(3);
    expect(units.some((u) => u.type === 'fire_engine')).toBe(true);
    expect(units.some((u) => u.type === 'ambulance')).toBe(true);

    const out = store.markOutOfService('U1');
    expect(out.status).toBe('out_of_service');
    expect(() => store.dispatchUnit('U1', 'INC-001')).toThrow();

    const restored = store.markAvailable('U1');
    expect(restored.status).toBe('available');
  });

  it('scores corroborated caller + sensor smoke signals as high severity and high simulated confidence', () => {
    const sources: IncidentSource[] = [
      {
        signalId: 'SIG-1',
        source: 'caller_report',
        receivedAt: '2026-01-01T00:00:00Z',
        simulatedTimeSec: 0,
        summary: 'Smoke seen near Warehouse 4B',
        callerCertainty: 'high',
      },
      {
        signalId: 'SIG-2',
        source: 'sensor_reading',
        receivedAt: '2026-01-01T00:00:04Z',
        simulatedTimeSec: 4,
        summary: 'Optical smoke sensor spike',
        readingValue: 0.88,
      },
    ];

    const result = evaluateDeterministicRules('smoke', sources);
    expect(result.confidence).toBe(0.9);
    expect(result.severity).toBe('high');
    expect(result.falseAlarmFlagged).toBe(false);
    expect(result.requiresReview).toBe(false);
  });

  it('flags low-confidence and false-alarm signals for mandatory review queue visibility', () => {
    const lowCaller: IncidentSource[] = [
      {
        signalId: 'SIG-3',
        source: 'caller_report',
        receivedAt: '2026-01-01T00:00:00Z',
        simulatedTimeSec: 0,
        summary: 'Unsure if faint mist or smoke',
        callerCertainty: 'low',
      },
    ];
    const lowResult = evaluateDeterministicRules('smoke', lowCaller);
    expect(lowResult.confidence).toBeLessThan(0.45);
    expect(lowResult.requiresReview).toBe(true);
    expect(lowResult.immediateReview).toBe(true);

    const falseAlarmSensor: IncidentSource[] = [
      {
        signalId: 'SIG-4',
        source: 'sensor_reading',
        receivedAt: '2026-01-01T00:00:00Z',
        simulatedTimeSec: 0,
        summary: 'Dust spike on sensor',
        readingValue: 0.18,
        falseAlarmFlag: true,
      },
    ];
    const faResult = evaluateDeterministicRules('alarm', falseAlarmSensor);
    expect(faResult.falseAlarmFlagged).toBe(true);
    expect(faResult.confidence).toBeLessThanOrEqual(0.35);
    expect(faResult.severity).toBe('low');
    expect(faResult.requiresReview).toBe(true);
  });
});
