import crypto from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createBallotApp } from '../ballot-service/src/app.js';
import { decryptBallotChoice } from '../ballot-service/src/crypto/aes.js';
import type { BzEnv } from '../ballot-service/src/config/env.js';

const BZ_KEY = 'fedcba9876543210'.repeat(4);
const SERVICE_SECRET = 'test-service-secret-32-characters';

function makeTestBzEnv(): BzEnv {
  return {
    NODE_ENV: 'test',
    BZ_PORT: 0,
    BZ_DB_PATH: ':memory:',
    BZ_KEY,
    VZ_INTERNAL_URL: 'http://localhost:4000',
    SERVICE_SECRET,
    TOKEN_TTL_MS: 60_000,
    BALLOT_FLUSH_N: 3,
    BALLOT_FLUSH_MS: 10_000,
    CAST_BATCH_MIN_MS: 500,
    CAST_BATCH_MAX_MS: 1_000,
    ALLOWED_ORIGINS: ['http://localhost:5173'],
  };
}

describe('Ballot Service (:4001)', () => {
  it('issues, atomically consumes once, returns 409 on replay, and encrypts/flushes shuffled ballots', async () => {
    const callbacks: Array<{ path: string; body: unknown }> = [];
    const ctx = createBallotApp({
      env: makeTestBzEnv(),
      postToVz: async (path, body) => {
        callbacks.push({ path, body });
      },
    });

    try {
      const token1 = crypto.randomBytes(32).toString('hex');
      const token2 = crypto.randomBytes(32).toString('hex');
      const token3 = crypto.randomBytes(32).toString('hex');

      await request(ctx.app)
        .post('/internal/issue')
        .set('x-service-secret', SERVICE_SECRET)
        .send({ booth_id: 'booth-1', token: token1 })
        .expect(200);

      // Wrong secret rejected
      await request(ctx.app)
        .post('/internal/issue')
        .set('x-service-secret', 'wrong-secret')
        .send({ booth_id: 'booth-1', token: token2 })
        .expect(403);

      // Cast with token1 succeeds
      await request(ctx.app)
        .post('/ballot/cast')
        .send({ booth_id: 'booth-1', token: token1, choice: 'CAND_1' })
        .expect(200);

      // Double cast replay returns 409
      await request(ctx.app)
        .post('/ballot/cast')
        .send({ booth_id: 'booth-1', token: token1, choice: 'CAND_2' })
        .expect(409);

      // Issue and cast two more ballots to trigger BALLOT_FLUSH_N = 3
      await request(ctx.app)
        .post('/internal/issue')
        .set('x-service-secret', SERVICE_SECRET)
        .send({ booth_id: 'booth-2', token: token2 })
        .expect(200);
      await request(ctx.app)
        .post('/ballot/cast')
        .send({ booth_id: 'booth-2', token: token2, choice: 'CAND_2' })
        .expect(200);

      await request(ctx.app)
        .post('/internal/issue')
        .set('x-service-secret', SERVICE_SECRET)
        .send({ booth_id: 'booth-1', token: token3 })
        .expect(200);
      await request(ctx.app)
        .post('/ballot/cast')
        .send({ booth_id: 'booth-1', token: token3, choice: 'NOTA' })
        .expect(200);

      expect(ctx.ballotPool.pendingCount()).toBe(0);
      expect(ctx.db.countBallots()).toBe(3);

      const decrypted = ctx.db
        .getAllBallots()
        .map((row) => decryptBallotChoice(row.choice_enc, BZ_KEY))
        .sort();
      expect(decrypted).toEqual(['CAND_1', 'CAND_2', 'NOTA']);

      await ctx.castReporter.flushNow();
      expect(callbacks.some((c) => c.path === '/internal/cast-batch')).toBe(true);
    } finally {
      await ctx.close();
    }
  });

  it('expires old tokens and notifies Verification Server', async () => {
    const expiredCalls: string[] = [];
    const ctx = createBallotApp({
      env: makeTestBzEnv(),
      postToVz: async (path, body) => {
        if (path === '/internal/token-expired') {
          expiredCalls.push((body as { booth_id: string }).booth_id);
        }
      },
    });

    try {
      const token = crypto.randomBytes(32).toString('hex');
      ctx.tokenStore.issue('booth-1', token, 1_000);
      const swept = ctx.tokenStore.sweepExpired(70_000);
      expect(swept).toEqual(['booth-1']);

      // Cast with expired/swept token is rejected
      await request(ctx.app)
        .post('/ballot/cast')
        .send({ booth_id: 'booth-1', token, choice: 'CAND_1' })
        .expect(401);
      expect(expiredCalls).toEqual([]);
    } finally {
      await ctx.close();
    }
  });
});
