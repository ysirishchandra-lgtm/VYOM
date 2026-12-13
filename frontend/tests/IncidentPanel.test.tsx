import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { IncidentPanel } from '../src/components/IncidentPanel';
import { DispatchEvaluation, Incident } from '../src/types';

const sampleIncident: Incident = {
  id: 'INC-001',
  locationNode: 'N24',
  locationLabel: 'Warehouse 4B · Industrial Sector',
  type: 'smoke',
  severity: 'high',
  confidence: 0.9,
  confidenceLabel: 'simulated',
  sources: [
    {
      signalId: 'SIG-001',
      source: 'caller_report',
      receivedAt: '2026-01-01T00:00:00Z',
      simulatedTimeSec: 0,
      summary: 'Synthetic caller report',
    },
    {
      signalId: 'SIG-002',
      source: 'sensor_reading',
      receivedAt: '2026-01-01T00:00:04Z',
      simulatedTimeSec: 4,
      summary: 'Synthetic sensor',
      readingValue: 0.88,
    },
  ],
  status: 'awaiting_approval',
  falseAlarmFlagged: false,
  reviewReason: null,
  recommendedUnitId: 'U2',
  dispatchedUnitId: null,
  routeStatus: 'Rerouted around blocked road [Foundry Ave (N15-N24)] — U2 ranked #1 (175s simulated)',
  approvalStatus: 'pending',
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:20Z',
  simulatedCreatedAtSec: 0,
  simulatedUpdatedAtSec: 20,
};

const sampleEval: DispatchEvaluation = {
  incidentId: 'INC-001',
  evaluatedAt: '2026-01-01T00:00:20Z',
  simulatedTimeSec: 20,
  recommendedUnitId: 'U2',
  rankings: [
    {
      rank: 1,
      unitId: 'U2',
      callsign: 'Engine-02',
      type: 'fire_engine',
      locationNode: 'N27',
      estimatedTravelTimeSec: 175,
      pathNodes: ['N27', 'N26', 'N25', 'N24'],
      pathEdges: ['E_N26_N27', 'E_N25_N26', 'E_N24_N25'],
      hopCount: 3,
      reason: 'Rank #1: Shortest simulated graph travel time (175s across 3 road segments)',
    },
    {
      rank: 2,
      unitId: 'U1',
      callsign: 'Engine-01',
      type: 'fire_engine',
      locationNode: 'N05',
      estimatedTravelTimeSec: 220,
      pathNodes: ['N05', 'N14', 'N23', 'N24'],
      pathEdges: ['E_N05_N14', 'E_N14_N23', 'E_N23_N24'],
      hopCount: 3,
      reason: 'Rank #2: +45s slower than Rank #1 (220s across 3 road segments)',
    },
  ],
  excludedUnits: [
    {
      unitId: 'U3',
      callsign: 'Medic-01',
      type: 'ambulance',
      status: 'available',
      locationNode: 'N31',
      reason: 'Excluded: ambulance is unsuitable for smoke incident',
    },
  ],
  recommendedRoute: {
    unitId: 'U2',
    estimatedTravelTimeSec: 175,
    pathNodes: ['N27', 'N26', 'N25', 'N24'],
    pathEdges: ['E_N26_N27', 'E_N25_N26', 'E_N24_N25'],
    label: 'Recommended: U2 (175s simulated)',
  },
  alternativeRoute: {
    unitId: 'U1',
    estimatedTravelTimeSec: 220,
    pathNodes: ['N05', 'N14', 'N23', 'N24'],
    pathEdges: ['E_N05_N14', 'E_N14_N23', 'E_N23_N24'],
    label: 'Alternative: U1 (220s simulated)',
  },
  routeStatus: sampleIncident.routeStatus,
  blockedEdgeIdsInvolved: ['E_N15_N24'],
};

describe('IncidentPanel component', () => {
  it('displays simulated confidence, rankings, and triggers explicit human approval and override controls', async () => {
    const user = userEvent.setup();
    const onApprove = vi.fn();
    const onOverride = vi.fn();
    const onReject = vi.fn();
    const onSendToReview = vi.fn();

    render(
      <IncidentPanel
        incidents={[sampleIncident]}
        selectedIncident={sampleIncident}
        evaluation={sampleEval}
        busy={false}
        onSelectIncident={vi.fn()}
        onApprove={onApprove}
        onOverride={onOverride}
        onReject={onReject}
        onSendToReview={onSendToReview}
      />,
    );

    expect(screen.getByTestId('incident-confidence')).toHaveTextContent('0.90 (simulated)');
    expect(screen.getByTestId('recommended-unit')).toHaveTextContent('U2');
    expect(screen.getByTestId('approval-status')).toHaveTextContent('awaiting approval');

    await user.click(screen.getByRole('button', { name: /Approve Dispatch/i }));
    expect(onApprove).toHaveBeenCalledWith('INC-001');

    await user.click(screen.getByRole('button', { name: /^Override$/i }));
    await user.click(screen.getByRole('button', { name: /Confirm Override Dispatch/i }));
    expect(onOverride).toHaveBeenCalledWith(
      'INC-001',
      'U1',
      'Dispatcher tactical staging preference',
    );

    await user.click(screen.getByRole('button', { name: /Send to Review Queue/i }));
    expect(onSendToReview).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: /Reject/i }));
    expect(onReject).toHaveBeenCalledTimes(1);
  });

  it('disables Approve Dispatch when incident is under review or already dispatched', () => {
    const underReview: Incident = {
      ...sampleIncident,
      status: 'under_review',
      approvalStatus: 'under_review',
    };

    render(
      <IncidentPanel
        incidents={[underReview]}
        selectedIncident={underReview}
        evaluation={sampleEval}
        busy={false}
        onSelectIncident={vi.fn()}
        onApprove={vi.fn()}
        onOverride={vi.fn()}
        onReject={vi.fn()}
        onSendToReview={vi.fn()}
      />,
    );

    expect(screen.getByRole('button', { name: /Approve Dispatch/i })).toBeDisabled();
  });
});
