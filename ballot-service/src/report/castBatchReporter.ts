import crypto from 'node:crypto';
import type { CastBatchCallback } from '@trinetra/shared';
import { cryptoShuffle } from '../pool/ballotPool.js';

export type PostCallbackFn = (path: string, body: unknown) => Promise<void>;

/**
 * Batches and delays content-free cast notifications (booth_id only) to the Verification Server,
 * using an independent randomized timer from ballot DB flushing.
 */
export class CastBatchReporter {
  private pendingBoothIds = new Set<string>();
  private timer: NodeJS.Timeout | null = null;
  private isFlushing = false;

  constructor(
    private readonly minDelayMs: number,
    private readonly maxDelayMs: number,
    private readonly postToVz: PostCallbackFn,
    private readonly onError?: (err: unknown) => void,
  ) {}

  enqueueCast(boothId: string): void {
    this.pendingBoothIds.add(boothId);
    if (!this.timer) {
      const span = Math.max(1, this.maxDelayMs - this.minDelayMs + 1);
      const delay = this.minDelayMs + crypto.randomInt(0, span);
      this.timer = setTimeout(() => {
        this.timer = null;
        void this.flushNow();
      }, delay);
      this.timer.unref();
    }
  }

  async flushNow(): Promise<boolean> {
    if (this.isFlushing || this.pendingBoothIds.size === 0) {
      return true;
    }
    this.isFlushing = true;
    const batchBoothIds = cryptoShuffle([...this.pendingBoothIds]);
    this.pendingBoothIds.clear();

    const payload: CastBatchCallback = {
      batch_id: crypto.randomUUID(),
      booth_ids: batchBoothIds,
    };

    try {
      await this.postToVz('/internal/cast-batch', payload);
      return true;
    } catch (err) {
      // Re-queue failed booth IDs and retry with backoff.
      for (const id of batchBoothIds) {
        this.pendingBoothIds.add(id);
      }
      this.onError?.(err);
      if (!this.timer) {
        this.timer = setTimeout(() => {
          this.timer = null;
          void this.flushNow();
        }, Math.max(1000, this.minDelayMs));
        this.timer.unref();
      }
      return false;
    } finally {
      this.isFlushing = false;
    }
  }

  async notifyTokenExpired(boothId: string): Promise<void> {
    try {
      await this.postToVz('/internal/token-expired', { booth_id: boothId });
    } catch (err) {
      this.onError?.(err);
    }
  }

  stop(): void {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }
}
