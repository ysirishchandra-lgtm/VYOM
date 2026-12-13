import { SimulatedSignalInput } from '../types/domain.js';

/**
 * OUT-OF-SCOPE PLANNED INTERFACES (STUBS ONLY)
 * --------------------------------------------
 * Real speech-to-text, computer vision, and MQTT integrations are explicitly
 * out of scope for this conceptual prototype. These stub interfaces describe
 * the planned extension contracts and return synthetic data only.
 */

export interface SpeechToTextResult {
  stub: true;
  synthetic: true;
  transcript: string;
  detectedType: SimulatedSignalInput['type'];
  callerCertainty: 'high' | 'medium' | 'low';
}

export interface SpeechToTextInterface {
  transcribeSimulatedAudio(clipId: string): SpeechToTextResult;
}

export class PlannedSpeechToTextStub implements SpeechToTextInterface {
  public transcribeSimulatedAudio(clipId: string): SpeechToTextResult {
    return {
      stub: true,
      synthetic: true,
      transcript: `[SYNTHETIC STT STUB ${clipId}] Smoke reported near Warehouse 4B loading bay.`,
      detectedType: 'smoke',
      callerCertainty: 'high',
    };
  }
}

export interface ComputerVisionResult {
  stub: true;
  synthetic: true;
  label: string;
  confidence: number;
  falseAlarmFlag: boolean;
}

export interface ComputerVisionInterface {
  analyzeSimulatedFrame(cameraId: string): ComputerVisionResult;
}

export class PlannedComputerVisionStub implements ComputerVisionInterface {
  public analyzeSimulatedFrame(cameraId: string): ComputerVisionResult {
    return {
      stub: true,
      synthetic: true,
      label: `[SYNTHETIC CV STUB ${cameraId}] Plume detected (simulated)`,
      confidence: 0.85,
      falseAlarmFlag: false,
    };
  }
}

export interface MqttTelemetryPacket {
  stub: true;
  synthetic: true;
  topic: string;
  locationNode: string;
  readingValue: number;
}

export interface MqttIngestionInterface {
  readSimulatedSensorPacket(sensorId: string, locationNode: string): MqttTelemetryPacket;
}

export class PlannedMqttStub implements MqttIngestionInterface {
  public readSimulatedSensorPacket(
    sensorId: string,
    locationNode: string,
  ): MqttTelemetryPacket {
    return {
      stub: true,
      synthetic: true,
      topic: `synthetic/sensors/${sensorId}/telemetry`,
      locationNode,
      readingValue: 0.88,
    };
  }
}
