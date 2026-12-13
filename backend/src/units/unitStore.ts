import { ResponseUnit, UnitStatus } from '../types/domain.js';

const INITIAL_UNITS: ResponseUnit[] = [
  {
    id: 'U1',
    callsign: 'Engine-01',
    type: 'fire_engine',
    status: 'available',
    locationNode: 'N05',
    assignedIncidentId: null,
  },
  {
    id: 'U2',
    callsign: 'Engine-02',
    type: 'fire_engine',
    status: 'available',
    locationNode: 'N27',
    assignedIncidentId: null,
  },
  {
    id: 'U3',
    callsign: 'Medic-01',
    type: 'ambulance',
    status: 'available',
    locationNode: 'N31',
    assignedIncidentId: null,
  },
  {
    id: 'U4',
    callsign: 'Engine-03',
    type: 'fire_engine',
    status: 'available',
    locationNode: 'N48',
    assignedIncidentId: null,
  },
  {
    id: 'U5',
    callsign: 'Medic-02',
    type: 'ambulance',
    status: 'busy',
    locationNode: 'N20',
    assignedIncidentId: 'SYNTH-STANDBY',
  },
];

export class UnitStore {
  private units: Map<string, ResponseUnit> = new Map();

  constructor() {
    this.reset();
  }

  public reset(): void {
    this.units.clear();
    for (const unit of INITIAL_UNITS) {
      this.units.set(unit.id, { ...unit });
    }
  }

  public getUnits(): ResponseUnit[] {
    return Array.from(this.units.values()).map((u) => ({ ...u }));
  }

  public getUnit(unitId: string): ResponseUnit | undefined {
    const unit = this.units.get(unitId);
    return unit ? { ...unit } : undefined;
  }

  public setUnitStatus(
    unitId: string,
    status: UnitStatus,
    assignedIncidentId: string | null = null,
  ): ResponseUnit {
    const unit = this.units.get(unitId);
    if (!unit) {
      throw new Error(`Unknown response unit: ${unitId}`);
    }
    unit.status = status;
    unit.assignedIncidentId = status === 'busy' ? assignedIncidentId : null;
    return { ...unit };
  }

  public markOutOfService(unitId: string): ResponseUnit {
    return this.setUnitStatus(unitId, 'out_of_service', null);
  }

  public markAvailable(unitId: string): ResponseUnit {
    return this.setUnitStatus(unitId, 'available', null);
  }

  /**
   * Assigns a unit to an incident. Only called after an explicit human approval action.
   */
  public dispatchUnit(unitId: string, incidentId: string): ResponseUnit {
    const unit = this.units.get(unitId);
    if (!unit) {
      throw new Error(`Unknown response unit: ${unitId}`);
    }
    if (unit.status !== 'available') {
      throw new Error(`Unit ${unitId} is not available for dispatch (current status: ${unit.status})`);
    }
    unit.status = 'busy';
    unit.assignedIncidentId = incidentId;
    return { ...unit };
  }
}
