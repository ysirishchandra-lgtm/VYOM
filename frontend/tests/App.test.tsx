import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../src/App';
import { PlatformStateSnapshot } from '../src/types';

const mockSnapshot: PlatformStateSnapshot = {
  prototypeNotice: 'Conceptual prototype',
  scenarioNotice: 'Synthetic',
  dispatcherSession: 'Demo Dispatcher (Synthetic)',
  simulatedTimeSec: 20,
  nodes: [
    {
      id: 'N05',
      label: 'Station North (U1 Base)',
      district: 'North Industrial',
      x: 400,
      y: 70,
      zoneType: 'station',
    },
    {
      id: 'N24',
      label: 'Warehouse 4B · Industrial Sector',
      district: 'North Industrial',
      x: 600,
      y: 270,
      zoneType: 'industrial',
    },
    {
      id: 'N27',
      label: 'Harbor Fire Station (U2 Base)',
      district: 'North Industrial',
      x: 900,
      y: 270,
      zoneType: 'station',
    },
  ],
  edges: [
    {
      id: 'E_N15_N24',
      from: 'N05',
      to: 'N24',
      roadName: 'Foundry Ave',
      baseTravelTimeSec: 50,
      trafficMultiplier: 1.0,
      blocked: true,
    },
    {
      id: 'E_N24_N27',
      from: 'N27',
      to: 'N24',
      roadName: 'Warehouse Blvd',
      baseTravelTimeSec: 175,
      trafficMultiplier: 1.0,
      blocked: false,
    },
  ],
  units: [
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
  ],
  incidents: [
    {
      id: 'INC-001',
      locationNode: 'N24',
      locationLabel: 'Warehouse 4B · Industrial Sector',
      type: 'smoke',
      severity: 'high',
      confidence: 0.9,
      confidenceLabel: 'simulated',
      sources: [],
      status: 'awaiting_approval',
      falseAlarmFlagged: false,
      reviewReason: null,
      recommendedUnitId: 'U2',
      dispatchedUnitId: null,
      routeStatus: 'Rerouted around blocked road — U2 ranked #1 (175s simulated)',
      approvalStatus: 'pending',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:20Z',
      simulatedCreatedAtSec: 0,
      simulatedUpdatedAtSec: 20,
    },
  ],
  evaluations: {},
  scenario: {
    name: 'Warehouse smoke incident',
    status: 'running',
    simulatedTimeSec: 20,
    activeIncidentId: 'INC-001',
    awaitingHumanApproval: false,
    steps: [
      {
        timeSec: 0,
        key: 'report_received',
        label: 'T+0s: Emergency report received',
        completed: true,
        completedAtSec: 0,
      },
      {
        timeSec: 28,
        key: 'dispatcher_approval',
        label: 'T+28s: Dispatcher approves and dispatch confirmed',
        completed: false,
        completedAtSec: null,
      },
    ],
  },
  auditLog: [],
};

describe('App dashboard labels and layout', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => mockSnapshot,
      }),
    );

    class MockWebSocket {
      onopen: (() => void) | null = null;
      onmessage: ((ev: MessageEvent) => void) | null = null;
      onclose: (() => void) | null = null;
      onerror: (() => void) | null = null;
      close = vi.fn();
    }
    vi.stubGlobal('WebSocket', MockWebSocket);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('displays Conceptual prototype, Synthetic, and Simulated time labels on the dashboard', async () => {
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText('Conceptual prototype')).toBeInTheDocument();
    });

    expect(screen.getByText('Synthetic')).toBeInTheDocument();
    expect(screen.getByTestId('simulated-time')).toHaveTextContent('Simulated time: T+20s');
    expect(screen.getByText(/Recommended Route \(Solid\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Alternative Route \(Dashed\)/i)).toBeInTheDocument();
  });
});
