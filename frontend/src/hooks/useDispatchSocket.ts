import { useCallback, useEffect, useRef, useState } from 'react';
import { apiClient } from '../api/client';
import { PlatformStateSnapshot } from '../types';

export interface DispatchSocketState {
  snapshot: PlatformStateSnapshot | null;
  connected: boolean;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  applySnapshot: (next: PlatformStateSnapshot) => void;
}

export function useDispatchSocket(): DispatchSocketState {
  const [snapshot, setSnapshot] = useState<PlatformStateSnapshot | null>(null);
  const [connected, setConnected] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const wsRef = useRef<WebSocket | null>(null);

  const applySnapshot = useCallback((next: PlatformStateSnapshot) => {
    setSnapshot(next);
    setLoading(false);
    setError(null);
  }, []);

  const refresh = useCallback(async () => {
    try {
      const next = await apiClient.getState();
      applySnapshot(next);
    } catch (err) {
      setError((err as Error).message);
      setLoading(false);
    }
  }, [applySnapshot]);

  useEffect(() => {
    let active = true;
    void refresh();

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws`;

    let reconnectTimer: number | null = null;

    const connect = () => {
      if (!active) return;
      try {
        const ws = new WebSocket(wsUrl);
        wsRef.current = ws;

        ws.onopen = () => {
          if (!active) return;
          setConnected(true);
          setError(null);
        };

        ws.onmessage = (event) => {
          if (!active) return;
          try {
            const parsed = JSON.parse(event.data as string) as {
              type: string;
              payload: PlatformStateSnapshot;
            };
            if (parsed.type === 'STATE_SNAPSHOT' && parsed.payload) {
              applySnapshot(parsed.payload);
            }
          } catch {
            // ignore malformed frame
          }
        };

        ws.onclose = () => {
          if (!active) return;
          setConnected(false);
          reconnectTimer = window.setTimeout(connect, 2000);
        };

        ws.onerror = () => {
          if (!active) return;
          setConnected(false);
        };
      } catch {
        setConnected(false);
      }
    };

    connect();

    return () => {
      active = false;
      if (reconnectTimer !== null) {
        window.clearTimeout(reconnectTimer);
      }
      wsRef.current?.close();
    };
  }, [applySnapshot, refresh]);

  return { snapshot, connected, loading, error, refresh, applySnapshot };
}
