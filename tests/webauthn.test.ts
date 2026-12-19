import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { createVerificationApp, type VerificationAppContext } from '../server/src/app.js';
import { hashPassword } from '../server/src/auth/authService.js';
import type { BallotZoneClient } from '../server/src/ballotClient/client.js';
import { parseVzEnv } from '../server/src/config/env.js';

const VALID_HEX_KEY = '0123456789abcdef'.repeat(4);

const stubBallotClient: BallotZoneClient = {
  issueToken: async () => ({ expires_at_ms: Date.now() + 60_000 }),
  revokeToken: async () => {},
};

describe('WebAuthn passkey fingerprint ceremony', () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      const fn = cleanups.pop()!;
      await fn();
    }
  });

  async function setupApp(mockVerify = true): Promise<{
    ctx: VerificationAppContext;
    token: string;
  }> {
    const env = parseVzEnv({
      NODE_ENV: 'test',
      VZ_DB_PATH: ':memory:',
      VZ_KEY: VALID_HEX_KEY,
      JWT_SECRET: 'test-jwt-secret-12345',
      SERVICE_SECRET: 'test-service-secret-12345',
      ML_WORKER_SECRET: 'test-ml-worker-secret-12345',
    });

    const ctx = createVerificationApp({
      env,
      ballotClient: stubBallotClient,
      enableLoginRateLimit: false,
      webauthnVerifier: mockVerify
        ? {
            verifyRegistrationResponse: async () => ({
              verified: true,
              registrationInfo: {
                fmt: 'none',
                aaguid: '00000000-0000-0000-0000-000000000000',
                credential: {
                  id: 'cred-test-001',
                  publicKey: new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]),
                  counter: 1,
                  transports: ['internal'],
                },
                credentialType: 'public-key',
                attestationObject: new Uint8Array([0]),
                userVerified: true,
                credentialDeviceType: 'singleDevice',
                credentialBackedUp: false,
                origin: env.WEBAUTHN_ORIGIN,
                rpID: env.WEBAUTHN_RP_ID,
              },
            }),
            verifyAuthenticationResponse: async ({ response }) => ({
              verified: response.id === 'cred-test-001',
              authenticationInfo: {
                credentialID: 'cred-test-001',
                newCounter: 2,
                userVerified: true,
                credentialDeviceType: 'singleDevice',
                credentialBackedUp: false,
                origin: env.WEBAUTHN_ORIGIN,
                rpID: env.WEBAUTHN_RP_ID,
              },
            }),
          }
        : undefined,
    });

    cleanups.push(() => ctx.close());

    const passwordHash = await hashPassword('OfficerPass123!');
    ctx.db.upsertUser('officer-1', 'polling_officer', passwordHash);
    ctx.db.upsertVoter('V001', 'Asha Rao');

    const loginRes = await request(ctx.app)
      .post('/auth/login')
      .send({ user_id: 'officer-1', password: 'OfficerPass123!' });
    expect(loginRes.status).toBe(200);
    return { ctx, token: loginRes.body.token as string };
  }

  it('registers a passkey, verifies assertion into SessionService, and wipes credentials on end-of-day', async () => {
    const { ctx, token } = await setupApp(true);

    // 1. Start session before passkey exists -> auth/options reports un-enrolled clearly
    const sessionRes = await request(ctx.app)
      .post('/sessions')
      .set('Authorization', `Bearer ${token}`)
      .send({ voter_id: 'V001', track_id: 'P1', camera_id: 'cam-face' });
    expect(sessionRes.status).toBe(201);
    const sessionId = sessionRes.body.session.session_id as string;

    const missingCredRes = await request(ctx.app)
      .post('/webauthn/auth/options')
      .set('Authorization', `Bearer ${token}`)
      .send({ session_id: sessionId });
    expect(missingCredRes.status).toBe(400);
    expect(missingCredRes.body.error).toMatch(/No WebAuthn passkey registered/i);

    // 2. Generate real registration options
    const regOptsRes = await request(ctx.app)
      .post('/webauthn/register/options')
      .set('Authorization', `Bearer ${token}`)
      .send({ voter_id: 'V001' });
    expect(regOptsRes.status).toBe(200);
    expect(regOptsRes.body.options.rp.id).toBe('localhost');
    expect(regOptsRes.body.options.user.name).toBe('V001');
    expect(typeof regOptsRes.body.options.challenge).toBe('string');

    // 3. Verify registration and confirm voter has_webauthn = true
    const regVerifyRes = await request(ctx.app)
      .post('/webauthn/register/verify')
      .set('Authorization', `Bearer ${token}`)
      .send({
        voter_id: 'V001',
        response: { id: 'cred-test-001', rawId: 'cred-test-001', type: 'public-key' },
      });
    expect(regVerifyRes.status).toBe(200);
    expect(regVerifyRes.body).toEqual({ verified: true, cred_id: 'cred-test-001' });

    const voterRes = await request(ctx.app)
      .get('/voters/V001')
      .set('Authorization', `Bearer ${token}`);
    expect(voterRes.status).toBe(200);
    expect(voterRes.body.has_webauthn).toBe(true);

    // 4. Generate authentication options and verify assertion
    const authOptsRes = await request(ctx.app)
      .post('/webauthn/auth/options')
      .set('Authorization', `Bearer ${token}`)
      .send({ session_id: sessionId });
    expect(authOptsRes.status).toBe(200);
    expect(authOptsRes.body.options.allowCredentials[0].id).toBe('cred-test-001');

    const authVerifyRes = await request(ctx.app)
      .post('/webauthn/auth/verify')
      .set('Authorization', `Bearer ${token}`)
      .send({
        session_id: sessionId,
        response: { id: 'cred-test-001', rawId: 'cred-test-001', type: 'public-key' },
      });
    expect(authVerifyRes.status).toBe(200);
    expect(authVerifyRes.body.verified).toBe(true);
    expect(authVerifyRes.body.session.fp_passed).toBe(1);
    expect(authVerifyRes.body.session.fp_method).toBe('webauthn');
    expect(ctx.db.getWebAuthnCredential('cred-test-001')?.counter).toBe(2);

    // 5. End-of-day wipe removes stored WebAuthn credentials
    ctx.db.wipeEndOfDay();
    expect(ctx.db.getWebAuthnCredential('cred-test-001')).toBeUndefined();
    expect(ctx.db.getVoter('V001')?.webauthn_cred_id).toBeNull();
  });
});
