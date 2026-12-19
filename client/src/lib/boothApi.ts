import type { BallotCandidate } from '@trinetra/shared';
import { BZ_API_URL, BZ_WS_URL } from './env';

/**
 * Strictly isolated Ballot Zone client (:4001).
 * Never imports or contacts Verification Zone (:4000).
 */
export const boothApi = {
  async health(): Promise<{ status: string; zone: string; pending_pool: number }> {
    const res = await fetch(`${BZ_API_URL}/health`);
    if (!res.ok) throw new Error('Ballot service unreachable');
    return (await res.json()) as { status: string; zone: string; pending_pool: number };
  },

  async getCandidates(): Promise<BallotCandidate[]> {
    const res = await fetch(`${BZ_API_URL}/ballot/candidates`);
    if (!res.ok) throw new Error('Failed to load candidates');
    const data = (await res.json()) as { candidates: BallotCandidate[] };
    return data.candidates;
  },

  async castBallot(body: {
    booth_id: string;
    token: string;
    choice: string;
  }): Promise<{ ok: boolean; message: string }> {
    const res = await fetch(`${BZ_API_URL}/ballot/cast`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = (await res.json()) as { ok?: boolean; message?: string; error?: string };
    if (!res.ok) {
      throw new Error(data.error || `Ballot cast failed (${res.status})`);
    }
    return { ok: Boolean(data.ok), message: data.message ?? 'Ballot accepted anonymously' };
  },

  wsUrl(boothId: string): string {
    return `${BZ_WS_URL}/ws/booth?booth_id=${encodeURIComponent(boothId)}`;
  },
};
