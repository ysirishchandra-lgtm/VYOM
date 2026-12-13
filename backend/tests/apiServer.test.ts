import { afterEach, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { createSafeRouteServer, SafeRouteServer } from '../src/server.js';

describe('REST API & WebSocket Live Integration', () => {
  let instance: SafeRouteServer | null = null;

  afterEach(async () => {
    if (instance) {
      await instance.close();
      instance = null;
    }
  });

  it('serves state, enforces approval gate over HTTP, broadcasts over WebSocket, and exports valid JSON audit log', async () => {
    instance = createSafeRouteServer(1000);

    // Note: Bind to loopback on ephemeral port inside test
    await new Promise<void>((resolve) => {
      instance!.server.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = instance.server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;
    const baseUrl = `http://127.0.0.1:${port}`;

    // Connect WebSocket and receive initial snapshot
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
    const wsSnapshots: unknown[] = [];
    await new Promise<void>((resolve) => {
      ws.on('message', (raw) => {
        wsSnapshots.push(JSON.parse(raw.toString()));
        resolve();
      });
    });
    expect(wsSnapshots.length).toBeGreaterThanOrEqual(1);

    // Reject unsupported source
    const badRes = await fetch(`${baseUrl}/api/signals`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        source: 'live_911',
        locationNode: 'N24',
        type: 'smoke',
      }),
    });
    expect(badRes.status).toBe(400);

    // Ingest caller + corroborating sensor
    await fetch(`${baseUrl}/api/signals`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        source: 'caller_report',
        locationNode: 'N24',
        type: 'smoke',
        callerCertainty: 'high',
      }),
    });
    const corrRes = await fetch(`${baseUrl}/api/signals`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        source: 'sensor_reading',
        locationNode: 'N24',
        type: 'smoke',
        readingValue: 0.9,
      }),
    });
    expect(corrRes.status).toBe(201);
    const corrJson = (await corrRes.json()) as {
      incident: { id: string; status: string; recommendedUnitId: string };
    };
    expect(corrJson.incident.status).toBe('awaiting_approval');
    expect(corrJson.incident.recommendedUnitId).toBe('U1');

    // Explicit approval
    const approveRes = await fetch(
      `${baseUrl}/api/incidents/${corrJson.incident.id}/approve`,
      { method: 'POST' },
    );
    expect(approveRes.status).toBe(200);
    const approveJson = (await approveRes.json()) as {
      incident: { status: string; dispatchedUnitId: string };
    };
    expect(approveJson.incident.status).toBe('dispatched');
    expect(approveJson.incident.dispatchedUnitId).toBe('U1');

    // Audit export JSON
    const exportRes = await fetch(`${baseUrl}/api/audit/export`);
    expect(exportRes.status).toBe(200);
    const exportText = await exportRes.text();
    const parsedExport = JSON.parse(exportText) as {
      prototypeNotice: string;
      scenarioNotice: string;
      entries: Array<{ action: string }>;
    };
    expect(parsedExport.prototypeNotice).toBe('Conceptual prototype');
    expect(parsedExport.scenarioNotice).toBe('Synthetic');
    expect(parsedExport.entries.some((e) => e.action === 'DISPATCH_APPROVED')).toBe(true);

    ws.close();
  });
});
