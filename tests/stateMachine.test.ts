import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { TrackStateSchema, type TrackState } from '../shared/src/index.js';
import { VerificationDatabase } from '../server/src/db/verification.js';
import { AuditService } from '../server/src/audit/auditService.js';
import {
  evaluateTrackTransition,
  type TrackMachineEvent,
} from '../server/src/state/trackMachine.js';
import { TrackStateService } from '../server/src/state/stateService.js';

describe('PRD §5.1 Transition Table & XState v5 Machine', () => {
  it('row 1: QUEUE + BIOMETRICS_PASS (not voted) -> VERIFIED (no alert)', () => {
    const res = evaluateTrackTransition('QUEUE', { type: 'BIOMETRICS_PASS', alreadyVoted: false });
    expect(res.accepted).toBe(true);
    expect(res.nextState).toBe('VERIFIED');
    expect(res.alert).toBeNull();
  });

  it('row 2: QUEUE + FALLBACK_APPROVED (not voted) -> VERIFIED (logged override)', () => {
    const res = evaluateTrackTransition('QUEUE', { type: 'FALLBACK_APPROVED', alreadyVoted: false });
    expect(res.accepted).toBe(true);
    expect(res.nextState).toBe('VERIFIED');
    expect(res.alert?.kind).toBe('FALLBACK_OVERRIDE');
  });

  it('row 3: QUEUE + VOTED_DENY -> FLAGGED (definitive alert)', () => {
    const res = evaluateTrackTransition('QUEUE', { type: 'VOTED_DENY' });
    expect(res.accepted).toBe(true);
    expect(res.nextState).toBe('FLAGGED');
    expect(res.alert).toEqual({ level: 'ALERT', kind: 'ALREADY_VOTED_DENY' });
  });

  it('row 4: QUEUE + CONFLICT -> FLAGGED (high-confidence alert)', () => {
    const res = evaluateTrackTransition('QUEUE', { type: 'CONFLICT' });
    expect(res.accepted).toBe(true);
    expect(res.nextState).toBe('FLAGGED');
    expect(res.alert).toEqual({ level: 'ALERT', kind: 'IDENTITY_CONFLICT' });
  });

  it('row 5: VERIFIED + VOTING_ENTRY_SIGHTING -> INSIDE (no alert)', () => {
    const res = evaluateTrackTransition('VERIFIED', { type: 'VOTING_ENTRY_SIGHTING' });
    expect(res.accepted).toBe(true);
    expect(res.nextState).toBe('INSIDE');
    expect(res.alert).toBeNull();
  });

  it('row 6: VERIFIED + EXIT_SIGHTING_UNVOTED -> EXITED (info alert)', () => {
    const res = evaluateTrackTransition('VERIFIED', { type: 'EXIT_SIGHTING_UNVOTED' });
    expect(res.accepted).toBe(true);
    expect(res.nextState).toBe('EXITED');
    expect(res.alert).toEqual({ level: 'INFO', kind: 'EXITED_WITHOUT_VOTING' });
  });

  it('row 7: QUEUE + BYPASS -> FLAGGED (bypass alert)', () => {
    const res = evaluateTrackTransition('QUEUE', { type: 'BYPASS' });
    expect(res.accepted).toBe(true);
    expect(res.nextState).toBe('FLAGGED');
    expect(res.alert).toEqual({ level: 'ALERT', kind: 'CHECKPOINT_BYPASS' });
  });

  it('row 8: INSIDE + CAST_BATCH_APPLIED -> VOTED (no alert)', () => {
    const res = evaluateTrackTransition('INSIDE', { type: 'CAST_BATCH_APPLIED' });
    expect(res.accepted).toBe(true);
    expect(res.nextState).toBe('VOTED');
    expect(res.alert).toBeNull();
  });

  it('row 9: INSIDE + SUPERVISED_RESET -> VERIFIED (info supervised alert)', () => {
    const res = evaluateTrackTransition('INSIDE', { type: 'SUPERVISED_RESET' });
    expect(res.accepted).toBe(true);
    expect(res.nextState).toBe('VERIFIED');
    expect(res.alert).toEqual({ level: 'INFO', kind: 'SUPERVISED_TOKEN_RESET' });
  });

  it('row 10: VOTED + EXIT_SIGHTING -> EXITED (no alert)', () => {
    const res = evaluateTrackTransition('VOTED', { type: 'EXIT_SIGHTING' });
    expect(res.accepted).toBe(true);
    expect(res.nextState).toBe('EXITED');
    expect(res.alert).toBeNull();
  });

  it('row 11: VOTED + RESIGHTING_AT_VOTING_ENTRY -> FLAGGED (alert)', () => {
    const res = evaluateTrackTransition('VOTED', { type: 'RESIGHTING_AT_VOTING_ENTRY' });
    expect(res.accepted).toBe(true);
    expect(res.nextState).toBe('FLAGGED');
    expect(res.alert).toEqual({ level: 'ALERT', kind: 'VOTED_REENTRY_ATTEMPT' });
  });

  it('row 12a: EXITED + RESIGHTING_IN_QUEUE_OR_VOTING (Re-ID alone) -> FLAGGED (REVIEW)', () => {
    const res = evaluateTrackTransition('EXITED', {
      type: 'RESIGHTING_IN_QUEUE_OR_VOTING',
      biometricAgrees: false,
    });
    expect(res.accepted).toBe(true);
    expect(res.nextState).toBe('FLAGGED');
    expect(res.alert?.level).toBe('REVIEW');
  });

  it('row 12b: EXITED + RESIGHTING_IN_QUEUE_OR_VOTING (biometric agrees) -> FLAGGED (ALERT)', () => {
    const res = evaluateTrackTransition('EXITED', {
      type: 'RESIGHTING_IN_QUEUE_OR_VOTING',
      biometricAgrees: true,
    });
    expect(res.accepted).toBe(true);
    expect(res.nextState).toBe('FLAGGED');
    expect(res.alert?.level).toBe('ALERT');
  });

  it('row 12c: EXITED + FRESH_VERIFICATION_NOT_VOTED -> VERIFIED', () => {
    const res = evaluateTrackTransition('EXITED', {
      type: 'FRESH_VERIFICATION_NOT_VOTED',
      alreadyVoted: false,
    });
    expect(res.accepted).toBe(true);
    expect(res.nextState).toBe('VERIFIED');
  });

  it('row 13: unlisted transitions leave state unchanged and raise ILLEGAL_TRANSITION alert', () => {
    const res = evaluateTrackTransition('QUEUE', { type: 'CAST_BATCH_APPLIED' });
    expect(res.accepted).toBe(false);
    expect(res.nextState).toBe('QUEUE');
    expect(res.alert).toEqual({ level: 'ALERT', kind: 'ILLEGAL_TRANSITION' });

    const votedBypass = evaluateTrackTransition('QUEUE', {
      type: 'BIOMETRICS_PASS',
      alreadyVoted: true,
    });
    expect(votedBypass.accepted).toBe(false);
    expect(votedBypass.nextState).toBe('QUEUE');
  });

  it('FLAGGED: OFFICER_CLEARS returns to QUEUE unless denied', () => {
    const cleared = evaluateTrackTransition('FLAGGED', { type: 'OFFICER_CLEARS' });
    expect(cleared.accepted).toBe(true);
    expect(cleared.nextState).toBe('QUEUE');

    const denied = evaluateTrackTransition('FLAGGED', { type: 'OFFICER_DENIES' });
    expect(denied.accepted).toBe(true);
    expect(denied.denied).toBe(true);

    const clearAfterDeny = evaluateTrackTransition(
      'FLAGGED',
      { type: 'OFFICER_CLEARS' },
      { denied: true },
    );
    expect(clearAfterDeny.accepted).toBe(false);
  });
});

describe('Property-based state machine & idempotency checks', () => {
  const allStates: TrackState[] = TrackStateSchema.options;
  const allEvents: TrackMachineEvent[] = [
    { type: 'BIOMETRICS_PASS', alreadyVoted: false },
    { type: 'FALLBACK_APPROVED', alreadyVoted: false },
    { type: 'VOTED_DENY' },
    { type: 'CONFLICT' },
    { type: 'BYPASS' },
    { type: 'VOTING_ENTRY_SIGHTING' },
    { type: 'EXIT_SIGHTING_UNVOTED' },
    { type: 'CAST_BATCH_APPLIED' },
    { type: 'SUPERVISED_RESET' },
    { type: 'EXIT_SIGHTING' },
    { type: 'RESIGHTING_AT_VOTING_ENTRY' },
    { type: 'FRESH_VERIFICATION_NOT_VOTED', alreadyVoted: false },
    { type: 'RESIGHTING_IN_QUEUE_OR_VOTING', biometricAgrees: false },
    { type: 'OFFICER_CLEARS' },
    { type: 'OFFICER_DENIES' },
  ];

  it('random event sequences never reach an unlisted state', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...allStates),
        fc.array(fc.constantFrom(...allEvents), { minLength: 1, maxLength: 25 }),
        (initialState, events) => {
          let state = initialState;
          let denied = false;
          for (const ev of events) {
            const out = evaluateTrackTransition(state, ev, { denied });
            expect(allStates).toContain(out.nextState);
            state = out.nextState;
            denied = out.denied;
          }
        },
      ),
    );
  });

  it('duplicate event_id is applied at most once in TrackStateService', () => {
    const db = new VerificationDatabase(':memory:');
    const audit = new AuditService(db);
    const service = new TrackStateService(db, audit);

    const first = service.applyTransition({
      eventId: 'evt-dup-1',
      trackId: 'P1',
      event: { type: 'BIOMETRICS_PASS', alreadyVoted: false },
    });
    expect(first.duplicate).toBe(false);
    expect(first.accepted).toBe(true);
    expect(first.track.state).toBe('VERIFIED');
    expect(first.track.version).toBe(1);

    const second = service.applyTransition({
      eventId: 'evt-dup-1',
      trackId: 'P1',
      event: { type: 'BIOMETRICS_PASS', alreadyVoted: false },
    });
    expect(second.duplicate).toBe(true);
    expect(second.track.state).toBe('VERIFIED');
    expect(second.track.version).toBe(1);

    db.close();
  });
});
