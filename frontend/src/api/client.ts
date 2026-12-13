import {
  PlatformStateSnapshot,
  SimulatedSignalInput,
  UnitStatus,
} from '../types';

async function requestJson<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const data = (await res.json()) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error ?? `Request failed (${res.status})`);
  }
  return data;
}

export const apiClient = {
  getState: () => requestJson<PlatformStateSnapshot>('/api/state'),

  startScenario: () =>
    requestJson<{ snapshot: PlatformStateSnapshot }>('/api/scenario/start', {
      method: 'POST',
    }),

  pauseScenario: () =>
    requestJson<{ snapshot: PlatformStateSnapshot }>('/api/scenario/pause', {
      method: 'POST',
    }),

  resetScenario: () =>
    requestJson<{ snapshot: PlatformStateSnapshot }>('/api/scenario/reset', {
      method: 'POST',
    }),

  setEdgeBlocked: (edgeId: string, blocked: boolean) =>
    requestJson<{ snapshot: PlatformStateSnapshot }>(
      `/api/graph/edges/${encodeURIComponent(edgeId)}/block`,
      {
        method: 'PATCH',
        body: JSON.stringify({ blocked }),
      },
    ),

  setEdgeTraffic: (edgeId: string, trafficMultiplier: number) =>
    requestJson<{ snapshot: PlatformStateSnapshot }>(
      `/api/graph/edges/${encodeURIComponent(edgeId)}/traffic`,
      {
        method: 'PATCH',
        body: JSON.stringify({ trafficMultiplier }),
      },
    ),

  setUnitStatus: (unitId: string, status: UnitStatus) =>
    requestJson<{ snapshot: PlatformStateSnapshot }>(
      `/api/units/${encodeURIComponent(unitId)}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      },
    ),

  ingestSignal: (input: SimulatedSignalInput) =>
    requestJson<{ snapshot: PlatformStateSnapshot }>('/api/signals', {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  approveDispatch: (incidentId: string) =>
    requestJson<{ snapshot: PlatformStateSnapshot }>(
      `/api/incidents/${encodeURIComponent(incidentId)}/approve`,
      { method: 'POST' },
    ),

  overrideDispatch: (incidentId: string, unitId: string, reason: string) =>
    requestJson<{ snapshot: PlatformStateSnapshot }>(
      `/api/incidents/${encodeURIComponent(incidentId)}/override`,
      {
        method: 'POST',
        body: JSON.stringify({ unitId, reason }),
      },
    ),

  rejectIncident: (incidentId: string, reason: string) =>
    requestJson<{ snapshot: PlatformStateSnapshot }>(
      `/api/incidents/${encodeURIComponent(incidentId)}/reject`,
      {
        method: 'POST',
        body: JSON.stringify({ reason }),
      },
    ),

  sendToReviewQueue: (incidentId: string, reason: string) =>
    requestJson<{ snapshot: PlatformStateSnapshot }>(
      `/api/incidents/${encodeURIComponent(incidentId)}/review`,
      {
        method: 'POST',
        body: JSON.stringify({ reason }),
      },
    ),

  promoteFromReviewQueue: (incidentId: string) =>
    requestJson<{ snapshot: PlatformStateSnapshot }>(
      `/api/incidents/${encodeURIComponent(incidentId)}/promote`,
      { method: 'POST' },
    ),

  getAuditExportUrl: () => '/api/audit/export',
};
