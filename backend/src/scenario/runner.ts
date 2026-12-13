import { SCENARIO_BLOCKED_EDGE_ID, SCENARIO_TARGET_INCIDENT_NODE } from '../graph/cityGraph.js';
import { StateManager } from '../store/stateManager.js';
import {
  ScenarioState,
  ScenarioStatusKind,
  ScenarioStepState,
} from '../types/domain.js';

export const SCENARIO_NAME = 'Warehouse smoke incident';

const INITIAL_STEPS: Array<{ timeSec: number; key: string; label: string }> = [
  { timeSec: 0, key: 'report_received', label: 'T+0s: Emergency report received' },
  { timeSec: 4, key: 'sensor_corroborated', label: 'T+4s: Sensor corroborates' },
  { timeSec: 9, key: 'incident_high_severity', label: 'T+9s: Incident created with severity high' },
  { timeSec: 14, key: 'unit_recommended', label: 'T+14s: Unit recommended' },
  { timeSec: 20, key: 'road_blocked_reroute', label: 'T+20s: Road blocked and route recalculated' },
  { timeSec: 28, key: 'dispatcher_approval', label: 'T+28s: Dispatcher approves and dispatch confirmed' },
];

export class ScenarioRunner {
  private status: ScenarioStatusKind = 'idle';
  private activeIncidentId: string | null = null;
  private awaitingHumanApproval = false;
  private steps: ScenarioStepState[] = this.createFreshSteps();
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private readonly stateManager: StateManager,
    private readonly tickIntervalMs = 1000,
  ) {
    this.stateManager.setScenarioStateProvider(() => this.getState());
  }

  private createFreshSteps(): ScenarioStepState[] {
    return INITIAL_STEPS.map((s) => ({
      timeSec: s.timeSec,
      key: s.key,
      label: s.label,
      completed: false,
      completedAtSec: null,
    }));
  }

  public getState(): ScenarioState {
    return {
      name: SCENARIO_NAME,
      status: this.status,
      simulatedTimeSec: this.stateManager.getSimulatedTimeSec(),
      activeIncidentId: this.activeIncidentId,
      awaitingHumanApproval: this.awaitingHumanApproval,
      steps: this.steps.map((s) => ({ ...s })),
    };
  }

  public start(startTimer = true): ScenarioState {
    if (this.status === 'running' || this.status === 'awaiting_approval') {
      return this.getState();
    }

    if (this.status === 'idle' || this.status === 'completed') {
      this.stopTimer();
      this.stateManager.resetAll();
      this.steps = this.createFreshSteps();
      this.activeIncidentId = null;
      this.awaitingHumanApproval = false;
      this.stateManager.setSimulatedTimeSec(0);
      this.status = 'running';

      this.stateManager.auditLog.record({
        simulatedTimeSec: 0,
        action: 'SCENARIO_STARTED',
        userAction: 'Human Dispatcher: Start Scenario',
        summary: `Started scripted scenario: "${SCENARIO_NAME}" (Simulated)`,
        details: { scenarioName: SCENARIO_NAME },
      });

      this.executeDueSteps();
    } else if (this.status === 'paused') {
      this.status = 'running';
      this.stateManager.auditLog.record({
        simulatedTimeSec: this.stateManager.getSimulatedTimeSec(),
        action: 'SCENARIO_STARTED',
        userAction: 'Human Dispatcher: Resume Scenario',
        summary: `Resumed scripted scenario at T+${this.stateManager.getSimulatedTimeSec()}s (Simulated)`,
        details: { simulatedTimeSec: this.stateManager.getSimulatedTimeSec() },
      });
    }

    if (startTimer && this.status === 'running') {
      this.ensureTimer();
    }

    this.stateManager.notifyListeners();
    return this.getState();
  }

  public pause(): ScenarioState {
    if (this.status !== 'running') {
      return this.getState();
    }
    this.stopTimer();
    this.status = 'paused';
    this.stateManager.auditLog.record({
      simulatedTimeSec: this.stateManager.getSimulatedTimeSec(),
      action: 'SCENARIO_PAUSED',
      userAction: 'Human Dispatcher: Pause Scenario',
      summary: `Paused scripted scenario at T+${this.stateManager.getSimulatedTimeSec()}s (Simulated)`,
      details: { simulatedTimeSec: this.stateManager.getSimulatedTimeSec() },
    });
    this.stateManager.notifyListeners();
    return this.getState();
  }

  public reset(): ScenarioState {
    this.stopTimer();
    this.status = 'idle';
    this.activeIncidentId = null;
    this.awaitingHumanApproval = false;
    this.steps = this.createFreshSteps();
    this.stateManager.resetAll();

    this.stateManager.auditLog.record({
      simulatedTimeSec: 0,
      action: 'SCENARIO_RESET',
      userAction: 'Human Dispatcher: Reset Scenario',
      summary: `Reset scripted scenario "${SCENARIO_NAME}" to T+0s`,
      details: { scenarioName: SCENARIO_NAME },
    });
    this.stateManager.notifyListeners();
    return this.getState();
  }

  /**
   * Advances simulated clock by `seconds` (capped at T+28s approval gate).
   * Used both by the 1s timer and deterministic unit tests.
   */
  public advanceBy(seconds: number): ScenarioState {
    if (this.status !== 'running' || seconds <= 0) {
      return this.getState();
    }

    for (let i = 0; i < seconds; i++) {
      if (this.status !== 'running') {
        break;
      }
      const nextTime = this.stateManager.getSimulatedTimeSec() + 1;
      this.stateManager.setSimulatedTimeSec(nextTime);
      this.executeDueSteps();
    }

    this.stateManager.notifyListeners();
    return this.getState();
  }

  /**
   * Called by API/controller after a human dispatcher explicitly decides on an incident.
   */
  public handleHumanDecision(
    incidentId: string,
    outcome: 'approved' | 'overridden' | 'rejected' | 'under_review',
  ): void {
    if (this.activeIncidentId !== incidentId) {
      return;
    }

    if (outcome === 'approved' || outcome === 'overridden') {
      const approvalStep = this.steps.find((s) => s.key === 'dispatcher_approval');
      if (approvalStep && !approvalStep.completed) {
        approvalStep.completed = true;
        approvalStep.completedAtSec = this.stateManager.getSimulatedTimeSec();
      }
      this.awaitingHumanApproval = false;
      this.status = 'completed';
      this.stopTimer();

      this.stateManager.auditLog.record({
        simulatedTimeSec: this.stateManager.getSimulatedTimeSec(),
        action: 'SCENARIO_COMPLETED',
        userAction: 'Human Dispatcher: Dispatch Confirmed',
        incidentId,
        summary: `Scenario "${SCENARIO_NAME}" completed after explicit human ${outcome} at T+${this.stateManager.getSimulatedTimeSec()}s (Simulated)`,
        details: { outcome, simulatedTimeSec: this.stateManager.getSimulatedTimeSec() },
      });
      this.stateManager.notifyListeners();
    } else if (outcome === 'rejected' || outcome === 'under_review') {
      this.awaitingHumanApproval = false;
      this.status = 'completed';
      this.stopTimer();
      this.stateManager.notifyListeners();
    }
  }

  public dispose(): void {
    this.stopTimer();
  }

  private ensureTimer(): void {
    if (this.timer) {
      return;
    }
    this.timer = setInterval(() => {
      if (this.status === 'running') {
        this.advanceBy(1);
      } else {
        this.stopTimer();
      }
    }, this.tickIntervalMs);
  }

  private stopTimer(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  private executeDueSteps(): void {
    const t = this.stateManager.getSimulatedTimeSec();

    const step0 = this.steps[0];
    if (t >= step0.timeSec && !step0.completed) {
      const res = this.stateManager.ingestSignal(
        {
          source: 'caller_report',
          locationNode: SCENARIO_TARGET_INCIDENT_NODE,
          type: 'smoke',
          callerCertainty: 'high',
          summary: 'Synthetic caller report: dense black smoke emerging from Warehouse 4B.',
          simulatedTimeSec: t,
        },
        {
          evaluateImmediately: false,
          userAction: 'Scenario Simulator: Caller Report Signal',
        },
      );
      this.activeIncidentId = res.incident.id;
      step0.completed = true;
      step0.completedAtSec = t;
    }

    const step4 = this.steps[1];
    if (t >= step4.timeSec && !step4.completed) {
      this.stateManager.ingestSignal(
        {
          source: 'sensor_reading',
          locationNode: SCENARIO_TARGET_INCIDENT_NODE,
          type: 'smoke',
          readingValue: 0.88,
          summary: 'Synthetic smoke sensor SN-402 detected 420 ppm particulate spike at Warehouse 4B.',
          simulatedTimeSec: t,
        },
        {
          evaluateImmediately: false,
          userAction: 'Scenario Simulator: Sensor Reading Signal',
        },
      );
      step4.completed = true;
      step4.completedAtSec = t;
    }

    const step9 = this.steps[2];
    if (t >= step9.timeSec && !step9.completed && this.activeIncidentId) {
      this.stateManager.confirmIncidentScoring(this.activeIncidentId);
      step9.completed = true;
      step9.completedAtSec = t;
    }

    const step14 = this.steps[3];
    if (t >= step14.timeSec && !step14.completed && this.activeIncidentId) {
      this.stateManager.evaluateIncidentForDispatch(this.activeIncidentId, {
        userAction: 'Scenario Simulator: Dispatch Engine Evaluation (Awaiting Approval)',
      });
      step14.completed = true;
      step14.completedAtSec = t;
    }

    const step20 = this.steps[4];
    if (t >= step20.timeSec && !step20.completed) {
      this.stateManager.setEdgeBlocked(
        SCENARIO_BLOCKED_EDGE_ID,
        true,
        'Scenario Simulator: Road Blockage Event',
      );
      step20.completed = true;
      step20.completedAtSec = t;
    }

    // HARD CONSTRAINT: Never auto-approve at T+28s. Pause and wait for explicit human action!
    const step28 = this.steps[5];
    if (t >= step28.timeSec && !step28.completed && !this.awaitingHumanApproval) {
      this.awaitingHumanApproval = true;
      this.status = 'awaiting_approval';
      this.stopTimer();

      this.stateManager.auditLog.record({
        simulatedTimeSec: t,
        action: 'SCENARIO_AWAITING_APPROVAL',
        userAction: 'System (Simulated): Human Approval Gate',
        incidentId: this.activeIncidentId,
        summary: `T+${t}s reached: awaiting explicit human dispatcher approval to confirm dispatch`,
        details: {
          incidentId: this.activeIncidentId,
          requiresHumanApproval: true,
        },
      });
    }
  }
}
