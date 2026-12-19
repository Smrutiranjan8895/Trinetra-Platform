import http from 'node:http';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import pino from 'pino';
import type { BzEnv } from './config/env.js';
import { BallotDatabase } from './db/ballot.js';
import { TokenStore } from './tokens/tokenStore.js';
import { BallotPool } from './pool/ballotPool.js';
import { CastBatchReporter, type PostCallbackFn } from './report/castBatchReporter.js';
import { BoothWsHub } from './booth/ws.js';
import { createInternalRoutes } from './internal/routes.js';
import { createBoothRoutes } from './booth/routes.js';

export interface BallotAppContext {
  app: express.Express;
  server: http.Server;
  db: BallotDatabase;
  tokenStore: TokenStore;
  ballotPool: BallotPool;
  castReporter: CastBatchReporter;
  boothWs: BoothWsHub;
  close: () => Promise<void>;
}

export interface CreateBallotAppOptions {
  env: BzEnv;
  postToVz?: PostCallbackFn;
  expirySweepMs?: number;
}

export function createBallotApp(options: CreateBallotAppOptions): BallotAppContext {
  const { env } = options;
  const logger = pino({ name: 'ballot-service', level: env.NODE_ENV === 'test' ? 'silent' : 'info' });

  const db = new BallotDatabase(env.BZ_DB_PATH);
  const tokenStore = new TokenStore(db, env.TOKEN_TTL_MS);
  const ballotPool = new BallotPool(db, env.BZ_KEY, env.BALLOT_FLUSH_N, env.BALLOT_FLUSH_MS);
  const boothWs = new BoothWsHub();

  const defaultPostToVz: PostCallbackFn = async (pathSuffix, body) => {
    const res = await fetch(`${env.VZ_INTERNAL_URL}${pathSuffix}`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-service-secret': env.SERVICE_SECRET,
      },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      throw new Error(`Verification callback ${pathSuffix} failed with ${res.status}`);
    }
  };

  const postToVz = options.postToVz ?? defaultPostToVz;
  const castReporter = new CastBatchReporter(
    env.CAST_BATCH_MIN_MS,
    env.CAST_BATCH_MAX_MS,
    postToVz,
    (err) => logger.error({ err }, 'Failed to deliver cast-batch/token-expired callback'),
  );

  ballotPool.start();
  tokenStore.startExpirySweep(options.expirySweepMs ?? 5_000, async (expiredBooths) => {
    for (const boothId of expiredBooths) {
      boothWs.sendToBooth(boothId, { type: 'EXPIRED', booth_id: boothId });
      await castReporter.notifyTokenExpired(boothId);
    }
  });

  const app = express();
  app.use(helmet());
  app.use(
    cors({
      origin: env.ALLOWED_ORIGINS,
      credentials: false,
    }),
  );
  app.use(express.json({ limit: '64kb' }));

  app.get('/health', (_req, res) => {
    res.status(200).json({ status: 'ok', zone: 'ballot', pending_pool: ballotPool.pendingCount() });
  });

  app.use('/internal', createInternalRoutes(env.SERVICE_SECRET, tokenStore, boothWs));
  app.use('/ballot', createBoothRoutes(tokenStore, ballotPool, castReporter, boothWs));

  const server = http.createServer(app);
  server.on('upgrade', (req, socket, head) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    if (url.pathname === '/ws/booth') {
      boothWs.wss.handleUpgrade(req, socket, head, (ws) => {
        boothWs.wss.emit('connection', ws, req);
      });
    } else {
      socket.destroy();
    }
  });

  const close = async (): Promise<void> => {
    tokenStore.stopExpirySweep();
    ballotPool.stop();
    ballotPool.flushNow();
    castReporter.stop();
    await castReporter.flushNow();
    boothWs.close();
    await new Promise<void>((resolve) => {
      if (!server.listening) {
        resolve();
        return;
      }
      server.close(() => resolve());
    });
    db.close();
  };

  return { app, server, db, tokenStore, ballotPool, castReporter, boothWs, close };
}
