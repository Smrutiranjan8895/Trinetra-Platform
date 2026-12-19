import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { BallotCandidate } from '@trinetra/shared';
import { CheckCircle2, Lock, Vote } from 'lucide-react';
import { boothApi } from '../lib/boothApi';

type BoothScreenState = 'STANDBY' | 'ARMED' | 'CAST_DONE' | 'EXPIRED';

export function BoothPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialBooth = searchParams.get('booth_id') || 'booth-1';

  const [boothId, setBoothId] = useState(initialBooth);
  const [screen, setScreen] = useState<BoothScreenState>('STANDBY');
  const [wsConnected, setWsConnected] = useState(false);
  const [armedToken, setArmedToken] = useState<string | null>(null);
  const [candidates, setCandidates] = useState<BallotCandidate[]>([]);
  const [selectedChoice, setSelectedChoice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void boothApi.getCandidates().then(setCandidates).catch(() => undefined);
  }, []);

  useEffect(() => {
    let closed = false;
    let ws: WebSocket | null = null;
    let retryTimer: number | null = null;

    const connect = () => {
      if (closed) return;
      ws = new WebSocket(boothApi.wsUrl(boothId));
      ws.onopen = () => setWsConnected(true);
      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data as string) as {
            type: string;
            token?: string;
          };
          if (msg.type === 'ARMED' && msg.token) {
            setArmedToken(msg.token);
            setSelectedChoice(null);
            setError(null);
            setScreen('ARMED');
          } else if (msg.type === 'REVOKED' || msg.type === 'EXPIRED') {
            setArmedToken(null);
            setSelectedChoice(null);
            setScreen(msg.type === 'EXPIRED' ? 'EXPIRED' : 'STANDBY');
          }
        } catch {
          // Ignore invalid JSON
        }
      };
      ws.onclose = () => {
        setWsConnected(false);
        if (!closed) {
          retryTimer = window.setTimeout(connect, 2000);
        }
      };
    };

    connect();
    return () => {
      closed = true;
      if (retryTimer !== null) window.clearTimeout(retryTimer);
      ws?.close();
    };
  }, [boothId]);

  const castVote = async () => {
    if (!armedToken || !selectedChoice) return;
    setSubmitting(true);
    setError(null);
    try {
      await boothApi.castBallot({
        booth_id: boothId,
        token: armedToken,
        choice: selectedChoice,
      });
      setArmedToken(null);
      setSelectedChoice(null);
      setScreen('CAST_DONE');
      window.setTimeout(() => {
        setScreen((cur) => (cur === 'CAST_DONE' ? 'STANDBY' : cur));
      }, 6000);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center px-6 py-10">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
        <div className="flex items-center gap-2">
          <Lock className="h-3.5 w-3.5 text-emerald-400" />
          <span>Isolated Ballot Zone (:4001) · No Identity Linked</span>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={boothId}
            onChange={(e) => {
              const next = e.target.value;
              setBoothId(next);
              setSearchParams({ booth_id: next });
            }}
            className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-white"
          >
            <option value="booth-1">booth-1</option>
            <option value="booth-2">booth-2</option>
          </select>
          <span
            className={`rounded-full px-2 py-0.5 ${
              wsConnected ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'
            }`}
          >
            {wsConnected ? 'Online' : 'Connecting...'}
          </span>
        </div>
      </div>

      <div className="rounded-3xl border border-slate-800 bg-slate-900 p-8 shadow-2xl">
        {screen === 'STANDBY' && (
          <div className="py-12 text-center">
            <Vote className="mx-auto mb-4 h-16 w-16 text-slate-500" />
            <h1 className="text-2xl font-bold text-white">Booth Standby</h1>
            <p className="mt-2 text-sm text-slate-400">
              Waiting for anonymous booth authorization token for{' '}
              <strong className="font-mono text-slate-200">{boothId}</strong>.
            </p>
          </div>
        )}

        {screen === 'EXPIRED' && (
          <div className="py-12 text-center">
            <h1 className="text-2xl font-bold text-amber-300">Session Timed Out</h1>
            <p className="mt-2 text-sm text-slate-300">
              Your single-use token expired before casting. Please ask the Presiding Officer for a
              supervised token reset—your voting eligibility has not been used.
            </p>
          </div>
        )}

        {screen === 'CAST_DONE' && (
          <div className="py-12 text-center">
            <CheckCircle2 className="mx-auto mb-4 h-20 w-20 text-emerald-400" />
            <h1 className="text-3xl font-bold text-emerald-300">Ballot Recorded Anonymously</h1>
            <p className="mt-3 text-sm text-slate-300">
              Your selection has been encrypted and staged for shuffled storage. Please exit the
              polling station.
            </p>
          </div>
        )}

        {screen === 'ARMED' && (
          <div>
            <h1 className="text-2xl font-bold text-white">Cast Your Ballot</h1>
            <p className="mt-1 text-sm text-slate-400">
              Select one candidate below and confirm. Your choice is encrypted without identity or
              timestamp.
            </p>

            <div className="mt-6 space-y-3">
              {candidates.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedChoice(c.id)}
                  className={`flex w-full items-center justify-between rounded-2xl border p-4 text-left transition ${
                    selectedChoice === c.id
                      ? 'border-emerald-400 bg-emerald-500/15 text-white'
                      : 'border-slate-700 bg-slate-950/70 text-slate-200 hover:border-slate-500'
                  }`}
                >
                  <div>
                    <div className="text-base font-semibold">{c.name}</div>
                    <div className="text-xs text-slate-400">{c.party}</div>
                  </div>
                  <span className="rounded-lg bg-slate-800 px-3 py-1 text-xs font-medium text-slate-300">
                    {c.symbol}
                  </span>
                </button>
              ))}
            </div>

            {error && (
              <div className="mt-4 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-sm text-red-300">
                {error}
              </div>
            )}

            <button
              type="button"
              disabled={!selectedChoice || submitting}
              onClick={() => void castVote()}
              className="mt-6 w-full rounded-xl bg-emerald-500 px-5 py-3.5 text-base font-bold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-40"
            >
              {submitting ? 'Submitting Anonymously...' : 'Confirm & Cast Ballot'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
