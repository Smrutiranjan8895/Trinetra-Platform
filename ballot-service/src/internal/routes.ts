import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { Router } from 'express';
import { IssueTokenRequestSchema, RevokeTokenRequestSchema } from '@trinetra/shared';
import type { TokenStore } from '../tokens/tokenStore.js';
import type { BoothWsHub } from '../booth/ws.js';

function timingSafeSecretEquals(provided: string | undefined, expected: string): boolean {
  if (!provided) return false;
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/** Middleware verifying internal cross-zone calls from the Verification Server. */
export function requireServiceSecret(expectedSecret: string) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const header = req.header('x-service-secret');
    if (!timingSafeSecretEquals(header, expectedSecret)) {
      res.status(403).json({ error: 'Invalid service secret' });
      return;
    }
    next();
  };
}

export function createInternalRoutes(
  serviceSecret: string,
  tokenStore: TokenStore,
  boothWs: BoothWsHub,
): Router {
  const router = Router();
  router.use(requireServiceSecret(serviceSecret));

  router.post('/issue', (req, res) => {
    const parsed = IssueTokenRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid request', issues: parsed.error.issues });
      return;
    }
    const { booth_id, token } = parsed.data;
    const expiresAtMs = tokenStore.issue(booth_id, token);
    boothWs.sendToBooth(booth_id, {
      type: 'ARMED',
      booth_id,
      token,
      expires_at_ms: expiresAtMs,
    });
    res.status(200).json({ ok: true, booth_id, expires_at_ms: expiresAtMs });
  });

  router.post('/revoke', (req, res) => {
    const parsed = RevokeTokenRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid request', issues: parsed.error.issues });
      return;
    }
    const { booth_id } = parsed.data;
    const removed = tokenStore.revokeBooth(booth_id);
    boothWs.sendToBooth(booth_id, { type: 'REVOKED', booth_id });
    res.status(200).json({ ok: true, booth_id, revoked: removed });
  });

  return router;
}
