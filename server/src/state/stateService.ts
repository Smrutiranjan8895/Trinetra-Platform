import crypto from 'node:crypto';
import type { AlertLevel, TrackState } from '@trinetra/shared';
import type { AlertRow, EventRow, TrackRow, VerificationDatabase } from '../db/verification.js';
import type { AuditService } from '../audit/auditService.js';
import {
  evaluateTrackTransition,
  type TrackMachineContext,
  type TrackMachineEvent,
} from './trackMachine.js';

export interface ApplyTransitionInput {
  eventId: string;
  trackId: string;
  event: TrackMachineEvent;
  cameraId?: string | null;
  actor?: string;
  context?: Partial<TrackMachineContext>;
  evidence?: Array<{ frame_ref?: string; score?: number; camera_id?: string }>;
}

export interface ApplyTransitionOutput {
  duplicate: boolean;
  accepted: boolean;
  track: TrackRow;
  eventRow: EventRow | null;
  alertRow: AlertRow | null;
}

/**
 * Coordinates XState transitions with optimistic locking, idempotent event logging,
 * alert generation, and append-only audit records inside a single SQLite transaction.
 */
export class TrackStateService {
  constructor(
    private readonly db: VerificationDatabase,
    private readonly audit: AuditService,
  ) {}

  applyTransition(input: ApplyTransitionInput): ApplyTransitionOutput {
    const nowMs = Date.now();
    const actor = input.actor ?? 'system';

    return this.db.runInTransaction(() => {
      // Idempotency check
      if (this.db.hasEventId(input.eventId)) {
        const existingTrack = this.db.createTrackIfNotExists(
          input.trackId,
          input.cameraId ?? null,
          nowMs,
        );
        return {
          duplicate: true,
          accepted: false,
          track: existingTrack,
          eventRow: null,
          alertRow: null,
        };
      }

      const track = this.db.createTrackIfNotExists(input.trackId, input.cameraId ?? null, nowMs);
      const link = this.db.getLinkByTrack(input.trackId);
      const linkedVoter = link ? this.db.getVoter(link.voter_id) : undefined;

      const evalCtx: Partial<TrackMachineContext> = {
        ...input.context,
        alreadyVoted: input.context?.alreadyVoted ?? Boolean(linkedVoter?.voted),
      };

      const res = evaluateTrackTransition(track.state, input.event, evalCtx);

      let updatedTrack = track;
      if (res.accepted) {
        const nextRow = this.db.updateTrackStateOptimistic(
          track.track_id,
          track.version,
          res.nextState,
          input.cameraId ?? null,
          nowMs,
        );
        if (!nextRow) {
          throw new Error(`Optimistic lock conflict on track ${track.track_id}`);
        }
        updatedTrack = nextRow;
      }

      const eventRow = this.db.appendEvent(
        input.eventId,
        res.accepted ? 'state_changed' : 'illegal_transition',
        {
          track_id: input.trackId,
          previous_state: res.previousState,
          next_state: res.nextState,
          trigger: input.event.type,
          accepted: res.accepted,
          camera_id: input.cameraId ?? null,
        },
        nowMs,
      );

      let alertRow: AlertRow | null = null;
      if (res.alert) {
        alertRow = this.createAlertRecord(
          res.alert.level,
          res.alert.kind,
          input.trackId,
          nowMs,
          input.evidence ?? [],
        );
      }

      this.audit.log(actor, res.accepted ? `TRANSITION:${input.event.type}` : 'ILLEGAL_TRANSITION', {
        track_id: input.trackId,
        from: res.previousState,
        to: res.nextState,
        accepted: res.accepted,
      });

      return {
        duplicate: false,
        accepted: res.accepted,
        track: updatedTrack,
        eventRow,
        alertRow,
      };
    });
  }

  private createAlertRecord(
    level: AlertLevel,
    kind: string,
    trackId: string | null,
    createdMs: number,
    evidence: Array<{ frame_ref?: string; score?: number; camera_id?: string }>,
  ): AlertRow {
    const alertId = `alt_${crypto.randomUUID()}`;
    return this.db.createAlert(alertId, level, kind, trackId, createdMs, evidence);
  }

  getTrackState(trackId: string): TrackState | null {
    return this.db.getTrack(trackId)?.state ?? null;
  }
}
