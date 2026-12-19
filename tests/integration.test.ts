import type { AddressInfo } from 'node:net';
import request from 'supertest';
import { WebSocket } from 'ws';
import { describe, expect, it } from 'vitest';
import { createBallotApp } from '../ballot-service/src/app.js';
import type { BzEnv } from '../ballot-service/src/config/env.js';
import { createVerificationApp } from '../server/src/app.js';
import type { VzEnv } from '../server/src/config/env.js';
import { hashPasswordSync } from '../server/src/auth/authService.js';

const VZ_KEY = '0123456789abcdef'.repeat(4);
const BZ_KEY = 'fedcba9876543210'.repeat(4);
const SERVICE_SECRET = 'shared-service-secret-min-32-chars';

async function startTestCluster() {
  let vzUrl = '';
  let bzUrl = '';

  const bzEnv: BzEnv = {
    NODE_ENV: 'test',
    BZ_PORT: 0,
    BZ_DB_PATH: ':memory:',
    BZ_KEY,
    VZ_INTERNAL_URL: 'http://127.0.0.1:4000',
    SERVICE_SECRET,
    TOKEN_TTL_MS: 60_000,
    BALLOT_FLUSH_N: 1,
    BALLOT_FLUSH_MS: 5_000,
    CAST_BATCH_MIN_MS: 500,
    CAST_BATCH_MAX_MS: 500,
    ALLOWED_ORIGINS: ['http://localhost:5173'],
  };

  const bz = createBallotApp({
    env: bzEnv,
    postToVz: async (path, body) => {
      const res = await fetch(`${vzUrl}${path}`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-service-secret': SERVICE_SECRET,
        },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error(`VZ callback failed: ${res.status}`);
    },
  });
  await new Promise<void>((resolve) => bz.server.listen(0, '127.0.0.1', resolve));
  bzUrl = `http://127.0.0.1:${(bz.server.address() as AddressInfo).port}`;

  const vzEnv: VzEnv = {
    NODE_ENV: 'test',
    VZ_PORT: 0,
    VZ_DB_PATH: ':memory:',
    VZ_KEY,
    JWT_SECRET: 'test-jwt-secret-key-min-16-chars',
    BZ_INTERNAL_URL: bzUrl,
    SERVICE_SECRET,
    ML_WORKER_SECRET: 'test-ml-secret-key-min-16-chars',
    T_HIGH: 0.45,
    T_LOW: 0.35,
    T_DUP: 0.55,
    MAX_RETRIES: 3,
    WEBAUTHN_RP_ID: 'localhost',
    WEBAUTHN_RP_NAME: 'Trinetra Test',
    WEBAUTHN_ORIGIN: 'http://localhost:5173',
    ALLOWED_ORIGINS: ['http://localhost:5173'],
  };

  const vz = createVerificationApp({
    env: vzEnv,
    enableLoginRateLimit: false,
    enableDevSimulator: true,
  });
  await new Promise<void>((resolve) => vz.server.listen(0, '127.0.0.1', resolve));
  vzUrl = `http://127.0.0.1:${(vz.server.address() as AddressInfo).port}`;

  vz.db.upsertUser('officer-1', 'polling_officer', hashPasswordSync('pass123', 4));
  vz.db.upsertUser('presiding-1', 'presiding_officer', hashPasswordSync('pres123', 4));
  vz.db.upsertVoter('V1001', 'Volunteer Alpha');
  vz.db.upsertVoter('V1002', 'Volunteer Beta');
  vz.db.upsertCamera('cam-queue', 'browser', 'QUEUE', 'online');
  vz.db.upsertCamera('cam-face', 'browser', 'FACE_STATION', 'online');
  vz.db.upsertCamera('cam-entry', 'browser', 'VOTING_ENTRY', 'online');
  vz.db.upsertCamera('cam-exit', 'browser', 'EXIT', 'online');

  return { vz, bz, vzUrl, bzUrl };
}

describe('Full Cross-Zone Integration (Verification + Ballot)', () => {
  it('completes full voter journey: verify -> arm booth -> cast -> cast-batch -> exit -> re-entry alert', async () => {
    const { vz, bz, vzUrl, bzUrl } = await startTestCluster();

    try {
      const officerLogin = await request(vz.app)
        .post('/auth/login')
        .send({ user_id: 'officer-1', password: 'pass123' })
        .expect(200);
      const officerToken = officerLogin.body.token as string;

      // Connect a Booth WS client for booth-1
      const armedTokenPromise = new Promise<{ booth_id: string; token: string }>((resolve) => {
        const ws = new WebSocket(`${bzUrl.replace('http', 'ws')}/ws/booth?booth_id=booth-1`);
        ws.on('message', (data) => {
          const msg = JSON.parse(data.toString()) as { type: string; booth_id: string; token?: string };
          if (msg.type === 'ARMED' && msg.token) {
            ws.close();
            resolve({ booth_id: msg.booth_id, token: msg.token });
          }
        });
      });

      // 1. Person enters queue
      await request(vz.app)
        .post('/dev/simulate/reid')
        .set('Authorization', `Bearer ${officerToken}`)
        .send({
          type: 'reid_sighting',
          event_id: 'reid-q-1',
          camera_id: 'cam-queue',
          local_track_id: 1,
          global_track_id: 'P1',
          bbox: [10, 20, 80, 200],
          similarity: 0.9,
          quality: 0.85,
          frame_ref: 'f_q1',
        })
        .expect(200);

      // 2. Officer starts verification session
      const sessRes = await request(vz.app)
        .post('/sessions')
        .set('Authorization', `Bearer ${officerToken}`)
        .send({ voter_id: 'V1001', track_id: 'P1', camera_id: 'cam-face' })
        .expect(201);
      const sessionId = sessRes.body.session.session_id as string;

      // 3. Face scan passes + Fingerprint Y simulator passes -> state VERIFIED
      await request(vz.app)
        .post('/dev/simulate/face')
        .set('Authorization', `Bearer ${officerToken}`)
        .send({
          type: 'face_result',
          event_id: 'face-1',
          session_id: sessionId,
          claimed_voter_id: 'V1001',
          face_score: 0.84,
          liveness: 'pass',
          quality: 0.91,
          duplicate_candidates: [],
        })
        .expect(200);

      await request(vz.app)
        .post(`/sessions/${sessionId}/fingerprint`)
        .set('Authorization', `Bearer ${officerToken}`)
        .send({ passed: true, method: 'simulated' })
        .expect(200);

      expect(vz.db.getTrack('P1')?.state).toBe('VERIFIED');

      // 4. Voting-entry camera sees P1 -> INSIDE & arms booth-1
      await request(vz.app)
        .post('/dev/simulate/reid')
        .set('Authorization', `Bearer ${officerToken}`)
        .send({
          type: 'reid_sighting',
          event_id: 'reid-ve-1',
          camera_id: 'cam-entry',
          local_track_id: 2,
          global_track_id: 'P1',
          bbox: [15, 25, 85, 210],
          similarity: 0.88,
          quality: 0.9,
          frame_ref: 'f_ve1',
        })
        .expect(200);

      expect(vz.db.getTrack('P1')?.state).toBe('INSIDE');
      const armed = await armedTokenPromise;
      expect(armed.booth_id).toBe('booth-1');

      // 5. Voter casts ballot on Ballot Service (:4001)
      await request(bz.app)
        .post('/ballot/cast')
        .send({ booth_id: armed.booth_id, token: armed.token, choice: 'CAND_1' })
        .expect(200);

      expect(bz.db.countBallots()).toBe(1);

      // Flush cast-batch to Verification Server -> VOTED = 1, state = VOTED
      await bz.castReporter.flushNow();
      expect(vz.db.getVoter('V1001')?.voted).toBe(1);
      expect(vz.db.getTrack('P1')?.state).toBe('VOTED');

      // 6. Exit camera sees P1 -> EXITED
      await request(vz.app)
        .post('/dev/simulate/reid')
        .set('Authorization', `Bearer ${officerToken}`)
        .send({
          type: 'reid_sighting',
          event_id: 'reid-ex-1',
          camera_id: 'cam-exit',
          local_track_id: 3,
          global_track_id: 'P1',
          bbox: [20, 30, 80, 200],
          similarity: 0.87,
          quality: 0.88,
          frame_ref: 'f_ex1',
        })
        .expect(200);

      expect(vz.db.getTrack('P1')?.state).toBe('EXITED');

      // 7. Re-appearance in queue triggers FLAGGED + ALERT (Re-ID + biometric VOTED = 1)
      await request(vz.app)
        .post('/dev/simulate/reid')
        .set('Authorization', `Bearer ${officerToken}`)
        .send({
          type: 'reid_sighting',
          event_id: 'reid-reenter-1',
          camera_id: 'cam-queue',
          local_track_id: 4,
          global_track_id: 'P1',
          bbox: [20, 30, 80, 200],
          similarity: 0.82,
          quality: 0.84,
          frame_ref: 'f_reenter',
        })
        .expect(200);

      expect(vz.db.getTrack('P1')?.state).toBe('FLAGGED');
      const alerts = vz.db.listAlerts();
      expect(alerts.some((a) => a.kind === 'EXITED_REAPPEARANCE_BIOMETRIC_MATCH' && a.level === 'ALERT')).toBe(true);

      // Verify end-of-day wipe requires presiding officer and clears link table
      const presLogin = await request(vz.app)
        .post('/auth/login')
        .send({ user_id: 'presiding-1', password: 'pres123' })
        .expect(200);
      const presToken = presLogin.body.token as string;

      await request(vz.app)
        .post('/admin/end-of-day')
        .set('Authorization', `Bearer ${officerToken}`)
        .send({ password: 'pass123' })
        .expect(403);

      await request(vz.app)
        .post('/admin/end-of-day')
        .set('Authorization', `Bearer ${presToken}`)
        .send({ password: 'pres123' })
        .expect(200);

      expect(vz.db.listTracks()).toHaveLength(0);
      expect(vz.db.getLinkByTrack('P1')).toBeUndefined();
      // Voter voted=1 flag remains, audit log remains immutable
      expect(vz.db.getVoter('V1001')?.voted).toBe(1);
      expect(vz.db.listAudit().length).toBeGreaterThan(0);
      expect(vzUrl.startsWith('http')).toBe(true);
    } finally {
      await vz.close();
      await bz.close();
    }
  });

  it('supports booth crash supervised reset without locking out voter + manual fallback co-approval', async () => {
    const { vz, bz } = await startTestCluster();

    try {
      const officerLogin = await request(vz.app)
        .post('/auth/login')
        .send({ user_id: 'officer-1', password: 'pass123' })
        .expect(200);
      const officerToken = officerLogin.body.token as string;

      const presLogin = await request(vz.app)
        .post('/auth/login')
        .send({ user_id: 'presiding-1', password: 'pres123' })
        .expect(200);
      const presToken = presLogin.body.token as string;

      const sessRes = await request(vz.app)
        .post('/sessions')
        .set('Authorization', `Bearer ${officerToken}`)
        .send({ voter_id: 'V1002', track_id: 'P2', camera_id: 'cam-face' })
        .expect(201);
      const sessionId = sessRes.body.session.session_id as string;

      // Officer requests manual fallback; officer cannot self-approve (403)
      await request(vz.app)
        .post(`/sessions/${sessionId}/fallback/request`)
        .set('Authorization', `Bearer ${officerToken}`)
        .send({ reason: 'Sensor unreadable' })
        .expect(200);

      await request(vz.app)
        .post(`/sessions/${sessionId}/fallback/approve`)
        .set('Authorization', `Bearer ${officerToken}`)
        .send({ approved: true })
        .expect(403);

      // Presiding officer approves -> VERIFIED
      await request(vz.app)
        .post(`/sessions/${sessionId}/fallback/approve`)
        .set('Authorization', `Bearer ${presToken}`)
        .send({ approved: true })
        .expect(200);
      expect(vz.db.getTrack('P2')?.state).toBe('VERIFIED');

      // Enter voting area -> INSIDE
      await request(vz.app)
        .post('/dev/simulate/reid')
        .set('Authorization', `Bearer ${officerToken}`)
        .send({
          type: 'reid_sighting',
          event_id: 'reid-p2-entry',
          camera_id: 'cam-entry',
          local_track_id: 1,
          global_track_id: 'P2',
          bbox: [0, 0, 100, 200],
          similarity: 0.9,
          quality: 0.9,
          frame_ref: 'f_p2',
        })
        .expect(200);
      expect(vz.db.getTrack('P2')?.state).toBe('INSIDE');

      // Booth crash -> presiding resets token -> track moves INSIDE -> VERIFIED, voted remains 0
      await request(vz.app)
        .post(`/sessions/${sessionId}/reset-token`)
        .set('Authorization', `Bearer ${presToken}`)
        .expect(200);

      expect(vz.db.getVoter('V1002')?.voted).toBe(0);
      expect(vz.db.getTrack('P2')?.state).toBe('VERIFIED');
    } finally {
      await vz.close();
      await bz.close();
    }
  });

  it('flags checkpoint bypass at VOTING_ENTRY and handles FACE_STATION track disambiguation', async () => {
    const { vz } = await startTestCluster();

    try {
      const officerLogin = await request(vz.app)
        .post('/auth/login')
        .send({ user_id: 'officer-1', password: 'pass123' })
        .expect(200);
      const officerToken = officerLogin.body.token as string;

      // Unverified P9 walks straight into VOTING_ENTRY -> FLAGGED (CHECKPOINT_BYPASS)
      await request(vz.app)
        .post('/dev/simulate/reid')
        .set('Authorization', `Bearer ${officerToken}`)
        .send({
          type: 'reid_sighting',
          event_id: 'reid-bypass-p9',
          camera_id: 'cam-entry',
          local_track_id: 9,
          global_track_id: 'P9',
          bbox: [10, 10, 80, 200],
          similarity: 0.91,
          quality: 0.88,
          frame_ref: 'f_bypass9',
        })
        .expect(200);

      expect(vz.db.getTrack('P9')?.state).toBe('FLAGGED');
      expect(vz.db.listAlerts().some((a) => a.kind === 'CHECKPOINT_BYPASS')).toBe(true);

      // Start session and simulate ambiguous FACE_STATION track candidates -> REVIEW alert + bind-track
      const sessRes = await request(vz.app)
        .post('/sessions')
        .set('Authorization', `Bearer ${officerToken}`)
        .send({ voter_id: 'V1001', track_id: 'P10', camera_id: 'cam-face' })
        .expect(201);
      const sessionId = sessRes.body.session.session_id as string;

      await request(vz.app)
        .post('/dev/simulate/face')
        .set('Authorization', `Bearer ${officerToken}`)
        .send({
          type: 'face_result',
          event_id: 'face-disambig-1',
          session_id: sessionId,
          claimed_voter_id: 'V1001',
          face_score: 0.86,
          liveness: 'pass',
          quality: 0.9,
          track_id: 'P10',
          track_candidates: [
            { track_id: 'P10', area: 2500 },
            { track_id: 'P11', area: 2300 },
          ],
        })
        .expect(200);

      expect(
        vz.db.listAlerts().some((a) => a.kind === 'TRACK_DISAMBIGUATION_REQUIRED'),
      ).toBe(true);

      const bindRes = await request(vz.app)
        .post(`/sessions/${sessionId}/bind-track`)
        .set('Authorization', `Bearer ${officerToken}`)
        .send({ track_id: 'P11' })
        .expect(200);
      expect(bindRes.body.session.track_id).toBe('P11');
      expect(vz.db.getLinkByTrack('P11')?.voter_id).toBe('V1001');
    } finally {
      await vz.close();
    }
  });
});
