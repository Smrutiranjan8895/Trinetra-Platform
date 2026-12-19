import crypto from 'node:crypto';
import type {
  EnrollResult,
  FaceResult,
  FingerprintMethod,
  KioskStep,
  ReidSighting,
} from '@trinetra/shared';
import type { SessionRow, VerificationDatabase } from '../db/verification.js';
import type { AuditService } from '../audit/auditService.js';
import type { TrackStateService } from '../state/stateService.js';
import type { AlertService } from '../alerts/alertService.js';
import type { CameraRegistry } from '../cameras/cameraRegistry.js';
import type { BallotZoneClient } from '../ballotClient/client.js';
import type { FingerprintProvider } from '../fingerprint/provider.js';
import {
  evaluateBiometrics,
  fuseReidReappearance,
  type BiometricThresholds,
} from '../fusion/fusionEngine.js';
import { decryptEmbedding, encryptEmbedding } from '../crypto/aes.js';

export interface SessionBroadcaster {
  onStateChanged: (payload: unknown, eventRow?: { seq: number; event_id: string; server_ts_ms: number }) => void;
  onAlertCreated: (alert: unknown) => void;
  onFusionResult: (payload: unknown) => void;
  onSighting: (payload: unknown) => void;
  onVoterEnrolled?: (payload: { voter_id: string; success: boolean; quality?: number; error?: string }) => void;
  onKioskStep: (step: KioskStep, message: string) => void;
  sendEnrollToWorker: (voterId: string, cameraId: string) => boolean;
  sendFaceScanToWorker: (sessionId: string, voterId: string, cameraId: string) => boolean;
  syncGalleryToWorker?: (templates: Array<{ voter_id: string; embedding: number[] }>) => boolean;
}

const KIOSK_MESSAGES: Record<KioskStep, string> = {
  LOOK_AT_CAMERA: 'Please look directly at the camera.',
  PLACE_FINGER: 'Please place your finger on the scanner.',
  PROCEED_TO_BOOTH: 'Verification complete. Please proceed to your voting booth.',
  THANK_YOU: 'Thank you for voting. You may now exit.',
  TRY_AGAIN: 'Please try again.',
  WAIT_FOR_OFFICER: 'Please wait for a polling officer to assist you.',
  IDLE: 'Welcome. Please wait for the polling officer.',
};

export class SessionService {
  constructor(
    private readonly db: VerificationDatabase,
    private readonly audit: AuditService,
    private readonly stateService: TrackStateService,
    private readonly alerts: AlertService,
    private readonly cameras: CameraRegistry,
    private readonly ballotClient: BallotZoneClient,
    private readonly fpProvider: FingerprintProvider,
    private readonly broadcaster: SessionBroadcaster,
    private readonly thresholds: BiometricThresholds,
    private readonly maxRetries: number,
    private readonly vzKey: string,
    private readonly boothIds: string[],
  ) {}

  startSession(params: {
    voterId: string;
    trackId: string;
    cameraId: string;
    actor: string;
  }): SessionRow {
    const voter = this.db.getVoter(params.voterId);
    if (!voter) {
      throw new Error(`Voter not found: ${params.voterId}`);
    }

    const nowMs = Date.now();
    this.db.createTrackIfNotExists(params.trackId, params.cameraId, nowMs, 'QUEUE');
    this.db.linkTrackToVoter(params.trackId, params.voterId, nowMs);

    const session: SessionRow = {
      session_id: `sess_${crypto.randomUUID()}`,
      voter_id: params.voterId,
      track_id: params.trackId,
      camera_id: params.cameraId,
      face_score: null,
      liveness: null,
      duplicate_score: null,
      fp_passed: null,
      fp_method: null,
      retries_face: 0,
      retries_fp: 0,
      status: 'ACTIVE',
      fallback_reason: null,
      requested_by: null,
      approved_by: null,
      created_ms: nowMs,
      updated_ms: nowMs,
    };

    this.db.createSession(session);
    this.audit.log(params.actor, 'SESSION_STARTED', {
      session_id: session.session_id,
      voter_id: params.voterId,
      track_id: params.trackId,
    });
    this.pushKiosk('LOOK_AT_CAMERA');
    return session;
  }

  triggerFaceScan(sessionId: string, actor: string): { sentToWorker: boolean } {
    const session = this.db.getSession(sessionId);
    if (!session) throw new Error('Session not found');
    const cameraId = session.camera_id ?? 'cam-face';
    this.pushKiosk('LOOK_AT_CAMERA');
    this.audit.log(actor, 'FACE_SCAN_TRIGGERED', { session_id: sessionId, camera_id: cameraId });
    const sent = this.broadcaster.sendFaceScanToWorker(sessionId, session.voter_id, cameraId);
    return { sentToWorker: sent };
  }

  async handleFaceResult(result: FaceResult): Promise<SessionRow | null> {
    const session = this.db.getSession(result.session_id);
    if (!session || session.status !== 'ACTIVE') return null;

    const maxDup = result.duplicate_candidates.reduce((m, c) => Math.max(m, c.score), 0);
    if (result.track_candidates && result.track_candidates.length > 1) {
      const alert = this.alerts.create({
        level: 'REVIEW',
        kind: 'TRACK_DISAMBIGUATION_REQUIRED',
        trackId: result.track_id ?? session.track_id,
      });
      this.broadcaster.onAlertCreated(alert);
    }

    const nextTrackId = result.track_id ?? session.track_id;
    if (nextTrackId) {
      this.db.createTrackIfNotExists(nextTrackId, session.camera_id, Date.now(), 'QUEUE');
      this.db.linkTrackToVoter(nextTrackId, session.voter_id, Date.now());
    }

    const updated = this.db.updateSession(session.session_id, {
      face_score: result.face_score,
      liveness: result.liveness,
      duplicate_score: maxDup,
      track_id: nextTrackId,
      updated_ms: Date.now(),
    })!;

    if (result.liveness === 'fail' || maxDup >= this.thresholds.tDup) {
      return this.evaluateAndApplySession(updated, 'ml-worker');
    }

    if (updated.fp_passed === null) {
      this.pushKiosk('PLACE_FINGER');
      return updated;
    }

    return this.evaluateAndApplySession(updated, 'ml-worker');
  }

  async submitFingerprint(params: {
    sessionId: string;
    passed: boolean;
    method: FingerprintMethod;
    actor: string;
  }): Promise<SessionRow> {
    const session = this.db.getSession(params.sessionId);
    if (!session) throw new Error('Session not found');
    if (session.status !== 'ACTIVE') {
      throw new Error(`Session is not ACTIVE (status=${session.status})`);
    }

    let fpResult = { passed: params.passed, method: params.method };
    if (params.method === 'simulated') {
      fpResult = await this.fpProvider.verify({
        sessionId: params.sessionId,
        passed: params.passed,
      });
    }

    const updated = this.db.updateSession(params.sessionId, {
      fp_passed: fpResult.passed ? 1 : 0,
      fp_method: fpResult.method,
      updated_ms: Date.now(),
    })!;

    this.audit.log(params.actor, 'FINGERPRINT_RECORDED', {
      session_id: params.sessionId,
      passed: fpResult.passed,
      method: fpResult.method,
    });

    if (updated.face_score === null || updated.liveness === null) {
      this.pushKiosk('LOOK_AT_CAMERA');
      return updated;
    }

    return this.evaluateAndApplySession(updated, params.actor);
  }

  retryModality(sessionId: string, modality: 'face' | 'fingerprint', actor: string): SessionRow {
    const session = this.db.getSession(sessionId);
    if (!session) throw new Error('Session not found');

    const nextFaceRetries = modality === 'face' ? session.retries_face + 1 : session.retries_face;
    const nextFpRetries = modality === 'fingerprint' ? session.retries_fp + 1 : session.retries_fp;

    if (nextFaceRetries > this.maxRetries || nextFpRetries > this.maxRetries) {
      const awaiting = this.db.updateSession(sessionId, {
        status: 'AWAITING_FALLBACK',
        updated_ms: Date.now(),
      })!;
      this.pushKiosk('WAIT_FOR_OFFICER');
      return awaiting;
    }

    const updated = this.db.updateSession(sessionId, {
      retries_face: nextFaceRetries,
      retries_fp: nextFpRetries,
      face_score: modality === 'face' ? null : session.face_score,
      liveness: modality === 'face' ? null : session.liveness,
      fp_passed: modality === 'fingerprint' ? null : session.fp_passed,
      fp_method: modality === 'fingerprint' ? null : session.fp_method,
      status: 'ACTIVE',
      updated_ms: Date.now(),
    })!;

    this.audit.log(actor, 'SESSION_RETRY', { session_id: sessionId, modality });
    this.pushKiosk(modality === 'face' ? 'LOOK_AT_CAMERA' : 'PLACE_FINGER');
    return updated;
  }

  requestFallback(sessionId: string, reason: string, actor: string): SessionRow {
    const session = this.db.getSession(sessionId);
    if (!session) throw new Error('Session not found');

    const updated = this.db.updateSession(sessionId, {
      status: 'AWAITING_FALLBACK',
      fallback_reason: reason,
      requested_by: actor,
      updated_ms: Date.now(),
    })!;

    const alert = this.alerts.create({
      level: 'REVIEW',
      kind: 'FALLBACK_APPROVAL_REQUIRED',
      trackId: session.track_id,
    });
    this.broadcaster.onAlertCreated(alert);
    this.audit.log(actor, 'FALLBACK_REQUESTED', { session_id: sessionId, reason });
    this.pushKiosk('WAIT_FOR_OFFICER');
    return updated;
  }

  approveFallback(sessionId: string, approved: boolean, presidingActor: string): SessionRow {
    const session = this.db.getSession(sessionId);
    if (!session) throw new Error('Session not found');
    if (session.status !== 'AWAITING_FALLBACK' && session.status !== 'ACTIVE') {
      throw new Error(`Session cannot be fallback-approved in status ${session.status}`);
    }

    const voter = this.db.getVoter(session.voter_id);
    if (!voter) throw new Error('Voter not found');

    if (!approved) {
      const denied = this.db.updateSession(sessionId, {
        status: 'DENIED',
        approved_by: presidingActor,
        updated_ms: Date.now(),
      })!;
      if (session.track_id) {
        const res = this.stateService.applyTransition({
          eventId: `fallback_deny_${sessionId}`,
          trackId: session.track_id,
          event: { type: 'OFFICER_DENIES' },
          actor: presidingActor,
        });
        this.emitTransitionOutputs(res);
      }
      this.audit.log(presidingActor, 'FALLBACK_REJECTED', { session_id: sessionId });
      this.pushKiosk('WAIT_FOR_OFFICER');
      return denied;
    }

    // Even manual fallback MUST pass the VOTED = TRUE check (PRD §4.1 / TRD §10).
    if (voter.voted === 1) {
      const denied = this.db.updateSession(sessionId, {
        status: 'DENIED',
        approved_by: presidingActor,
        updated_ms: Date.now(),
      })!;
      if (session.track_id) {
        const res = this.stateService.applyTransition({
          eventId: `fallback_voted_${sessionId}`,
          trackId: session.track_id,
          event: { type: 'VOTED_DENY' },
          actor: presidingActor,
        });
        this.emitTransitionOutputs(res);
      }
      this.audit.log(presidingActor, 'FALLBACK_DENIED_ALREADY_VOTED', {
        session_id: sessionId,
        voter_id: voter.voter_id,
      });
      this.pushKiosk('WAIT_FOR_OFFICER');
      return denied;
    }

    const trackId = session.track_id ?? `P_FALLBACK_${session.voter_id}`;
    const nowMs = Date.now();
    this.db.createTrackIfNotExists(trackId, session.camera_id, nowMs, 'QUEUE');
    this.db.linkTrackToVoter(trackId, voter.voter_id, nowMs);

    const res = this.stateService.applyTransition({
      eventId: `fallback_approve_${sessionId}`,
      trackId,
      event: { type: 'FALLBACK_APPROVED', alreadyVoted: false },
      actor: presidingActor,
    });
    this.emitTransitionOutputs(res);

    const completed = this.db.updateSession(sessionId, {
      status: 'COMPLETED',
      approved_by: presidingActor,
      updated_ms: Date.now(),
    })!;
    this.audit.log(presidingActor, 'FALLBACK_APPROVED', {
      session_id: sessionId,
      voter_id: voter.voter_id,
      track_id: trackId,
    });
    this.pushKiosk('PROCEED_TO_BOOTH');
    return completed;
  }

  bindSessionTrack(sessionId: string, trackId: string, actor: string): SessionRow {
    const session = this.db.getSession(sessionId);
    if (!session) throw new Error('Session not found');
    const nowMs = Date.now();
    this.db.createTrackIfNotExists(trackId, session.camera_id, nowMs, 'QUEUE');
    this.db.linkTrackToVoter(trackId, session.voter_id, nowMs);
    const updated = this.db.updateSession(sessionId, {
      track_id: trackId,
      updated_ms: nowMs,
    })!;
    this.audit.log(actor, 'SESSION_TRACK_BOUND', {
      session_id: sessionId,
      voter_id: session.voter_id,
      track_id: trackId,
    });
    return updated;
  }

  private evaluateAndApplySession(session: SessionRow, actor: string): SessionRow {
    const voter = this.db.getVoter(session.voter_id);
    if (!voter) throw new Error('Voter not found');

    const retriesUsed = Math.max(session.retries_face, session.retries_fp);
    const fusion = evaluateBiometrics(
      {
        faceScore: session.face_score ?? 0,
        liveness: (session.liveness as 'pass' | 'fail' | 'uncertain') ?? 'fail',
        fpPassed: session.fp_passed === 1,
        duplicateScore: session.duplicate_score ?? 0,
        alreadyVoted: voter.voted === 1,
        retriesUsed,
        maxRetries: this.maxRetries,
      },
      this.thresholds,
    );

    this.broadcaster.onFusionResult({
      session_id: session.session_id,
      voter_id: session.voter_id,
      track_id: session.track_id,
      bio_outcome: fusion.bioOutcome,
      decision: fusion.decision,
      reason: fusion.reason,
      face_score: session.face_score,
      liveness: session.liveness,
      fp_passed: session.fp_passed === 1,
      fp_method: session.fp_method,
    });

    const trackId = session.track_id ?? `P_${session.voter_id}`;
    this.db.createTrackIfNotExists(trackId, session.camera_id, Date.now(), 'QUEUE');
    this.db.linkTrackToVoter(trackId, voter.voter_id, Date.now());

    if (fusion.decision === 'CLEAR') {
      const currentState = this.stateService.getTrackState(trackId);
      const event =
        currentState === 'EXITED'
          ? ({ type: 'FRESH_VERIFICATION_NOT_VOTED', alreadyVoted: false } as const)
          : ({ type: 'BIOMETRICS_PASS', alreadyVoted: false } as const);

      const res = this.stateService.applyTransition({
        eventId: `bio_pass_${session.session_id}`,
        trackId,
        event,
        cameraId: session.camera_id,
        actor,
      });
      this.emitTransitionOutputs(res);
      this.pushKiosk('PROCEED_TO_BOOTH');
      return this.db.updateSession(session.session_id, {
        status: 'COMPLETED',
        updated_ms: Date.now(),
      })!;
    }

    if (fusion.decision === 'DENY') {
      const res = this.stateService.applyTransition({
        eventId: `bio_voted_deny_${session.session_id}`,
        trackId,
        event: { type: 'VOTED_DENY' },
        cameraId: session.camera_id,
        actor,
      });
      this.emitTransitionOutputs(res);
      this.pushKiosk('WAIT_FOR_OFFICER');
      return this.db.updateSession(session.session_id, {
        status: 'DENIED',
        updated_ms: Date.now(),
      })!;
    }

    if (fusion.decision === 'ALERT') {
      const res = this.stateService.applyTransition({
        eventId: `bio_conflict_${session.session_id}`,
        trackId,
        event: { type: 'CONFLICT' },
        cameraId: session.camera_id,
        actor,
      });
      this.emitTransitionOutputs(res);
      this.pushKiosk('WAIT_FOR_OFFICER');
      return this.db.updateSession(session.session_id, {
        status: 'DENIED',
        updated_ms: Date.now(),
      })!;
    }

    if (fusion.decision === 'FALLBACK') {
      this.pushKiosk('WAIT_FOR_OFFICER');
      return this.db.updateSession(session.session_id, {
        status: 'AWAITING_FALLBACK',
        fallback_reason: fusion.reason,
        updated_ms: Date.now(),
      })!;
    }

    // RETRY
    this.pushKiosk('TRY_AGAIN');
    return session;
  }

  /** Handle an incoming Re-ID sighting according to the camera's configured zone. */
  async handleReidSighting(sighting: ReidSighting): Promise<void> {
    const cam = this.cameras.getCamera(sighting.camera_id);
    const zone = cam?.zone ?? 'UNASSIGNED';
    const nowMs = Date.now();

    const track = this.db.createTrackIfNotExists(
      sighting.global_track_id,
      sighting.camera_id,
      nowMs,
      'QUEUE',
    );

    this.broadcaster.onSighting({
      ...sighting,
      zone,
      state: track.state,
      server_ts_ms: nowMs,
    });

    if (zone === 'UNASSIGNED') return;

    const evidence = [
      {
        frame_ref: sighting.frame_ref,
        score: sighting.similarity,
        camera_id: sighting.camera_id,
      },
    ];

    if (zone === 'VOTING_ENTRY') {
      if (track.state === 'VERIFIED') {
        const res = this.stateService.applyTransition({
          eventId: sighting.event_id,
          trackId: track.track_id,
          event: { type: 'VOTING_ENTRY_SIGHTING' },
          cameraId: sighting.camera_id,
          evidence,
        });
        this.emitTransitionOutputs(res);
        if (res.accepted) {
          await this.armBoothForTrack(track.track_id);
        }
      } else if (track.state === 'QUEUE') {
        const res = this.stateService.applyTransition({
          eventId: sighting.event_id,
          trackId: track.track_id,
          event: { type: 'BYPASS' },
          cameraId: sighting.camera_id,
          evidence,
        });
        this.emitTransitionOutputs(res);
      } else if (track.state === 'VOTED') {
        const res = this.stateService.applyTransition({
          eventId: sighting.event_id,
          trackId: track.track_id,
          event: { type: 'RESIGHTING_AT_VOTING_ENTRY' },
          cameraId: sighting.camera_id,
          evidence,
        });
        this.emitTransitionOutputs(res);
      } else if (track.state === 'EXITED') {
        const link = this.db.getLinkByTrack(track.track_id);
        const voter = link ? this.db.getVoter(link.voter_id) : undefined;
        const fusion = fuseReidReappearance({
          reidSimilarity: sighting.similarity,
          biometricVotedOrDuplicate: Boolean(voter?.voted),
        });
        const res = this.stateService.applyTransition({
          eventId: sighting.event_id,
          trackId: track.track_id,
          event: {
            type: 'RESIGHTING_IN_QUEUE_OR_VOTING',
            biometricAgrees: fusion.decision === 'ALERT',
          },
          cameraId: sighting.camera_id,
          evidence,
        });
        this.emitTransitionOutputs(res);
      }
      return;
    }

    if (zone === 'EXIT') {
      if (track.state === 'VOTED') {
        const res = this.stateService.applyTransition({
          eventId: sighting.event_id,
          trackId: track.track_id,
          event: { type: 'EXIT_SIGHTING' },
          cameraId: sighting.camera_id,
          evidence,
        });
        this.emitTransitionOutputs(res);
        if (res.accepted) {
          this.pushKiosk('THANK_YOU');
        }
      } else if (track.state === 'VERIFIED') {
        const link = this.db.getLinkByTrack(track.track_id);
        const assignment = link ? this.db.getBoothAssignmentByVoter(link.voter_id) : undefined;
        if (assignment && assignment.status === 'ARMED') {
          await this.ballotClient.revokeToken(assignment.booth_id);
          this.db.upsertBoothAssignment(assignment.booth_id, assignment.voter_id, 'RESET');
        }
        const res = this.stateService.applyTransition({
          eventId: sighting.event_id,
          trackId: track.track_id,
          event: { type: 'EXIT_SIGHTING_UNVOTED' },
          cameraId: sighting.camera_id,
          evidence,
        });
        this.emitTransitionOutputs(res);
      }
      return;
    }

    // ENTRY, QUEUE, PRE_VERIFICATION, FACE_STATION
    if (track.state === 'EXITED') {
      const link = this.db.getLinkByTrack(track.track_id);
      const voter = link ? this.db.getVoter(link.voter_id) : undefined;
      const fusion = fuseReidReappearance({
        reidSimilarity: sighting.similarity,
        biometricVotedOrDuplicate: Boolean(voter?.voted),
      });
      const res = this.stateService.applyTransition({
        eventId: sighting.event_id,
        trackId: track.track_id,
        event: {
          type: 'RESIGHTING_IN_QUEUE_OR_VOTING',
          biometricAgrees: fusion.decision === 'ALERT',
        },
        cameraId: sighting.camera_id,
        evidence,
      });
      this.emitTransitionOutputs(res);
    }
  }

  private async armBoothForTrack(trackId: string): Promise<string | null> {
    const link = this.db.getLinkByTrack(trackId);
    if (!link) return null;

    const existing = this.db.getBoothAssignmentByVoter(link.voter_id);
    const boothId =
      existing && existing.status !== 'CAST'
        ? existing.booth_id
        : this.db.findFreeBooth(this.boothIds);
    if (!boothId) {
      const alert = this.alerts.create({
        level: 'INFO',
        kind: 'NO_FREE_BOOTH',
        trackId,
      });
      this.broadcaster.onAlertCreated(alert);
      return null;
    }

    const rawToken = crypto.randomBytes(32).toString('hex');
    this.db.upsertBoothAssignment(boothId, link.voter_id, 'ARMED');
    await this.ballotClient.issueToken(boothId, rawToken);
    this.audit.log('system', 'BOOTH_ARMED', { booth_id: boothId, voter_id: link.voter_id });
    return boothId;
  }

  /** Apply batched content-free ballot cast updates (booth_id only). */
  applyCastBatch(batchId: string, boothIds: string[]): { applied: number; duplicate: boolean } {
    const isNew = this.db.recordCastBatchIfNew(batchId, Date.now());
    if (!isNew) {
      return { applied: 0, duplicate: true };
    }

    let applied = 0;
    for (const boothId of boothIds) {
      const assignment = this.db.getBoothAssignment(boothId);
      if (!assignment || assignment.status === 'CAST') continue;

      this.db.markVoterVoted(assignment.voter_id);
      this.db.upsertBoothAssignment(boothId, assignment.voter_id, 'CAST');
      applied += 1;

      const link = this.db.getLinkByVoter(assignment.voter_id);
      if (link) {
        const res = this.stateService.applyTransition({
          eventId: `cast_${batchId}_${boothId}`,
          trackId: link.track_id,
          event: { type: 'CAST_BATCH_APPLIED' },
          actor: 'ballot-batch',
        });
        this.emitTransitionOutputs(res);
      }
      this.audit.log('ballot-batch', 'VOTED_APPLIED', {
        booth_id: boothId,
        voter_id: assignment.voter_id,
      });
    }

    return { applied, duplicate: false };
  }

  handleTokenExpired(boothId: string): void {
    const assignment = this.db.getBoothAssignment(boothId);
    if (!assignment || assignment.status !== 'ARMED') return;
    this.db.upsertBoothAssignment(boothId, assignment.voter_id, 'RESET');
    const link = this.db.getLinkByVoter(assignment.voter_id);
    const alert = this.alerts.create({
      level: 'INFO',
      kind: 'BOOTH_TOKEN_EXPIRED',
      trackId: link?.track_id ?? null,
    });
    this.broadcaster.onAlertCreated(alert);
    this.audit.log('system', 'BOOTH_TOKEN_EXPIRED', { booth_id: boothId });
  }

  async resetBoothToken(sessionId: string, presidingActor: string): Promise<{ booth_id: string }> {
    const session = this.db.getSession(sessionId);
    if (!session) throw new Error('Session not found');

    const voter = this.db.getVoter(session.voter_id);
    if (!voter || voter.voted === 1) {
      throw new Error('Cannot reset token: voter not found or already voted');
    }

    const assignment = this.db.getBoothAssignmentByVoter(session.voter_id);
    const boothId = assignment?.booth_id ?? this.db.findFreeBooth(this.boothIds);
    if (!boothId) throw new Error('No booth available for token reset');

    const trackId = session.track_id;
    if (trackId && this.stateService.getTrackState(trackId) === 'INSIDE') {
      const res = this.stateService.applyTransition({
        eventId: `reset_${sessionId}_${Date.now()}`,
        trackId,
        event: { type: 'SUPERVISED_RESET' },
        actor: presidingActor,
      });
      this.emitTransitionOutputs(res);
    }

    await this.ballotClient.revokeToken(boothId);
    const freshToken = crypto.randomBytes(32).toString('hex');
    this.db.upsertBoothAssignment(boothId, session.voter_id, 'ARMED');
    await this.ballotClient.issueToken(boothId, freshToken);

    this.audit.log(presidingActor, 'SUPERVISED_TOKEN_RESET', {
      session_id: sessionId,
      booth_id: boothId,
      voter_id: session.voter_id,
    });
    this.pushKiosk('PROCEED_TO_BOOTH');
    return { booth_id: boothId };
  }

  handleEnrollResult(result: EnrollResult): void {
    if (!result.success || !result.embedding) {
      const alert = this.alerts.create({
        level: 'INFO',
        kind: 'ENROLLMENT_FAILED',
      });
      this.broadcaster.onAlertCreated(alert);
      this.broadcaster.onVoterEnrolled?.({
        voter_id: result.voter_id,
        success: false,
        error: result.error,
      });
      return;
    }
    const enc = encryptEmbedding(result.embedding, this.vzKey);
    this.db.updateVoterFaceTemplate(result.voter_id, enc);
    this.audit.log('ml-worker', 'VOTER_FACE_ENROLLED', {
      voter_id: result.voter_id,
      quality: result.quality ?? null,
    });
    this.broadcaster.onVoterEnrolled?.({
      voter_id: result.voter_id,
      success: true,
      quality: result.quality,
    });
    this.pushFullFaceGalleryToWorker();
  }

  pushFullFaceGalleryToWorker(): void {
    if (!this.broadcaster.syncGalleryToWorker) return;
    const rows = this.db.listEnrolledFaceTemplates();
    const templates = rows.map((r) => ({
      voter_id: r.voter_id,
      embedding: decryptEmbedding(r.face_template_enc, this.vzKey),
    }));
    this.broadcaster.syncGalleryToWorker(templates);
  }

  clearOrDenyFlaggedTrack(
    trackId: string,
    action: 'clear' | 'deny',
    actor: string,
  ): ReturnType<TrackStateService['applyTransition']> {
    const res = this.stateService.applyTransition({
      eventId: `flagged_${action}_${trackId}_${Date.now()}`,
      trackId,
      event: action === 'clear' ? { type: 'OFFICER_CLEARS' } : { type: 'OFFICER_DENIES' },
      actor,
    });
    this.emitTransitionOutputs(res);
    return res;
  }

  private emitTransitionOutputs(res: ReturnType<TrackStateService['applyTransition']>): void {
    if (res.eventRow) {
      this.broadcaster.onStateChanged(JSON.parse(res.eventRow.payload), res.eventRow);
    }
    if (res.alertRow) {
      this.broadcaster.onAlertCreated(res.alertRow);
    }
  }

  private pushKiosk(step: KioskStep): void {
    this.broadcaster.onKioskStep(step, KIOSK_MESSAGES[step]);
  }
}
