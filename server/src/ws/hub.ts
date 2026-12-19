import crypto from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';
import {
  PROTOCOL_VERSION,
  type CameraConfigCmd,
  type KioskMessagePayload,
  type MlToNodeMessage,
  type NodeToMlMessage,
  type WsEnvelope,
  MlToNodeMessageSchema,
} from '@trinetra/shared';
import type { CameraRow, VerificationDatabase } from '../db/verification.js';
import { verifyJwt } from '../auth/authService.js';
import type { CameraRegistry } from '../cameras/cameraRegistry.js';

export interface WsHubHandlers {
  onMlMessage: (msg: MlToNodeMessage) => void;
  onCameraFrame: (cameraId: string, jpegBuffer: Buffer, serverTsMs: number) => void;
  onWorkerConnectionChange: (online: boolean) => void;
  onCameraDisconnected: (cameraId: string) => void;
  onWorkerConnected?: () => void;
}

/**
 * Central WebSocket Hub managing /ws/admin, /ws/kiosk, /ws/camera, and /ws/worker.
 * Enforces role checks, sequence-numbered event delivery, and frame caching for MJPEG.
 */
export class VerificationWsHub {
  public readonly wssAdmin = new WebSocketServer({ noServer: true });
  public readonly wssKiosk = new WebSocketServer({ noServer: true });
  public readonly wssCamera = new WebSocketServer({ noServer: true });
  public readonly wssWorker = new WebSocketServer({ noServer: true });

  private readonly adminSockets = new Set<WebSocket>();
  private readonly kioskSockets = new Set<WebSocket>();
  private readonly cameraSockets = new Map<string, WebSocket>();
  private readonly socketCameraIds = new WeakMap<WebSocket, string>();
  private readonly pendingPairSockets = new Map<string, WebSocket>();
  private workerSocket: WebSocket | null = null;
  private latestKioskMessage: KioskMessagePayload = {
    step: 'IDLE',
    message: 'Welcome. Please wait for the polling officer.',
  };

  private readonly latestFrames = new Map<string, Buffer>();
  private readonly mjpegSubscribers = new Map<string, Set<(frame: Buffer) => void>>();
  private lastWorkerHealthMs = 0;
  private heartbeatTimer: NodeJS.Timeout | null = null;

  constructor(
    private readonly db: VerificationDatabase,
    private readonly jwtSecret: string,
    private readonly mlWorkerSecret: string,
    private readonly cameras: CameraRegistry,
    private readonly handlers: WsHubHandlers,
  ) {
    this.setupAdmin();
    this.setupKiosk();
    this.setupCamera();
    this.setupWorker();
  }

  startHeartbeats(): void {
    this.stopHeartbeats();
    this.heartbeatTimer = setInterval(() => {
      for (const ws of [...this.adminSockets, ...this.kioskSockets]) {
        if (ws.readyState === WebSocket.OPEN) ws.ping();
      }
      if (this.workerSocket && Date.now() - this.lastWorkerHealthMs > 15_000) {
        this.handlers.onWorkerConnectionChange(false);
      }
    }, 15_000);
    this.heartbeatTimer.unref();
  }

  stopHeartbeats(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  private setupAdmin(): void {
    this.wssAdmin.on('connection', (ws: WebSocket, req: IncomingMessage) => {
      const url = new URL(req.url ?? '/', 'http://localhost');
      const token = url.searchParams.get('token');
      if (!token) {
        ws.close(1008, 'Auth token required');
        return;
      }
      try {
        verifyJwt(token, this.jwtSecret);
      } catch {
        ws.close(1008, 'Invalid auth token');
        return;
      }

      this.adminSockets.add(ws);
      ws.on('message', (raw) => {
        try {
          const parsed = JSON.parse(raw.toString('utf8')) as {
            type?: string;
            after_seq?: number;
          };
          if (parsed.type === 'subscribe' && typeof parsed.after_seq === 'number') {
            const missed = this.db.getEventsAfter(parsed.after_seq);
            for (const ev of missed) {
              const envelope: WsEnvelope = {
                v: PROTOCOL_VERSION,
                type: ev.type,
                event_id: ev.event_id,
                seq: ev.seq,
                ts: ev.server_ts_ms,
                payload: JSON.parse(ev.payload),
              };
              ws.send(JSON.stringify(envelope));
            }
          }
        } catch {
          ws.send(JSON.stringify({ type: 'error', message: 'Malformed subscribe message' }));
        }
      });

      ws.on('close', () => {
        this.adminSockets.delete(ws);
      });
    });
  }

  private setupKiosk(): void {
    this.wssKiosk.on('connection', (ws: WebSocket) => {
      this.kioskSockets.add(ws);
      // Push current sanitized kiosk instruction immediately on connect.
      ws.send(
        JSON.stringify({
          v: PROTOCOL_VERSION,
          type: 'kiosk_step',
          event_id: crypto.randomUUID(),
          seq: this.db.getLatestSeq(),
          ts: Date.now(),
          payload: this.latestKioskMessage,
        }),
      );
      ws.on('close', () => {
        this.kioskSockets.delete(ws);
      });
    });
  }

  private setupCamera(): void {
    this.wssCamera.on('connection', (ws: WebSocket) => {
      let pendingCode: string | null = null;

      ws.on('message', (data, isBinary) => {
        if (!isBinary) {
          try {
            const msg = JSON.parse(data.toString('utf8')) as {
              type?: string;
              camera_id?: string;
              label?: string;
            };
            if (msg.type === 'pair_request') {
              const pending = this.cameras.requestPairing(msg.label ?? 'Browser Camera', 'browser');
              pendingCode = pending.code;
              this.pendingPairSockets.set(pending.code, ws);
              ws.send(JSON.stringify({ type: 'pair_code', code: pending.code }));
              this.broadcastAdmin('camera_pair_requested', pending);
            } else if (msg.type === 'hello' && msg.camera_id) {
              this.socketCameraIds.set(ws, msg.camera_id);
              this.cameraSockets.set(msg.camera_id, ws);
              const cam = this.cameras.setStatus(msg.camera_id, 'online');
              if (cam) {
                ws.send(
                  JSON.stringify({
                    type: 'pair_approved',
                    camera_id: cam.camera_id,
                    zone: cam.zone,
                    fps: 4,
                  }),
                );
              }
            }
          } catch {
            ws.send(JSON.stringify({ type: 'error', message: 'Invalid camera control message' }));
          }
          return;
        }

        const boundCameraId = this.socketCameraIds.get(ws);
        const buf = Buffer.isBuffer(data) ? data : Buffer.from(data as ArrayBuffer);
        if (buf.length > 350_000 || !boundCameraId) return;
        const serverTsMs = Date.now();
        this.pushFrame(boundCameraId, buf);
        this.handlers.onCameraFrame(boundCameraId, buf, serverTsMs);
      });

      ws.on('close', () => {
        if (pendingCode) {
          this.pendingPairSockets.delete(pendingCode);
        }
        const boundCameraId = this.socketCameraIds.get(ws);
        if (boundCameraId) {
          this.cameraSockets.delete(boundCameraId);
          this.cameras.setStatus(boundCameraId, 'offline');
          this.handlers.onCameraDisconnected(boundCameraId);
        }
      });
    });
  }

  notifyCameraPaired(code: string, cam: CameraRow): void {
    const ws = this.pendingPairSockets.get(code);
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    this.pendingPairSockets.delete(code);
    this.socketCameraIds.set(ws, cam.camera_id);
    this.cameraSockets.set(cam.camera_id, ws);
    ws.send(
      JSON.stringify({
        type: 'pair_approved',
        camera_id: cam.camera_id,
        zone: cam.zone,
        fps: 4,
      }),
    );
  }

  private setupWorker(): void {
    this.wssWorker.on('connection', (ws: WebSocket, req: IncomingMessage) => {
      const secret = req.headers['x-worker-secret'];
      if (secret !== this.mlWorkerSecret) {
        ws.close(1008, 'Invalid ML worker secret');
        return;
      }

      this.workerSocket = ws;
      this.lastWorkerHealthMs = Date.now();
      this.handlers.onWorkerConnectionChange(true);

      // Sync current camera configs and enrolled face gallery to freshly connected ML worker.
      for (const cam of this.cameras.listCameras()) {
        this.sendToWorker({
          type: 'camera_config',
          camera_id: cam.camera_id,
          zone: cam.zone,
          status: cam.status,
          fps: 4,
        });
      }
      this.handlers.onWorkerConnected?.();

      ws.on('message', (data, isBinary) => {
        if (isBinary) {
          // Annotated JPEG frame: first 2 bytes = camera_id length, followed by camera_id UTF-8, then JPEG.
          const buf = Buffer.isBuffer(data) ? data : Buffer.from(data as ArrayBuffer);
          if (buf.length < 4) return;
          const idLen = buf.readUInt16BE(0);
          if (buf.length < 2 + idLen) return;
          const cameraId = buf.subarray(2, 2 + idLen).toString('utf8');
          const jpeg = buf.subarray(2 + idLen);
          this.pushFrame(cameraId, jpeg);
          return;
        }

        try {
          const parsed = MlToNodeMessageSchema.safeParse(JSON.parse(data.toString('utf8')));
          if (!parsed.success) {
            ws.send(JSON.stringify({ type: 'error', message: 'Invalid ML message schema' }));
            return;
          }
          if (parsed.data.type === 'worker_health') {
            this.lastWorkerHealthMs = Date.now();
          }
          this.handlers.onMlMessage(parsed.data);
        } catch {
          ws.send(JSON.stringify({ type: 'error', message: 'Malformed ML JSON' }));
        }
      });

      ws.on('close', () => {
        if (this.workerSocket === ws) {
          this.workerSocket = null;
          this.handlers.onWorkerConnectionChange(false);
        }
      });
    });
  }

  broadcastAdmin<T>(type: string, payload: T, eventRow?: { seq: number; event_id: string; server_ts_ms: number }): void {
    const envelope: WsEnvelope<T> = {
      v: PROTOCOL_VERSION,
      type,
      event_id: eventRow?.event_id ?? crypto.randomUUID(),
      seq: eventRow?.seq ?? this.db.getLatestSeq(),
      ts: eventRow?.server_ts_ms ?? Date.now(),
      payload,
    };
    const raw = JSON.stringify(envelope);
    for (const ws of this.adminSockets) {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(raw);
      }
    }
  }

  broadcastKiosk(payload: KioskMessagePayload): void {
    this.latestKioskMessage = payload;
    const raw = JSON.stringify({
      v: PROTOCOL_VERSION,
      type: 'kiosk_step',
      event_id: crypto.randomUUID(),
      seq: this.db.getLatestSeq(),
      ts: Date.now(),
      payload,
    });
    for (const ws of this.kioskSockets) {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(raw);
      }
    }
  }

  sendToWorker(msg: NodeToMlMessage): boolean {
    if (!this.workerSocket || this.workerSocket.readyState !== WebSocket.OPEN) {
      return false;
    }
    this.workerSocket.send(JSON.stringify(msg));
    return true;
  }

  forwardFrameToWorker(cameraId: string, jpeg: Buffer): void {
    if (!this.workerSocket || this.workerSocket.readyState !== WebSocket.OPEN) return;
    const idBuf = Buffer.from(cameraId, 'utf8');
    const header = Buffer.alloc(2);
    header.writeUInt16BE(idBuf.length, 0);
    this.workerSocket.send(Buffer.concat([header, idBuf, jpeg]));
  }

  pushCameraConfig(cmd: CameraConfigCmd): void {
    this.sendToWorker(cmd);
    const camWs = this.cameraSockets.get(cmd.camera_id);
    if (camWs && camWs.readyState === WebSocket.OPEN) {
      camWs.send(
        JSON.stringify({
          type: 'config',
          camera_id: cmd.camera_id,
          zone: cmd.zone,
          status: cmd.status,
          fps: cmd.fps,
        }),
      );
    }
  }

  pushFrame(cameraId: string, jpeg: Buffer): void {
    this.latestFrames.set(cameraId, jpeg);
    const subs = this.mjpegSubscribers.get(cameraId);
    if (!subs) return;
    for (const cb of subs) {
      cb(jpeg);
    }
  }

  subscribeMjpeg(cameraId: string, cb: (frame: Buffer) => void): () => void {
    let set = this.mjpegSubscribers.get(cameraId);
    if (!set) {
      set = new Set();
      this.mjpegSubscribers.set(cameraId, set);
    }
    set.add(cb);
    const latest = this.latestFrames.get(cameraId);
    if (latest) cb(latest);
    return () => {
      set?.delete(cb);
    };
  }

  isWorkerOnline(): boolean {
    return this.workerSocket !== null && this.workerSocket.readyState === WebSocket.OPEN;
  }

  close(): void {
    this.stopHeartbeats();
    for (const ws of [
      ...this.adminSockets,
      ...this.kioskSockets,
      ...this.cameraSockets.values(),
    ]) {
      ws.close();
    }
    this.workerSocket?.close();
    this.wssAdmin.close();
    this.wssKiosk.close();
    this.wssCamera.close();
    this.wssWorker.close();
  }
}
