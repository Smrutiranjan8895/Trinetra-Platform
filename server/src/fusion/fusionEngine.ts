import type {
  BioOutcome,
  FusionDecision,
  LivenessStatus,
} from '@trinetra/shared';

export interface BiometricFusionInputs {
  faceScore: number;
  liveness: LivenessStatus;
  fpPassed: boolean;
  duplicateScore: number;
  alreadyVoted: boolean;
  retriesUsed: number;
  maxRetries: number;
}

export interface BiometricThresholds {
  tHigh: number;
  tLow: number;
  tDup: number;
}

export interface BiometricFusionResult {
  bioOutcome: BioOutcome;
  decision: FusionDecision;
  reason: string;
}

/**
 * Deterministic primary biometric score fusion per PRD §6 and TRD §10.
 * Evaluates liveness, 1:N duplicate conflict, face+fingerprint fusion, retry cap, and VOTED check.
 */
export function evaluateBiometrics(
  input: BiometricFusionInputs,
  thresholds: BiometricThresholds,
): BiometricFusionResult {
  if (input.liveness === 'fail') {
    const exhausted = input.retriesUsed >= input.maxRetries;
    return {
      bioOutcome: 'LOW',
      decision: exhausted ? 'FALLBACK' : 'RETRY',
      reason: 'Liveness check failed',
    };
  }

  if (input.duplicateScore >= thresholds.tDup) {
    return {
      bioOutcome: 'CONFLICT',
      decision: 'ALERT',
      reason: `Face matches another enrolled voter (score=${input.duplicateScore.toFixed(2)})`,
    };
  }

  let bioOutcome: BioOutcome;
  if (input.faceScore >= thresholds.tHigh && input.fpPassed && input.liveness === 'pass') {
    bioOutcome = 'HIGH';
  } else if (
    input.faceScore >= thresholds.tLow &&
    (input.fpPassed || input.faceScore >= thresholds.tHigh)
  ) {
    bioOutcome = 'BORDERLINE';
  } else {
    bioOutcome = 'LOW';
  }

  if (bioOutcome === 'HIGH') {
    if (input.alreadyVoted) {
      return {
        bioOutcome: 'HIGH',
        decision: 'DENY',
        reason: 'Voter has already cast a ballot (VOTED = 1)',
      };
    }
    return {
      bioOutcome: 'HIGH',
      decision: 'CLEAR',
      reason: 'Biometric verification passed',
    };
  }

  const exhausted = input.retriesUsed >= input.maxRetries;
  return {
    bioOutcome,
    decision: exhausted ? 'FALLBACK' : 'RETRY',
    reason:
      bioOutcome === 'BORDERLINE'
        ? 'Borderline biometric confidence; retry failing modality'
        : 'Low biometric confidence',
  };
}

/**
 * Re-ID re-appearance fusion per PRD §6 & TRD §10:
 * Re-ID alone is advisory (REVIEW) and never auto-blocks; biometric agreement escalates to ALERT.
 */
export function fuseReidReappearance(params: {
  reidSimilarity: number;
  biometricVotedOrDuplicate: boolean;
}): { decision: 'REVIEW' | 'ALERT'; level: 'REVIEW' | 'ALERT'; reason: string } {
  if (params.biometricVotedOrDuplicate) {
    return {
      decision: 'ALERT',
      level: 'ALERT',
      reason: `Re-ID re-appearance (sim=${params.reidSimilarity.toFixed(2)}) corroborated by biometric flag`,
    };
  }
  return {
    decision: 'REVIEW',
    level: 'REVIEW',
    reason: `Advisory Re-ID re-appearance detected (sim=${params.reidSimilarity.toFixed(2)}); officer review required`,
  };
}
