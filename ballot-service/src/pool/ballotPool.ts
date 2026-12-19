import crypto from 'node:crypto';
import type { BallotDatabase, EncryptedBallotRow } from '../db/ballot.js';
import { encryptBallotChoice } from '../crypto/aes.js';

/** Fisher-Yates in-place shuffle using crypto randomness so storage order reveals nothing. */
export function cryptoShuffle<T>(items: T[]): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    const tmp = items[i]!;
    items[i] = items[j]!;
    items[j] = tmp;
  }
  return items;
}

/**
 * In-memory encrypted ballot buffer that flushes to ballot.db in shuffled batches.
 * Holds no voter identity, no booth ID, and no timestamps.
 */
export class BallotPool {
  private buffer: EncryptedBallotRow[] = [];
  private flushTimer: NodeJS.Timeout | null = null;

  constructor(
    private readonly db: BallotDatabase,
    private readonly bzKey: string,
    private readonly flushN: number,
    private readonly flushMs: number,
  ) {}

  start(): void {
    this.stop();
    this.flushTimer = setInterval(() => {
      this.flushNow();
    }, this.flushMs);
    this.flushTimer.unref();
  }

  stop(): void {
    if (this.flushTimer) {
      clearInterval(this.flushTimer);
      this.flushTimer = null;
    }
  }

  enqueueChoice(choice: string): void {
    const ballotId = crypto.randomBytes(16).toString('hex');
    const choiceEnc = encryptBallotChoice(choice, this.bzKey);
    this.buffer.push({ ballotId, choiceEnc });

    if (this.buffer.length >= this.flushN) {
      this.flushNow();
    }
  }

  flushNow(): number {
    if (this.buffer.length === 0) return 0;
    const batch = cryptoShuffle([...this.buffer]);
    this.buffer = [];
    this.db.insertBallotsBatch(batch);
    return batch.length;
  }

  pendingCount(): number {
    return this.buffer.length;
  }
}
