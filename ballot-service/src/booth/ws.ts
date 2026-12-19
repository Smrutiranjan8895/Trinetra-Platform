import type { IncomingMessage } from 'node:http';
import { WebSocketServer, WebSocket } from 'ws';

export type BoothOutMessage =
  | { type: 'ARMED'; booth_id: string; token: string; expires_at_ms: number }
  | { type: 'REVOKED'; booth_id: string }
  | { type: 'EXPIRED'; booth_id: string }
  | { type: 'CAST_CONFIRMED'; booth_id: string }
  | { type: 'CONNECTED'; booth_id: string };

/**
 * WebSocket hub for /ws/booth?booth_id=...
 * Never receives or broadcasts voter identities, P-labels, or timestamps.
 */
export class BoothWsHub {
  private readonly socketsByBooth = new Map<string, Set<WebSocket>>();
  public readonly wss: WebSocketServer;

  constructor() {
    this.wss = new WebSocketServer({ noServer: true });
    this.wss.on('connection', (ws: WebSocket, req: IncomingMessage) => {
      const url = new URL(req.url ?? '/', 'http://localhost');
      const boothId = url.searchParams.get('booth_id')?.trim();
      if (!boothId) {
        ws.close(1008, 'booth_id query parameter is required');
        return;
      }

      let set = this.socketsByBooth.get(boothId);
      if (!set) {
        set = new Set<WebSocket>();
        this.socketsByBooth.set(boothId, set);
      }
      set.add(ws);

      this.sendJson(ws, { type: 'CONNECTED', booth_id: boothId });

      ws.on('close', () => {
        set?.delete(ws);
        if (set && set.size === 0) {
          this.socketsByBooth.delete(boothId);
        }
      });
    });
  }

  sendToBooth(boothId: string, msg: BoothOutMessage): void {
    const sockets = this.socketsByBooth.get(boothId);
    if (!sockets) return;
    for (const ws of sockets) {
      if (ws.readyState === WebSocket.OPEN) {
        this.sendJson(ws, msg);
      }
    }
  }

  private sendJson(ws: WebSocket, msg: BoothOutMessage): void {
    ws.send(JSON.stringify(msg));
  }

  close(): void {
    for (const sockets of this.socketsByBooth.values()) {
      for (const ws of sockets) {
        ws.close();
      }
    }
    this.socketsByBooth.clear();
    this.wss.close();
  }
}
