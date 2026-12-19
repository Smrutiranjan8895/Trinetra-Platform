import type { FingerprintMethod } from '@trinetra/shared';

export interface FingerprintVerificationResult {
  passed: boolean;
  method: FingerprintMethod;
}

export interface FingerprintProvider {
  readonly method: FingerprintMethod;
  verify(input: { sessionId: string; passed: boolean }): Promise<FingerprintVerificationResult>;
}

/** Officer Y/N fingerprint simulator provider (clearly tagged 'simulated' everywhere). */
export class SimulatedFingerprintProvider implements FingerprintProvider {
  public readonly method = 'simulated' as const;

  async verify(input: {
    sessionId: string;
    passed: boolean;
  }): Promise<FingerprintVerificationResult> {
    return {
      passed: input.passed,
      method: 'simulated',
    };
  }
}
