import http from 'node:http';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import pino from 'pino';
import type { VzEnv } from './config/env.js';
import { VerificationDatabase } from './db/verification.js';
import { AuditService } from './audit/auditService.js';
import { TrackStateService } from './state/stateService.js';
import { AlertService } from './alerts/alertService.js';
import { CameraRegistry } from './cameras/cameraRegistry.js';
import { SimulatedFingerprintProvider } from './fingerprint/provider.js';
import { WebAuthnService, type WebAuthnVerifier } from './fingerprint/webauthn.js';
import { createHttpBallotClient, type BallotZoneClient } from './ballotClient/client.js';
import { VerificationWsHub } from './ws/hub.js';
import { SessionService } from './sessions/sessionService.js';
import { createApiRouter } from './routes/api.js';

export interface VerificationAppContext {
  app: express.Express;
  server: http.Server;
  db: VerificationDatabase;
  audit: AuditService;
  stateService: TrackStateService;
  alerts: AlertService;
  cameras: CameraRegistry;
  wsHub: VerificationWsHub;
  sessions: SessionService;
  webauthn: WebAuthnService;
  close: () => Promise<void>;
}

export interface CreateVerificationAppOptions {
  env: VzEnv;
  ballotClient?: BallotZoneClient;
  boothIds?: string[];
  enableLoginRateLimit?: boolean;
  enableDevSimulator?: boolean;
  webauthnVerifier?: Partial<WebAuthnVerifier>;
}

export function createVerificationApp(
  options: CreateVerificationAppOptions,
): VerificationAppContext {
  const { env } = options;
  const logger = pino({
    name: 'verification-server',
    level: env.NODE_ENV === 'test' ? 'silent' : 'info',
  });

  const db = new VerificationDatabase(env.VZ_DB_PATH);
  const audit = new AuditService(db);
  const stateService = new TrackStateService(db, audit);
  const alerts = new AlertService(db, audit);
  const cameras = new CameraRegistry(db, audit);
  const fpProvider = new SimulatedFingerprintProvider();
  const ballotClient =
    options.ballotClient ?? createHttpBallotClient(env.BZ_INTERNAL_URL, env.SERVICE_SECRET);

  // Hold a reference so WS callbacks can forward ML events once SessionService is constructed.
  const sessionsRef: { current: SessionService | null } = { current: null };

  const wsHub = new VerificationWsHub(db, env.JWT_SECRET, env.ML_WORKER_SECRET, cameras, {
    onMlMessage: (msg) => {
      const activeSessions = sessionsRef.current;
      if (!activeSessions) return;
      if (msg.type === 'reid_sighting') {
        void activeSessions.handleReidSighting(msg).catch((err) => {
          logger.error({ err }, 'Error handling reid_sighting');
        });
      } else if (msg.type === 'face_result') {
        void activeSessions.handleFaceResult(msg).catch((err) => {
          logger.error({ err }, 'Error handling face_result');
        });
      } else if (msg.type === 'enroll_result') {
        activeSessions.handleEnrollResult(msg);
      } else if (msg.type === 'worker_health') {
        wsHub.broadcastAdmin('worker_health', msg);
      }
    },
    onCameraFrame: (cameraId, jpeg) => {
      wsHub.forwardFrameToWorker(cameraId, jpeg);
    },
    onWorkerConnectionChange: (online) => {
      wsHub.broadcastAdmin('worker_status', { online });
    },
    onCameraDisconnected: (cameraId) => {
      const alert = alerts.create({ level: 'INFO', kind: 'CAMERA_OFFLINE' });
      wsHub.broadcastAdmin('camera_status', { camera_id: cameraId, status: 'offline' });
      wsHub.broadcastAdmin('alert_created', alert);
    },
    onWorkerConnected: () => {
      sessionsRef.current?.pushFullFaceGalleryToWorker();
    },
  });

  const sessions = new SessionService(
    db,
    audit,
    stateService,
    alerts,
    cameras,
    ballotClient,
    fpProvider,
    {
      onStateChanged: (payload, eventRow) => wsHub.broadcastAdmin('state_changed', payload, eventRow),
      onAlertCreated: (alert) => wsHub.broadcastAdmin('alert_created', alert),
      onFusionResult: (payload) => wsHub.broadcastAdmin('fusion_result', payload),
      onSighting: (payload) => wsHub.broadcastAdmin('sighting', payload),
      onVoterEnrolled: (payload) => wsHub.broadcastAdmin('voter_enrolled', payload),
      onKioskStep: (step, message) => wsHub.broadcastKiosk({ step, message }),
      sendEnrollToWorker: (voterId, cameraId) =>
        wsHub.sendToWorker({ type: 'enroll_voter', voter_id: voterId, camera_id: cameraId, frames_required: 5 }),
      sendFaceScanToWorker: (sessionId, voterId, cameraId) =>
        wsHub.sendToWorker({
          type: 'start_face_scan',
          session_id: sessionId,
          claimed_voter_id: voterId,
          camera_id: cameraId,
        }),
      syncGalleryToWorker: (templates) =>
        wsHub.sendToWorker({
          type: 'sync_face_gallery',
          templates,
        }),
    },
    { tHigh: env.T_HIGH, tLow: env.T_LOW, tDup: env.T_DUP },
    env.MAX_RETRIES,
    env.VZ_KEY,
    options.boothIds ?? ['booth-1', 'booth-2'],
  );
  sessionsRef.current = sessions;

  const webauthn = new WebAuthnService(
    db,
    audit,
    sessions,
    {
      rpID: env.WEBAUTHN_RP_ID,
      rpName: env.WEBAUTHN_RP_NAME,
      origin: env.WEBAUTHN_ORIGIN,
    },
    options.webauthnVerifier,
  );

  wsHub.startHeartbeats();

  const app = express();
  app.use(helmet());
  app.use(
    cors({
      origin: env.ALLOWED_ORIGINS,
      credentials: false,
    }),
  );
  app.use(express.json({ limit: '512kb' }));

  app.get('/health', (_req, res) => {
    res.status(200).json({
      status: 'ok',
      zone: 'verification',
      worker_online: wsHub.isWorkerOnline(),
      latest_seq: db.getLatestSeq(),
    });
  });

  app.use(
    '/',
    createApiRouter({
      db,
      audit,
      alerts,
      cameras,
      sessions,
      webauthn,
      wsHub,
      jwtSecret: env.JWT_SECRET,
      serviceSecret: env.SERVICE_SECRET,
      enableLoginRateLimit: options.enableLoginRateLimit ?? env.NODE_ENV === 'production',
      enableDevSimulator: options.enableDevSimulator ?? env.NODE_ENV !== 'production',
    }),
  );

  const server = http.createServer(app);
  server.on('upgrade', (req, socket, head) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    if (url.pathname === '/ws/admin') {
      wsHub.wssAdmin.handleUpgrade(req, socket, head, (ws) => wsHub.wssAdmin.emit('connection', ws, req));
    } else if (url.pathname === '/ws/kiosk') {
      wsHub.wssKiosk.handleUpgrade(req, socket, head, (ws) => wsHub.wssKiosk.emit('connection', ws, req));
    } else if (url.pathname === '/ws/camera') {
      wsHub.wssCamera.handleUpgrade(req, socket, head, (ws) => wsHub.wssCamera.emit('connection', ws, req));
    } else if (url.pathname === '/ws/worker') {
      wsHub.wssWorker.handleUpgrade(req, socket, head, (ws) => wsHub.wssWorker.emit('connection', ws, req));
    } else {
      socket.destroy();
    }
  });

  const close = async (): Promise<void> => {
    wsHub.close();
    await new Promise<void>((resolve) => {
      if (!server.listening) {
        resolve();
        return;
      }
      server.close(() => resolve());
    });
    db.close();
  };

  return { app, server, db, audit, stateService, alerts, cameras, wsHub, sessions, webauthn, close };
}
