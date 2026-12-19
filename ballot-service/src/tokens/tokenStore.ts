import type { BallotDatabase } from '../db/ballot.js';
import { hashToken } from '../crypto/aes.js';

export type ConsumeOutcome = 'OK' | 'REPLAY' | 'EXPIRED' | 'INVALID';

/**
 * Manages hashed single-use booth tokens in ballot.db without storing any voter identity.
 */
export class TokenStore {
  private readonly consumedHashes = new Set<string>();
  private sweepTimer: NodeJS.Timeout | null = null;

  constructor(
    private readonly db: BallotDatabase,
    private readonly tokenTtlMs: number,
  ) {}

  issue(boothId: string, rawToken: string, nowMs: number = Date.now()): number {
    const tokenHash = hashToken(rawToken);
    const expiresAtMs = nowMs + this.tokenTtlMs;
    this.db.upsertBoothToken(tokenHash, boothId, expiresAtMs);
    return expiresAtMs;
  }

  revokeBooth(boothId: string): number {
    return this.db.deleteTokensByBooth(boothId);
  }

  consume(boothId: string, rawToken: string, nowMs: number = Date.now()): ConsumeOutcome {
    const tokenHash = hashToken(rawToken);
    if (this.consumedHashes.has(tokenHash)) {
      return 'REPLAY';
    }
    const res = this.db.consumeTokenAtomically(tokenHash, boothId, nowMs);
    if (res === 'OK') {
      this.consumedHashes.add(tokenHash);
      return 'OK';
    }
    if (res === 'EXPIRED') {
      return 'EXPIRED';
    }
    return 'INVALID';
  }

  sweepExpired(nowMs: number = Date.now()): string[] {
    const expired = this.db.popExpiredTokens(nowMs);
    return expired.map((r) => r.booth_id);
  }

  startExpirySweep(
    intervalMs: number,
    onExpired: (boothIds: string[]) => Promise<void> | void,
  ): void {
    this.stopExpirySweep();
    this.sweepTimer = setInterval(() => {
      const expiredBooths = this.sweepExpired();
      if (expiredBooths.length > 0) {
        void onExpired(expiredBooths);
      }
    }, intervalMs);
    this.sweepTimer.unref();
  }

  stopExpirySweep(): void {
    if (this.sweepTimer) {
      clearInterval(this.sweepTimer);
      this.sweepTimer = null;
    }
  }
}
