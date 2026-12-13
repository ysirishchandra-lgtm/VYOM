import {
  IncidentSeverity,
  IncidentSource,
  IncidentType,
} from '../types/domain.js';

/**
 * Minimum simulated confidence required before an incident can be queued
 * for human dispatch approval rather than held in the review queue.
 */
export const CONFIDENCE_DISPATCH_THRESHOLD = 0.6;

/**
 * Single uncorroborated signals below this threshold are placed directly
 * into the review queue (`under_review`) immediately upon ingestion.
 */
export const IMMEDIATE_REVIEW_CONFIDENCE_THRESHOLD = 0.45;

export interface DeterministicScoringResult {
  confidence: number;
  severity: IncidentSeverity;
  falseAlarmFlagged: boolean;
  requiresReview: boolean;
  immediateReview: boolean;
  reviewReason: string | null;
  ruleSummary: string;
}

function scoreCallerSignal(source: IncidentSource): number {
  if (source.callerCertainty === 'low') {
    return 0.32;
  }
  if (source.callerCertainty === 'medium') {
    return 0.42;
  }
  return 0.48;
}

function scoreSensorSignal(source: IncidentSource): number {
  const val = source.readingValue;
  if (val !== undefined && val < 0.3) {
    return 0.28;
  }
  if (val !== undefined && val < 0.6) {
    return 0.4;
  }
  return 0.42;
}

/**
 * Simple, deterministic, non-ML rule engine for simulated incident confidence and severity.
 */
export function evaluateDeterministicRules(
  type: IncidentType,
  sources: IncidentSource[],
): DeterministicScoringResult {
  if (sources.length === 0) {
    return {
      confidence: 0,
      severity: 'low',
      falseAlarmFlagged: false,
      requiresReview: true,
      immediateReview: true,
      reviewReason: 'No supporting signals recorded',
      ruleSummary: 'Zero signals -> confidence 0.00, severity low (under review)',
    };
  }

  const callerSignals = sources.filter((s) => s.source === 'caller_report');
  const sensorSignals = sources.filter((s) => s.source === 'sensor_reading');

  const maxCaller = callerSignals.reduce(
    (max, s) => Math.max(max, scoreCallerSignal(s)),
    0,
  );
  const maxSensor = sensorSignals.reduce(
    (max, s) => Math.max(max, scoreSensorSignal(s)),
    0,
  );

  const hasCorroboration = callerSignals.length > 0 && sensorSignals.length > 0;
  const maxReading = sensorSignals.reduce(
    (max, s) => Math.max(max, s.readingValue ?? 0.65),
    0,
  );
  const hasHighCertaintyCaller = callerSignals.some(
    (s) => s.callerCertainty === 'high' || s.callerCertainty === undefined,
  );

  const falseAlarmFlagged = sources.some(
    (s) =>
      s.falseAlarmFlag === true ||
      (s.source === 'sensor_reading' && s.readingValue !== undefined && s.readingValue < 0.25),
  );

  let confidence: number;
  if (hasCorroboration) {
    confidence = Math.min(0.95, maxCaller + maxSensor);
  } else if (callerSignals.length > 1 || sensorSignals.length > 1) {
    confidence = Math.min(0.8, Math.max(maxCaller, maxSensor) + 0.12);
  } else {
    confidence = Math.max(maxCaller, maxSensor);
  }

  if (falseAlarmFlagged) {
    confidence = Math.min(confidence, 0.35);
  }
  confidence = Math.round(confidence * 100) / 100;

  let severity: IncidentSeverity = 'low';
  if (falseAlarmFlagged) {
    severity = 'low';
  } else if (type === 'smoke') {
    if (hasCorroboration || maxReading >= 0.75) {
      severity = 'high';
    } else if (maxCaller >= 0.42 || maxReading >= 0.4) {
      severity = 'medium';
    } else {
      severity = 'low';
    }
  } else if (type === 'hazard') {
    severity = hasCorroboration || maxReading >= 0.7 ? 'high' : 'medium';
  } else if (type === 'medical') {
    severity = hasCorroboration || hasHighCertaintyCaller ? 'high' : 'medium';
  } else {
    // alarm
    if (hasCorroboration && maxReading >= 0.8) {
      severity = 'high';
    } else if (hasCorroboration) {
      severity = 'medium';
    } else {
      severity = 'low';
    }
  }

  const requiresReview = confidence < CONFIDENCE_DISPATCH_THRESHOLD || falseAlarmFlagged;
  const immediateReview =
    confidence < IMMEDIATE_REVIEW_CONFIDENCE_THRESHOLD || falseAlarmFlagged;

  let reviewReason: string | null = null;
  if (falseAlarmFlagged) {
    reviewReason = 'Flagged as potential false alarm (retained for human verification)';
  } else if (confidence < CONFIDENCE_DISPATCH_THRESHOLD) {
    reviewReason = `Low simulated confidence (${confidence.toFixed(2)} < ${CONFIDENCE_DISPATCH_THRESHOLD.toFixed(2)} threshold)`;
  }

  const ruleSummary = [
    `type=${type}`,
    `sources=${sources.length}`,
    `corroborated=${hasCorroboration}`,
    `falseAlarm=${falseAlarmFlagged}`,
    `-> confidence=${confidence.toFixed(2)} (simulated), severity=${severity}`,
  ].join(', ');

  return {
    confidence,
    severity,
    falseAlarmFlagged,
    requiresReview,
    immediateReview,
    reviewReason,
    ruleSummary,
  };
}
