import { describe, expect, it } from 'vitest';
import {
  evaluateBiometrics,
  fuseReidReappearance,
  type BiometricThresholds,
} from '../server/src/fusion/fusionEngine.js';

const THRESHOLDS: BiometricThresholds = {
  tHigh: 0.45,
  tLow: 0.35,
  tDup: 0.55,
};

describe('Decision Fusion Engine', () => {
  it('returns CLEAR when face >= T_HIGH, liveness passes, fp passes, no dup, and not voted', () => {
    const res = evaluateBiometrics(
      {
        faceScore: 0.72,
        liveness: 'pass',
        fpPassed: true,
        duplicateScore: 0.1,
        alreadyVoted: false,
        retriesUsed: 0,
        maxRetries: 3,
      },
      THRESHOLDS,
    );
    expect(res.bioOutcome).toBe('HIGH');
    expect(res.decision).toBe('CLEAR');
  });

  it('returns DENY when biometrics are HIGH but alreadyVoted is true', () => {
    const res = evaluateBiometrics(
      {
        faceScore: 0.72,
        liveness: 'pass',
        fpPassed: true,
        duplicateScore: 0.1,
        alreadyVoted: true,
        retriesUsed: 0,
        maxRetries: 3,
      },
      THRESHOLDS,
    );
    expect(res.decision).toBe('DENY');
  });

  it('returns ALERT (CONFLICT) when 1:N duplicate score >= T_DUP', () => {
    const res = evaluateBiometrics(
      {
        faceScore: 0.72,
        liveness: 'pass',
        fpPassed: true,
        duplicateScore: 0.68,
        alreadyVoted: false,
        retriesUsed: 0,
        maxRetries: 3,
      },
      THRESHOLDS,
    );
    expect(res.bioOutcome).toBe('CONFLICT');
    expect(res.decision).toBe('ALERT');
  });

  it('returns RETRY on borderline scores or failed liveness under max retries, then FALLBACK', () => {
    const retry = evaluateBiometrics(
      {
        faceScore: 0.39,
        liveness: 'pass',
        fpPassed: true,
        duplicateScore: 0.1,
        alreadyVoted: false,
        retriesUsed: 1,
        maxRetries: 3,
      },
      THRESHOLDS,
    );
    expect(retry.bioOutcome).toBe('BORDERLINE');
    expect(retry.decision).toBe('RETRY');

    const fallback = evaluateBiometrics(
      {
        faceScore: 0.39,
        liveness: 'pass',
        fpPassed: true,
        duplicateScore: 0.1,
        alreadyVoted: false,
        retriesUsed: 3,
        maxRetries: 3,
      },
      THRESHOLDS,
    );
    expect(fallback.decision).toBe('FALLBACK');

    const livenessFail = evaluateBiometrics(
      {
        faceScore: 0.9,
        liveness: 'fail',
        fpPassed: true,
        duplicateScore: 0.1,
        alreadyVoted: false,
        retriesUsed: 0,
        maxRetries: 3,
      },
      THRESHOLDS,
    );
    expect(livenessFail.bioOutcome).toBe('LOW');
    expect(livenessFail.decision).toBe('RETRY');
  });

  it('keeps Re-ID alone advisory (REVIEW) and escalates to ALERT with biometric agreement', () => {
    const advisory = fuseReidReappearance({
      reidSimilarity: 0.81,
      biometricVotedOrDuplicate: false,
    });
    expect(advisory.decision).toBe('REVIEW');
    expect(advisory.level).toBe('REVIEW');

    const alert = fuseReidReappearance({
      reidSimilarity: 0.81,
      biometricVotedOrDuplicate: true,
    });
    expect(alert.decision).toBe('ALERT');
    expect(alert.level).toBe('ALERT');
  });
});
