import cors from 'cors';
import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocket, WebSocketServer } from 'ws';
import { createApiRouter } from './api/routes.js';
import { ScenarioRunner } from './scenario/runner.js';
import { StateManager } from './store/stateManager.js';

export interface SafeRouteServer {
  app: express.Express;
  server: http.Server;
  wss: WebSocketServer;
  stateManager: StateManager;
  scenarioRunner: ScenarioRunner;
  close: () => Promise<void>;
}

export function createSafeRouteServer(tickIntervalMs = 1000): SafeRouteServer {
  const app = express();
  app.use(cors());
  app.use(express.json());

  const stateManager = new StateManager();
  const scenarioRunner = new ScenarioRunner(stateManager, tickIntervalMs);

  app.use('/api', createApiRouter(stateManager, scenarioRunner));

  // Optional static serving of built frontend bundle when available
  const currentDir = path.dirname(fileURLToPath(import.meta.url));
  const frontendDist = path.resolve(currentDir, '../../frontend/dist');
  if (fs.existsSync(path.join(frontendDist, 'index.html'))) {
    app.use(express.static(frontendDist));
    app.get(/^\/(?!api|ws).*/, (_req, res) => {
      res.sendFile(path.join(frontendDist, 'index.html'));
    });
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (socket: WebSocket) => {
    socket.send(
      JSON.stringify({
        type: 'STATE_SNAPSHOT',
        payload: stateManager.getSnapshot(),
      }),
    );
  });

  stateManager.subscribe((snapshot) => {
    const serialized = JSON.stringify({
      type: 'STATE_SNAPSHOT',
      payload: snapshot,
    });
    for (const client of wss.clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(serialized);
      }
    }
  });

  const close = () =>
    new Promise<void>((resolve) => {
      scenarioRunner.dispose();
      wss.close(() => {
        server.close(() => resolve());
      });
    });

  return { app, server, wss, stateManager, scenarioRunner, close };
}

// Start server only when executed as entrypoint
const isMainModule =
  process.argv[1] !== undefined &&
  import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop() ?? '');

if (isMainModule) {
  const port = Number(process.env.PORT ?? 8000);
  const { server } = createSafeRouteServer(1000);
  server.listen(port, () => {
    console.log(
      `SafeRoute AI conceptual prototype backend listening on http://localhost:${port} (Synthetic data only)`,
    );
  });
}
