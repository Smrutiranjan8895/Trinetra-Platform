import { Router } from 'express';
import {
  CastBallotRequestSchema,
  DEFAULT_BALLOT_CANDIDATES,
  type BallotCandidate,
} from '@trinetra/shared';
import type { TokenStore } from '../tokens/tokenStore.js';
import type { BallotPool } from '../pool/ballotPool.js';
import type { CastBatchReporter } from '../report/castBatchReporter.js';
import type { BoothWsHub } from './ws.js';

export function createBoothRoutes(
  tokenStore: TokenStore,
  ballotPool: BallotPool,
  castReporter: CastBatchReporter,
  boothWs: BoothWsHub,
  candidates: BallotCandidate[] = DEFAULT_BALLOT_CANDIDATES,
): Router {
  const router = Router();
  const validIds = new Set(candidates.map((c) => c.id));

  router.get('/candidates', (_req, res) => {
    res.status(200).json({ candidates });
  });

  router.post('/cast', (req, res) => {
    const parsed = CastBallotRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid ballot cast request', issues: parsed.error.issues });
      return;
    }

    const { booth_id, token, choice } = parsed.data;
    if (!validIds.has(choice)) {
      res.status(400).json({ error: 'Unknown ballot choice' });
      return;
    }

    const outcome = tokenStore.consume(booth_id, token);
    if (outcome === 'REPLAY') {
      res.status(409).json({ error: 'Token already consumed' });
      return;
    }
    if (outcome === 'EXPIRED') {
      res.status(410).json({ error: 'Token expired; request supervised reset' });
      return;
    }
    if (outcome === 'INVALID') {
      res.status(401).json({ error: 'Invalid or mismatched booth token' });
      return;
    }

    ballotPool.enqueueChoice(choice);
    castReporter.enqueueCast(booth_id);
    boothWs.sendToBooth(booth_id, { type: 'CAST_CONFIRMED', booth_id });

    res.status(200).json({ ok: true, message: 'Ballot accepted anonymously' });
  });

  return router;
}
