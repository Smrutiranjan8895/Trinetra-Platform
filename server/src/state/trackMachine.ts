import { assign, getNextSnapshot, setup } from 'xstate';
import type { AlertLevel, TrackState } from '@trinetra/shared';

export interface TrackMachineContext {
  alreadyVoted: boolean;
  biometricAgrees: boolean;
  denied: boolean;
  acceptedCount: number;
}

export type TrackMachineEvent =
  | { type: 'BIOMETRICS_PASS'; alreadyVoted?: boolean }
  | { type: 'FALLBACK_APPROVED'; alreadyVoted?: boolean }
  | { type: 'VOTED_DENY' }
  | { type: 'CONFLICT' }
  | { type: 'BYPASS' }
  | { type: 'VOTING_ENTRY_SIGHTING' }
  | { type: 'EXIT_SIGHTING_UNVOTED' }
  | { type: 'CAST_BATCH_APPLIED' }
  | { type: 'SUPERVISED_RESET' }
  | { type: 'EXIT_SIGHTING' }
  | { type: 'RESIGHTING_AT_VOTING_ENTRY' }
  | { type: 'FRESH_VERIFICATION_NOT_VOTED'; alreadyVoted?: boolean }
  | { type: 'RESIGHTING_IN_QUEUE_OR_VOTING'; biometricAgrees?: boolean }
  | { type: 'OFFICER_CLEARS' }
  | { type: 'OFFICER_DENIES' };

export const trackMachine = setup({
  types: {
    context: {} as TrackMachineContext,
    events: {} as TrackMachineEvent,
  },
  guards: {
    notAlreadyVoted: ({ context, event }) => {
      const eventVoted = 'alreadyVoted' in event ? Boolean(event.alreadyVoted) : false;
      return !context.alreadyVoted && !eventVoted;
    },
    notDenied: ({ context }) => !context.denied,
  },
  actions: {
    bumpAccepted: assign({
      acceptedCount: ({ context }) => context.acceptedCount + 1,
    }),
    markDenied: assign({
      denied: true,
      acceptedCount: ({ context }) => context.acceptedCount + 1,
    }),
  },
}).createMachine({
  id: 'track',
  initial: 'QUEUE',
  context: {
    alreadyVoted: false,
    biometricAgrees: false,
    denied: false,
    acceptedCount: 0,
  },
  states: {
    QUEUE: {
      on: {
        BIOMETRICS_PASS: {
          target: 'VERIFIED',
          guard: 'notAlreadyVoted',
          actions: 'bumpAccepted',
        },
        FALLBACK_APPROVED: {
          target: 'VERIFIED',
          guard: 'notAlreadyVoted',
          actions: 'bumpAccepted',
        },
        VOTED_DENY: {
          target: 'FLAGGED',
          actions: 'bumpAccepted',
        },
        CONFLICT: {
          target: 'FLAGGED',
          actions: 'bumpAccepted',
        },
        BYPASS: {
          target: 'FLAGGED',
          actions: 'bumpAccepted',
        },
      },
    },
    VERIFIED: {
      on: {
        VOTING_ENTRY_SIGHTING: {
          target: 'INSIDE',
          actions: 'bumpAccepted',
        },
        EXIT_SIGHTING_UNVOTED: {
          target: 'EXITED',
          actions: 'bumpAccepted',
        },
      },
    },
    INSIDE: {
      on: {
        CAST_BATCH_APPLIED: {
          target: 'VOTED',
          actions: 'bumpAccepted',
        },
        SUPERVISED_RESET: {
          target: 'VERIFIED',
          actions: 'bumpAccepted',
        },
      },
    },
    VOTED: {
      on: {
        EXIT_SIGHTING: {
          target: 'EXITED',
          actions: 'bumpAccepted',
        },
        RESIGHTING_AT_VOTING_ENTRY: {
          target: 'FLAGGED',
          actions: 'bumpAccepted',
        },
      },
    },
    EXITED: {
      on: {
        FRESH_VERIFICATION_NOT_VOTED: {
          target: 'VERIFIED',
          guard: 'notAlreadyVoted',
          actions: 'bumpAccepted',
        },
        RESIGHTING_IN_QUEUE_OR_VOTING: {
          target: 'FLAGGED',
          actions: 'bumpAccepted',
        },
      },
    },
    FLAGGED: {
      on: {
        OFFICER_CLEARS: {
          target: 'QUEUE',
          guard: 'notDenied',
          actions: 'bumpAccepted',
        },
        OFFICER_DENIES: {
          target: 'FLAGGED',
          actions: 'markDenied',
        },
      },
    },
  },
});

export interface TransitionResult {
  accepted: boolean;
  previousState: TrackState;
  nextState: TrackState;
  alert: { level: AlertLevel; kind: string } | null;
  denied: boolean;
}

/** Determine alert level and kind for accepted or rejected transitions per PRD §5.1. */
function deriveTransitionAlert(
  accepted: boolean,
  event: TrackMachineEvent,
  context: Partial<TrackMachineContext>,
): { level: AlertLevel; kind: string } | null {
  if (!accepted) {
    return { level: 'ALERT', kind: 'ILLEGAL_TRANSITION' };
  }
  switch (event.type) {
    case 'FALLBACK_APPROVED':
      return { level: 'INFO', kind: 'FALLBACK_OVERRIDE' };
    case 'VOTED_DENY':
      return { level: 'ALERT', kind: 'ALREADY_VOTED_DENY' };
    case 'CONFLICT':
      return { level: 'ALERT', kind: 'IDENTITY_CONFLICT' };
    case 'BYPASS':
      return { level: 'ALERT', kind: 'CHECKPOINT_BYPASS' };
    case 'EXIT_SIGHTING_UNVOTED':
      return { level: 'INFO', kind: 'EXITED_WITHOUT_VOTING' };
    case 'SUPERVISED_RESET':
      return { level: 'INFO', kind: 'SUPERVISED_TOKEN_RESET' };
    case 'RESIGHTING_AT_VOTING_ENTRY':
      return { level: 'ALERT', kind: 'VOTED_REENTRY_ATTEMPT' };
    case 'RESIGHTING_IN_QUEUE_OR_VOTING': {
      const agrees = Boolean(event.biometricAgrees ?? context.biometricAgrees);
      return agrees
        ? { level: 'ALERT', kind: 'EXITED_REAPPEARANCE_BIOMETRIC_MATCH' }
        : { level: 'REVIEW', kind: 'EXITED_REAPPEARANCE_REID_ONLY' };
    }
    default:
      return null;
  }
}

/**
 * Evaluate a single track transition against the XState v5 machine.
 * Any unlisted (state, event) or failed guard leaves state unchanged and returns ILLEGAL_TRANSITION.
 */
export function evaluateTrackTransition(
  currentState: TrackState,
  event: TrackMachineEvent,
  partialContext: Partial<TrackMachineContext> = {},
): TransitionResult {
  const ctx: TrackMachineContext = {
    alreadyVoted: Boolean(partialContext.alreadyVoted),
    biometricAgrees: Boolean(partialContext.biometricAgrees),
    denied: Boolean(partialContext.denied),
    acceptedCount: partialContext.acceptedCount ?? 0,
  };

  const resolved = trackMachine.resolveState({
    value: currentState,
    context: ctx,
  });

  const next = getNextSnapshot(trackMachine, resolved, event);
  const accepted = next.context.acceptedCount > ctx.acceptedCount;
  const nextState = (accepted ? next.value : currentState) as TrackState;

  return {
    accepted,
    previousState: currentState,
    nextState,
    alert: deriveTransitionAlert(accepted, event, ctx),
    denied: next.context.denied,
  };
}
