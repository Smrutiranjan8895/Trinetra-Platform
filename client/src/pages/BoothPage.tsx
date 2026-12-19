import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { BallotCandidate } from '@trinetra/shared';
import { CheckCircle2, Lock, Vote } from 'lucide-react';
import { boothApi } from '../lib/boothApi';
import {
  CivicFooter,
  CivicTopRule,
  StatusTag,
  ThemeToggle,
  TrinetraEmblem,
} from '../components/CivicChrome';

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
    <div className="min-h-screen flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <CivicTopRule />

      <header className="bg-[var(--bg-surface)] border-b border-[var(--border-hairline)] px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <TrinetraEmblem />
          <div>
            <div className="text-[14px] font-bold tracking-[0.14em] uppercase">
              TRINETRA · BALLOT UNIT
            </div>
            <div className="font-serif-editorial text-[12px] text-[var(--text-muted)]">
              Isolated Electronic Ballot Zone (:4001)
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={boothId}
            onChange={(e) => {
              const next = e.target.value;
              setBoothId(next);
              setSearchParams({ booth_id: next });
            }}
            className="h-8 px-2 font-mono-tech text-[11px] bg-[var(--bg-canvas)] border border-[var(--border-hairline)] rounded-[2px]"
          >
            <option value="booth-1">booth-1</option>
            <option value="booth-2">booth-2</option>
          </select>
          <StatusTag tone={wsConnected ? 'forest' : 'amber'} mono>
            {wsConnected ? 'ONLINE' : 'CONNECTING'}
          </StatusTag>
          <ThemeToggle />
        </div>
      </header>

      <div className="bg-[#F0FDF4] dark:bg-emerald-950/30 border-b border-[#BBF7D0] dark:border-emerald-800 px-4 sm:px-6 py-1.5 text-[10.5px] font-mono-tech text-[#166534] dark:text-emerald-300 flex items-center justify-center gap-2">
        <Lock className="w-3 h-3" />
        ZERO IDENTITY LINK · NO CAMERAS · SHUFFLED ENCRYPTED STORAGE · NO PER-PERSON TIMESTAMPS
      </div>

      <main className="flex-1 mx-auto flex w-full max-w-2xl flex-col justify-center px-4 py-10">
        <div className="bg-[var(--bg-surface)] border border-[var(--border-strong)] p-6 sm:p-8 shadow-sm">
          {screen === 'STANDBY' && (
            <div className="py-12 text-center space-y-3">
              <div className="mx-auto inline-flex p-5 border border-[var(--border-hairline)] bg-[var(--bg-recessed)]">
                <Vote className="w-12 h-12 text-[var(--text-muted)]" />
              </div>
              <h1 className="font-serif-editorial text-2xl font-semibold">Booth Standby</h1>
              <p className="text-[13px] text-[var(--text-muted)]">
                Waiting for single-use anonymous authorization token for{' '}
                <strong className="font-mono-tech text-[var(--text-primary)]">{boothId}</strong>.
              </p>
            </div>
          )}

          {screen === 'EXPIRED' && (
            <div className="py-12 text-center space-y-3">
              <h1 className="font-serif-editorial text-2xl font-semibold text-[#B45309] dark:text-amber-300">
                Session Timed Out
              </h1>
              <p className="text-[13px] text-[var(--text-muted)] max-w-md mx-auto">
                Your single-use token expired before casting. Request a supervised token reset from
                the Presiding Officer—your voting eligibility has not been consumed.
              </p>
            </div>
          )}

          {screen === 'CAST_DONE' && (
            <div className="py-12 text-center space-y-3">
              <div className="mx-auto inline-flex p-5 border border-[#BBF7D0] bg-[#F0FDF4] text-[#166534] dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-300">
                <CheckCircle2 className="w-14 h-14" />
              </div>
              <h1 className="font-serif-editorial text-3xl font-semibold text-[#166534] dark:text-emerald-300">
                Ballot Recorded Anonymously
              </h1>
              <p className="text-[13px] text-[var(--text-muted)] max-w-md mx-auto">
                Your choice has been encrypted and staged for shuffled insertion into{' '}
                <code className="font-mono-tech">ballot.db</code>. Please exit the polling booth.
              </p>
            </div>
          )}

          {screen === 'ARMED' && (
            <div>
              <div className="border-b border-[var(--border-hairline)] pb-4">
                <div className="font-mono-tech text-[10px] font-semibold uppercase tracking-[0.08em] text-[#166534] dark:text-emerald-300">
                  OFFICIAL ELECTRONIC BALLOT · {boothId.toUpperCase()}
                </div>
                <h1 className="font-serif-editorial text-2xl font-semibold mt-1">
                  Select One Candidate &amp; Confirm
                </h1>
              </div>

              <div className="mt-5 divide-y divide-[var(--border-hairline)] border border-[var(--border-hairline)]">
                {candidates.map((c, idx) => {
                  const selected = selectedChoice === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setSelectedChoice(c.id)}
                      className={`flex w-full items-center justify-between p-4 text-left transition-colors ${
                        selected
                          ? 'bg-[#F0FDF4] dark:bg-emerald-950/40'
                          : 'bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)]'
                      }`}
                    >
                      <div className="flex items-center gap-4">
                        <span className="font-mono-tech text-xs font-bold text-[var(--text-muted)] w-6">
                          0{idx + 1}
                        </span>
                        <div>
                          <div className="text-base font-semibold text-[var(--text-primary)]">
                            {c.name}
                          </div>
                          <div className="text-xs text-[var(--text-muted)]">{c.party}</div>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <StatusTag tone={selected ? 'forest' : 'slate'} mono>
                          {c.symbol}
                        </StatusTag>
                        <span
                          className={`w-4 h-4 rounded-full border-2 ${
                            selected
                              ? 'border-[#166534] bg-[#166534]'
                              : 'border-[var(--border-strong)]'
                          }`}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>

              {error && (
                <div className="mt-4 border border-[#FECACA] border-l-[3px] border-l-[#991B1B] bg-[#FEF2F2] px-4 py-2.5 text-xs text-[#991B1B]">
                  {error}
                </div>
              )}

              <button
                type="button"
                disabled={!selectedChoice || submitting}
                onClick={() => void castVote()}
                className="mt-6 w-full h-12 bg-[#166534] hover:bg-[#14532D] text-white text-sm font-semibold uppercase tracking-[0.08em] rounded-[2px] transition-colors disabled:opacity-40"
              >
                {submitting ? 'Encrypting & Submitting...' : 'Confirm & Cast Anonymous Ballot'}
              </button>
            </div>
          )}
        </div>
      </main>

      <CivicFooter zoneLabel="ISOLATED BALLOT ZONE (:4001)" />
    </div>
  );
}
