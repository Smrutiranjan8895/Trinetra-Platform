import crypto from 'node:crypto';
import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import {
  CameraSourceSchema,
  CameraStatusSchema,
  CameraZoneSchema,
  CastBatchCallbackSchema,
  FaceResultSchema,
  FingerprintMethodSchema,
  ReidSightingSchema,
  TokenExpiredCallbackSchema,
} from '@trinetra/shared';
import type { VerificationDatabase } from '../db/verification.js';
import {
  authenticateOfficer,
  createLoginLimiter,
  requireAuth,
  requireRole,
  signJwt,
  verifyJwt,
  verifyPassword,
} from '../auth/authService.js';
import type { AuditService } from '../audit/auditService.js';
import type { AlertService } from '../alerts/alertService.js';
import type { CameraRegistry } from '../cameras/cameraRegistry.js';
import type { SessionService } from '../sessions/sessionService.js';
import type { WebAuthnService } from '../fingerprint/webauthn.js';
import type { VerificationWsHub } from '../ws/hub.js';

function paramStr(val: string | string[] | undefined): string {
  return Array.isArray(val) ? (val[0] ?? '') : (val ?? '');
}

function timingSafeSecretEquals(provided: string | undefined, expected: string): boolean {
  if (!provided) return false;
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export interface ApiRouterDeps {
  db: VerificationDatabase;
  audit: AuditService;
  alerts: AlertService;
  cameras: CameraRegistry;
  sessions: SessionService;
  webauthn: WebAuthnService;
  wsHub: VerificationWsHub;
  jwtSecret: string;
  serviceSecret: string;
  enableLoginRateLimit: boolean;
  enableDevSimulator: boolean;
}

export function createApiRouter(deps: ApiRouterDeps): Router {
  const router = Router();
  const auth = requireAuth(deps.jwtSecret);
  const officerOrPresiding = requireRole(['polling_officer', 'presiding_officer']);
  const presidingOnly = requireRole(['presiding_officer']);
  const loginLimiter = createLoginLimiter(deps.enableLoginRateLimit);

  // --- Auth ---
  const LoginSchema = z.object({
    user_id: z.string().min(1),
    password: z.string().min(1),
  });

  router.post('/auth/login', loginLimiter, async (req, res) => {
    const parsed = LoginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid login payload', issues: parsed.error.issues });
      return;
    }
    const payload = await authenticateOfficer(deps.db, parsed.data.user_id, parsed.data.password);
    if (!payload) {
      res.status(401).json({ error: 'Invalid credentials' });
      return;
    }
    const token = signJwt(payload, deps.jwtSecret);
    deps.audit.log(payload.sub, 'LOGIN', { role: payload.role });
    res.status(200).json({ token, user_id: payload.sub, role: payload.role });
  });

  // --- Voters ---
  router.get('/voters', auth, officerOrPresiding, (_req, res) => {
    res.status(200).json({ voters: deps.db.listVoters() });
  });

  router.get('/voters/:id', auth, officerOrPresiding, (req, res) => {
    const voter = deps.db.getVoter(paramStr(req.params.id));
    if (!voter) {
      res.status(404).json({ error: 'Voter not found' });
      return;
    }
    res.status(200).json({
      voter_id: voter.voter_id,
      full_name: voter.full_name,
      voted: voter.voted === 1,
      has_face_template: voter.face_template_enc !== null,
      has_webauthn: voter.webauthn_cred_id !== null,
      version: voter.version,
    });
  });

  const EnrollVoterBodySchema = z.object({
    voter_id: z.string().min(1),
    full_name: z.string().min(1),
    camera_id: z.string().min(1).default('cam-face'),
  });

  router.post('/voters/enroll', auth, officerOrPresiding, (req, res) => {
    const parsed = EnrollVoterBodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid enroll request', issues: parsed.error.issues });
      return;
    }
    deps.db.upsertVoter(parsed.data.voter_id, parsed.data.full_name);
    const sent = deps.wsHub.sendToWorker({
      type: 'enroll_voter',
      voter_id: parsed.data.voter_id,
      camera_id: parsed.data.camera_id,
      frames_required: 5,
    });
    deps.audit.log(req.authUser!.sub, 'VOTER_ENROLL_REQUESTED', parsed.data);
    res.status(200).json({ ok: true, voter_id: parsed.data.voter_id, sent_to_worker: sent });
  });

  // --- Tracks & State Overview ---
  router.get('/tracks', auth, officerOrPresiding, (_req, res) => {
    const tracks = deps.db.listTracks().map((t) => ({
      track_id: t.track_id,
      state: t.state,
      last_camera_id: t.last_camera_id,
      last_seen_ms: t.last_seen_ms,
      version: t.version,
    }));
    res.status(200).json({ tracks });
  });

  const FlagActionSchema = z.object({
    action: z.enum(['clear', 'deny']),
  });

  router.post('/tracks/:id/resolve', auth, officerOrPresiding, (req, res) => {
    const parsed = FlagActionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid action', issues: parsed.error.issues });
      return;
    }
    const result = deps.sessions.clearOrDenyFlaggedTrack(
      paramStr(req.params.id),
      parsed.data.action,
      req.authUser!.sub,
    );
    res.status(200).json({ ok: result.accepted, track: result.track });
  });

  // --- Sessions ---
  router.get('/sessions', auth, officerOrPresiding, (_req, res) => {
    res.status(200).json({ sessions: deps.db.listSessions() });
  });

  router.get('/booths', auth, officerOrPresiding, (_req, res) => {
    res.status(200).json({ booths: deps.db.listBoothAssignments() });
  });

  const StartSessionSchema = z.object({
    voter_id: z.string().min(1),
    track_id: z.string().min(1),
    camera_id: z.string().min(1).default('cam-face'),
  });

  router.post('/sessions', auth, officerOrPresiding, (req, res) => {
    const parsed = StartSessionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid session request', issues: parsed.error.issues });
      return;
    }
    try {
      const session = deps.sessions.startSession({
        voterId: parsed.data.voter_id,
        trackId: parsed.data.track_id,
        cameraId: parsed.data.camera_id,
        actor: req.authUser!.sub,
      });
      res.status(201).json({ session });
    } catch (err) {
      res.status(404).json({ error: (err as Error).message });
    }
  });

  router.post('/sessions/:id/face-scan', auth, officerOrPresiding, (req, res) => {
    try {
      const result = deps.sessions.triggerFaceScan(paramStr(req.params.id), req.authUser!.sub);
      res.status(200).json({ ok: true, sent_to_worker: result.sentToWorker });
    } catch (err) {
      res.status(404).json({ error: (err as Error).message });
    }
  });

  const FingerprintBodySchema = z.object({
    passed: z.boolean(),
    method: FingerprintMethodSchema.default('simulated'),
  });

  router.post('/sessions/:id/fingerprint', auth, officerOrPresiding, async (req, res) => {
    const parsed = FingerprintBodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid fingerprint body', issues: parsed.error.issues });
      return;
    }
    try {
      const session = await deps.sessions.submitFingerprint({
        sessionId: paramStr(req.params.id),
        passed: parsed.data.passed,
        method: parsed.data.method,
        actor: req.authUser!.sub,
      });
      res.status(200).json({ session });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  const RetryBodySchema = z.object({
    modality: z.enum(['face', 'fingerprint']),
  });

  router.post('/sessions/:id/retry', auth, officerOrPresiding, (req, res) => {
    const parsed = RetryBodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid retry body', issues: parsed.error.issues });
      return;
    }
    try {
      const session = deps.sessions.retryModality(
        paramStr(req.params.id),
        parsed.data.modality,
        req.authUser!.sub,
      );
      res.status(200).json({ session });
    } catch (err) {
      res.status(404).json({ error: (err as Error).message });
    }
  });

  const FallbackReqSchema = z.object({
    reason: z.string().min(3),
  });

  router.post('/sessions/:id/fallback/request', auth, officerOrPresiding, (req, res) => {
    const parsed = FallbackReqSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid fallback request', issues: parsed.error.issues });
      return;
    }
    try {
      const session = deps.sessions.requestFallback(
        paramStr(req.params.id),
        parsed.data.reason,
        req.authUser!.sub,
      );
      res.status(200).json({ session });
    } catch (err) {
      res.status(404).json({ error: (err as Error).message });
    }
  });

  const FallbackApproveSchema = z.object({
    approved: z.boolean(),
  });

  router.post('/sessions/:id/fallback/approve', auth, presidingOnly, (req, res) => {
    const parsed = FallbackApproveSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid approval body', issues: parsed.error.issues });
      return;
    }
    try {
      const session = deps.sessions.approveFallback(
        paramStr(req.params.id),
        parsed.data.approved,
        req.authUser!.sub,
      );
      res.status(200).json({ session });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  router.post('/sessions/:id/reset-token', auth, presidingOnly, async (req, res) => {
    try {
      const result = await deps.sessions.resetBoothToken(paramStr(req.params.id), req.authUser!.sub);
      res.status(200).json({ ok: true, ...result });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  const BindTrackSchema = z.object({
    track_id: z.string().min(1),
  });

  router.post('/sessions/:id/bind-track', auth, officerOrPresiding, (req, res) => {
    const parsed = BindTrackSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid track_id', issues: parsed.error.issues });
      return;
    }
    try {
      const session = deps.sessions.bindSessionTrack(
        paramStr(req.params.id),
        parsed.data.track_id,
        req.authUser!.sub,
      );
      res.status(200).json({ session });
    } catch (err) {
      res.status(404).json({ error: (err as Error).message });
    }
  });

  // --- WebAuthn Passkey Fingerprint Ceremony (TRD §7.1 / PRD §7.1 B4-B7) ---
  const WebAuthnRegOptionsSchema = z.object({
    voter_id: z.string().min(1),
  });

  router.post('/webauthn/register/options', auth, officerOrPresiding, async (req, res) => {
    const parsed = WebAuthnRegOptionsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid registration options request', issues: parsed.error.issues });
      return;
    }
    try {
      const options = await deps.webauthn.createRegistrationOptions(parsed.data.voter_id);
      res.status(200).json({ options });
    } catch (err) {
      res.status(404).json({ error: (err as Error).message });
    }
  });

  const WebAuthnRegVerifySchema = z.object({
    voter_id: z.string().min(1),
    response: z.record(z.string(), z.unknown()),
  });

  router.post('/webauthn/register/verify', auth, officerOrPresiding, async (req, res) => {
    const parsed = WebAuthnRegVerifySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid registration response', issues: parsed.error.issues });
      return;
    }
    try {
      const result = await deps.webauthn.verifyRegistration(
        parsed.data.voter_id,
        parsed.data.response as unknown as Parameters<typeof deps.webauthn.verifyRegistration>[1],
        req.authUser!.sub,
      );
      res.status(result.verified ? 200 : 400).json(result);
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  const WebAuthnAuthOptionsSchema = z.object({
    session_id: z.string().min(1),
  });

  router.post('/webauthn/auth/options', auth, officerOrPresiding, async (req, res) => {
    const parsed = WebAuthnAuthOptionsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid authentication options request', issues: parsed.error.issues });
      return;
    }
    try {
      const options = await deps.webauthn.createAuthenticationOptions(parsed.data.session_id);
      res.status(200).json({ options });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  const WebAuthnAuthVerifySchema = z.object({
    session_id: z.string().min(1),
    response: z.record(z.string(), z.unknown()),
  });

  router.post('/webauthn/auth/verify', auth, officerOrPresiding, async (req, res) => {
    const parsed = WebAuthnAuthVerifySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid authentication response', issues: parsed.error.issues });
      return;
    }
    try {
      const result = await deps.webauthn.verifyAuthentication(
        parsed.data.session_id,
        parsed.data.response as unknown as Parameters<typeof deps.webauthn.verifyAuthentication>[1],
        req.authUser!.sub,
      );
      res.status(200).json(result);
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  // --- Cameras ---
  router.get('/cameras', auth, officerOrPresiding, (_req, res) => {
    res.status(200).json({
      cameras: deps.cameras.listCameras(),
      pending_pairings: deps.cameras.listPendingPairings(),
    });
  });

  const PairRequestSchema = z.object({
    label: z.string().min(1).default('Browser Camera'),
    source: CameraSourceSchema.default('browser'),
  });

  router.post('/cameras/pair', (req, res) => {
    const parsed = PairRequestSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid pairing request', issues: parsed.error.issues });
      return;
    }
    const pending = deps.cameras.requestPairing(parsed.data.label, parsed.data.source);
    res.status(201).json(pending);
  });

  const PairApproveSchema = z.object({
    camera_id: z.string().min(1),
    zone: CameraZoneSchema,
  });

  router.post('/cameras/pair/:code/approve', auth, presidingOnly, (req, res) => {
    const parsed = PairApproveSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid approve payload', issues: parsed.error.issues });
      return;
    }
    const code = paramStr(req.params.code);
    const cam = deps.cameras.approvePairing(
      code,
      parsed.data.camera_id,
      parsed.data.zone,
      req.authUser!.sub,
    );
    if (!cam) {
      res.status(404).json({ error: 'Pairing code not found or expired' });
      return;
    }
    deps.wsHub.notifyCameraPaired(code, cam);
    deps.wsHub.pushCameraConfig({
      type: 'camera_config',
      camera_id: cam.camera_id,
      zone: cam.zone,
      status: cam.status,
      fps: 4,
    });
    deps.wsHub.broadcastAdmin('camera_status', cam);
    res.status(200).json({ camera: cam });
  });

  const PatchCameraSchema = z.object({
    source: CameraSourceSchema.optional(),
    zone: CameraZoneSchema.optional(),
    status: CameraStatusSchema.optional(),
  });

  router.patch('/cameras/:id', auth, presidingOnly, (req, res) => {
    const parsed = PatchCameraSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid camera update', issues: parsed.error.issues });
      return;
    }
    const camId = paramStr(req.params.id);
    const existing = deps.cameras.getCamera(camId);
    const cam = deps.cameras.upsertCamera(
      camId,
      parsed.data.source ?? existing?.source ?? 'browser',
      parsed.data.zone ?? existing?.zone ?? 'UNASSIGNED',
      parsed.data.status ?? existing?.status ?? 'online',
      req.authUser!.sub,
    );
    deps.wsHub.pushCameraConfig({
      type: 'camera_config',
      camera_id: cam.camera_id,
      zone: cam.zone,
      status: cam.status,
      fps: 4,
    });
    deps.wsHub.broadcastAdmin('camera_status', cam);
    res.status(200).json({ camera: cam });
  });

  // --- Alerts ---
  router.get('/alerts', auth, officerOrPresiding, (_req, res) => {
    res.status(200).json({ alerts: deps.alerts.list() });
  });

  for (const [action, status] of [
    ['ack', 'ACKED'],
    ['resolve', 'RESOLVED'],
    ['escalate', 'ESCALATED'],
  ] as const) {
    router.post(`/alerts/:id/${action}`, auth, officerOrPresiding, (req, res) => {
      if (action === 'resolve' && req.authUser!.role !== 'presiding_officer') {
        res.status(403).json({ error: 'Only presiding officer may resolve alerts' });
        return;
      }
      const updated = deps.alerts.updateStatus(paramStr(req.params.id), status, req.authUser!.sub);
      if (!updated) {
        res.status(404).json({ error: 'Alert not found' });
        return;
      }
      deps.wsHub.broadcastAdmin('alert_updated', updated);
      res.status(200).json({ alert: updated });
    });
  }

  // --- Events & Audit ---
  router.get('/events', auth, officerOrPresiding, (req, res) => {
    const after = Number(req.query.after ?? 0);
    if (!Number.isFinite(after) || after < 0) {
      res.status(400).json({ error: 'Invalid after seq' });
      return;
    }
    res.status(200).json({ events: deps.db.getEventsAfter(after) });
  });

  router.get('/audit', auth, presidingOnly, (req, res) => {
    const rows = deps.audit.list(500);
    if (req.query.format === 'csv') {
      res.setHeader('content-type', 'text/csv; charset=utf-8');
      res.status(200).send(deps.audit.toCsv(rows));
      return;
    }
    res.status(200).json({ audit: rows });
  });

  // --- MJPEG Live Stream (accepts Bearer header or ?token= for <img> tags) ---
  router.get('/video/:camera_id', (req, res) => {
    const authHeader = req.header('authorization');
    const queryToken = typeof req.query.token === 'string' ? req.query.token : undefined;
    const rawToken = authHeader?.startsWith('Bearer ')
      ? authHeader.slice('Bearer '.length).trim()
      : queryToken;
    if (!rawToken) {
      res.status(401).json({ error: 'Missing token' });
      return;
    }
    try {
      verifyJwt(rawToken, deps.jwtSecret);
    } catch {
      res.status(401).json({ error: 'Invalid token' });
      return;
    }

    res.writeHead(200, {
      'Content-Type': 'multipart/x-mixed-replace; boundary=frame',
      'Cache-Control': 'no-cache, no-store, must-revalidate',
      'Cross-Origin-Resource-Policy': 'cross-origin',
      Connection: 'keep-alive',
    });

    const unsub = deps.wsHub.subscribeMjpeg(paramStr(req.params.camera_id), (jpeg) => {
      res.write(`--frame\r\nContent-Type: image/jpeg\r\nContent-Length: ${jpeg.length}\r\n\r\n`);
      res.write(jpeg);
      res.write('\r\n');
    });

    req.on('close', () => {
      unsub();
    });
  });

  // --- End-of-Day Wipe (requires presiding re-authentication) ---
  const EndOfDaySchema = z.object({
    password: z.string().min(1),
  });

  router.post('/admin/end-of-day', auth, presidingOnly, async (req, res) => {
    const parsed = EndOfDaySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Presiding officer password required' });
      return;
    }
    const user = deps.db.getUser(req.authUser!.sub);
    if (!user || !(await verifyPassword(parsed.data.password, user.password_hash))) {
      res.status(403).json({ error: 'Re-authentication failed' });
      return;
    }
    deps.db.wipeEndOfDay();
    deps.wsHub.sendToWorker({ type: 'reset_gallery' });
    deps.audit.log(req.authUser!.sub, 'END_OF_DAY_WIPE', { status: 'completed' });
    res.status(200).json({ ok: true, message: 'Temporary identity links and embeddings wiped.' });
  });

  // --- Internal Cross-Zone Callbacks from Ballot Service (:4001) ---
  const requireServiceSecret = (req: Request, res: Response, next: NextFunction): void => {
    if (!timingSafeSecretEquals(req.header('x-service-secret'), deps.serviceSecret)) {
      res.status(403).json({ error: 'Invalid service secret' });
      return;
    }
    next();
  };

  router.post('/internal/cast-batch', requireServiceSecret, (req, res) => {
    const parsed = CastBatchCallbackSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid cast-batch payload', issues: parsed.error.issues });
      return;
    }
    const result = deps.sessions.applyCastBatch(parsed.data.batch_id, parsed.data.booth_ids);
    res.status(200).json({ ok: true, ...result });
  });

  router.post('/internal/token-expired', requireServiceSecret, (req, res) => {
    const parsed = TokenExpiredCallbackSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid token-expired payload', issues: parsed.error.issues });
      return;
    }
    deps.sessions.handleTokenExpired(parsed.data.booth_id);
    res.status(200).json({ ok: true });
  });

  // --- Dev / Fake-Event ML Simulator ---
  if (deps.enableDevSimulator) {
    router.post('/dev/simulate/reid', auth, officerOrPresiding, async (req, res) => {
      const parsed = ReidSightingSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid simulated reid payload', issues: parsed.error.issues });
        return;
      }
      await deps.sessions.handleReidSighting(parsed.data);
      res.status(200).json({ ok: true });
    });

    router.post('/dev/simulate/face', auth, officerOrPresiding, async (req, res) => {
      const parsed = FaceResultSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid simulated face payload', issues: parsed.error.issues });
        return;
      }
      const session = await deps.sessions.handleFaceResult(parsed.data);
      res.status(200).json({ ok: true, session });
    });
  }

  return router;
}
