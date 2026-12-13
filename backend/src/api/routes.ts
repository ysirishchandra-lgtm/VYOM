import express, { Request, Response, Router } from 'express';
import { ScenarioRunner } from '../scenario/runner.js';
import { StateManager } from '../store/stateManager.js';
import {
  PlannedComputerVisionStub,
  PlannedMqttStub,
  PlannedSpeechToTextStub,
} from '../stubs/plannedInterfaces.js';
import { UnitStatus } from '../types/domain.js';

export function createApiRouter(
  stateManager: StateManager,
  scenarioRunner: ScenarioRunner,
): Router {
  const router = express.Router();

  const sttStub = new PlannedSpeechToTextStub();
  const cvStub = new PlannedComputerVisionStub();
  const mqttStub = new PlannedMqttStub();

  router.get('/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      prototype: 'Conceptual prototype',
      scenario: 'Synthetic',
      simulatedTimeSec: stateManager.getSimulatedTimeSec(),
    });
  });

  router.get('/state', (_req: Request, res: Response) => {
    res.json(stateManager.getSnapshot());
  });

  // Module 1: Road graph controls
  router.patch('/graph/edges/:edgeId/block', (req: Request, res: Response) => {
    try {
      const edgeId = String(req.params.edgeId);
      const { blocked } = req.body as { blocked?: boolean };
      if (typeof blocked !== 'boolean') {
        res.status(400).json({ error: 'Field "blocked" (boolean) is required' });
        return;
      }
      const edge = stateManager.setEdgeBlocked(edgeId, blocked);
      res.json({ edge, snapshot: stateManager.getSnapshot() });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  router.patch('/graph/edges/:edgeId/traffic', (req: Request, res: Response) => {
    try {
      const edgeId = String(req.params.edgeId);
      const { trafficMultiplier } = req.body as { trafficMultiplier?: number };
      if (typeof trafficMultiplier !== 'number') {
        res.status(400).json({ error: 'Field "trafficMultiplier" (number) is required' });
        return;
      }
      const edge = stateManager.setTrafficMultiplier(edgeId, trafficMultiplier);
      res.json({ edge, snapshot: stateManager.getSnapshot() });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  // Module 2: Response unit status controls
  router.patch('/units/:unitId/status', (req: Request, res: Response) => {
    try {
      const unitId = String(req.params.unitId);
      const { status } = req.body as { status?: UnitStatus };
      if (status !== 'available' && status !== 'busy' && status !== 'out_of_service') {
        res.status(400).json({ error: 'Invalid unit status' });
        return;
      }
      const unit = stateManager.setUnitStatus(unitId, status);
      res.json({ unit, snapshot: stateManager.getSnapshot() });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  // Module 4: Simulated signal ingestion (2 sources only: caller_report, sensor_reading)
  router.post('/signals', (req: Request, res: Response) => {
    try {
      const result = stateManager.ingestSignal(req.body, {
        evaluateImmediately: true,
        userAction: 'Human Operator: Simulated Signal Injection',
      });
      res.status(201).json({ ...result, snapshot: stateManager.getSnapshot() });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  // Module 5 & 6: Explicit human approval gate actions
  router.post('/incidents/:incidentId/approve', (req: Request, res: Response) => {
    try {
      const incidentId = String(req.params.incidentId);
      const incident = stateManager.approveDispatch(incidentId);
      scenarioRunner.handleHumanDecision(incidentId, 'approved');
      res.json({ incident, snapshot: stateManager.getSnapshot() });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  router.post('/incidents/:incidentId/override', (req: Request, res: Response) => {
    try {
      const incidentId = String(req.params.incidentId);
      const { unitId, reason } = req.body as { unitId?: string; reason?: string };
      if (!unitId) {
        res.status(400).json({ error: 'Field "unitId" is required for override' });
        return;
      }
      const incident = stateManager.overrideDispatch(incidentId, unitId, reason);
      scenarioRunner.handleHumanDecision(incidentId, 'overridden');
      res.json({ incident, snapshot: stateManager.getSnapshot() });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  router.post('/incidents/:incidentId/reject', (req: Request, res: Response) => {
    try {
      const incidentId = String(req.params.incidentId);
      const { reason } = req.body as { reason?: string };
      const incident = stateManager.rejectIncident(incidentId, reason);
      scenarioRunner.handleHumanDecision(incidentId, 'rejected');
      res.json({ incident, snapshot: stateManager.getSnapshot() });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  router.post('/incidents/:incidentId/review', (req: Request, res: Response) => {
    try {
      const incidentId = String(req.params.incidentId);
      const { reason } = req.body as { reason?: string };
      const incident = stateManager.sendToReviewQueue(incidentId, reason);
      scenarioRunner.handleHumanDecision(incidentId, 'under_review');
      res.json({ incident, snapshot: stateManager.getSnapshot() });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  router.post('/incidents/:incidentId/promote', (req: Request, res: Response) => {
    try {
      const incidentId = String(req.params.incidentId);
      const incident = stateManager.promoteFromReviewQueue(incidentId);
      res.json({ incident, snapshot: stateManager.getSnapshot() });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  // Module 7: Scenario runner controls
  router.post('/scenario/start', (_req: Request, res: Response) => {
    const scenario = scenarioRunner.start(true);
    res.json({ scenario, snapshot: stateManager.getSnapshot() });
  });

  router.post('/scenario/pause', (_req: Request, res: Response) => {
    const scenario = scenarioRunner.pause();
    res.json({ scenario, snapshot: stateManager.getSnapshot() });
  });

  router.post('/scenario/reset', (_req: Request, res: Response) => {
    const scenario = scenarioRunner.reset();
    res.json({ scenario, snapshot: stateManager.getSnapshot() });
  });

  // Module 8: Audit log & JSON export
  router.get('/audit', (_req: Request, res: Response) => {
    res.json(stateManager.exportAuditJson());
  });

  router.get('/audit/export', (_req: Request, res: Response) => {
    const payload = stateManager.exportAuditJson();
    res.setHeader('Content-Type', 'application/json');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="saferoute-ai-audit-log.json"',
    );
    res.send(JSON.stringify(payload, null, 2));
  });

  // Out-of-scope planned interface stubs (synthetic responses only)
  router.get('/stubs/planned-interfaces', (_req: Request, res: Response) => {
    res.json({
      notice: 'Out-of-scope planned interfaces returning synthetic stub payloads only',
      speechToText: sttStub.transcribeSimulatedAudio('SYNTH-CLIP-01'),
      computerVision: cvStub.analyzeSimulatedFrame('SYNTH-CAM-4B'),
      mqttSensor: mqttStub.readSimulatedSensorPacket('SN-402', 'N24'),
    });
  });

  return router;
}
