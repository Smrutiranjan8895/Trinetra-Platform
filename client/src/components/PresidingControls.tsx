import { useState } from 'react';
import { Download, KeyRound, RotateCcw, ShieldCheck, Trash2, X } from 'lucide-react';
import { verificationApi } from '../lib/verificationApi';
import { useTrinetraStore } from '../store/useTrinetraStore';
import { StatusTag } from './CivicChrome';

export function PresidingControls() {
  const token = useTrinetraStore((s) => s.token);
  const sessions = useTrinetraStore((s) => s.sessions);
  const booths = useTrinetraStore((s) => s.booths);
  const audit = useTrinetraStore((s) => s.audit);
  const refreshAll = useTrinetraStore((s) => s.refreshAll);

  const [wipePassword, setWipePassword] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const awaitingFallback = sessions.filter((s) => s.status === 'AWAITING_FALLBACK');
  const resettableSessions = sessions.filter(
    (s) => s.status === 'COMPLETED' || s.status === 'ACTIVE',
  );

  const act = async (fn: () => Promise<void>) => {
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      await fn();
      await refreshAll();
    } catch (err) {
      setErrorMsg((err as Error).message);
    }
  };

  const downloadAuditCsv = async () => {
    if (!token) return;
    const res = await fetch(verificationApi.exportAuditCsvUrl(), {
      headers: { Authorization: `Bearer ${token}` },
    });
    const csv = await res.text();
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `trinetra_audit_${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] divide-y divide-[var(--border-hairline)]">
      {/* Row 1: Co-Approval + Booth Token Reset */}
      <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-[var(--border-hairline)]">
        <section className="flex flex-col">
          <div className="px-4 sm:px-5 py-3 bg-[var(--bg-recessed)] border-b border-[var(--border-hairline)] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-3.5 h-3.5 text-[var(--accent-brass)]" />
              <h2 className="font-mono-tech text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-primary)]">
                Manual Fallback Co-Approval
              </h2>
            </div>
            <StatusTag tone={awaitingFallback.length > 0 ? 'amber' : 'slate'} mono>
              {awaitingFallback.length} pending
            </StatusTag>
          </div>
          <div className="p-4">
            {awaitingFallback.length === 0 ? (
              <p className="py-3 text-[12px] text-[var(--text-muted)]">
                No sessions awaiting Presiding Officer co-approval.
              </p>
            ) : (
              <div className="space-y-2.5">
                {awaitingFallback.map((s) => (
                  <div
                    key={s.session_id}
                    className="border border-[#FDE68A] border-l-[3px] border-l-[#B45309] bg-[#FFFBEB] dark:bg-amber-950/30 dark:border-amber-800 p-3 text-xs space-y-2"
                  >
                    <div className="font-mono-tech font-semibold text-[var(--text-primary)]">
                      Voter {s.voter_id} · Track {s.track_id ?? '-'}
                    </div>
                    <div className="text-[var(--text-secondary)]">
                      Reason: {s.fallback_reason ?? 'Biometric retries exhausted'} (requested by{' '}
                      {s.requested_by ?? 'officer'})
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          void act(async () => {
                            if (!token) return;
                            await verificationApi.approveFallback(token, s.session_id, true);
                            setStatusMsg(`Manual override co-approved for ${s.voter_id}.`);
                          })
                        }
                        className="h-7 px-3 bg-[#166534] hover:bg-[#14532D] text-white text-[10.5px] font-semibold uppercase rounded-[2px]"
                      >
                        Co-Approve Override
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void act(async () => {
                            if (!token) return;
                            await verificationApi.approveFallback(token, s.session_id, false);
                            setStatusMsg(`Manual override rejected for ${s.voter_id}.`);
                          })
                        }
                        className="h-7 px-3 bg-[var(--bg-surface)] text-[#991B1B] border border-[#991B1B] text-[10.5px] font-semibold uppercase rounded-[2px] hover:bg-[#FEF2F2]"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        <section className="flex flex-col">
          <div className="px-4 sm:px-5 py-3 bg-[var(--bg-recessed)] border-b border-[var(--border-hairline)] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <KeyRound className="w-3.5 h-3.5 text-[var(--text-primary)]" />
              <h2 className="font-mono-tech text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-primary)]">
                Booth Assignments &amp; Supervised Token Reset
              </h2>
            </div>
            <StatusTag tone="navy" mono>
              {booths.length} assigned
            </StatusTag>
          </div>
          <div className="p-4">
            {booths.length === 0 ? (
              <p className="py-3 text-[12px] text-[var(--text-muted)]">
                No booths currently armed or assigned.
              </p>
            ) : (
              <div className="divide-y divide-[var(--border-hairline)] border border-[var(--border-hairline)]">
                {booths.map((b) => {
                  const matchingSession = resettableSessions.find(
                    (s) => s.voter_id === b.voter_id,
                  );
                  return (
                    <div
                      key={b.booth_id}
                      className="flex items-center justify-between px-3 py-2 text-xs"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono-tech font-semibold text-[var(--text-primary)]">
                          {b.booth_id}
                        </span>
                        <span className="font-mono-tech text-[var(--text-muted)]">
                          {b.voter_id}
                        </span>
                        <StatusTag
                          tone={b.status === 'CAST' ? 'forest' : b.status === 'ARMED' ? 'navy' : 'amber'}
                          mono
                        >
                          {b.status}
                        </StatusTag>
                      </div>
                      {b.status !== 'CAST' && matchingSession && (
                        <button
                          type="button"
                          onClick={() =>
                            void act(async () => {
                              if (!token) return;
                              const res = await verificationApi.resetBoothToken(
                                token,
                                matchingSession.session_id,
                              );
                              setStatusMsg(`Fresh single-use token issued for ${res.booth_id}.`);
                            })
                          }
                          className="h-7 px-2.5 inline-flex items-center gap-1 text-[10.5px] font-semibold uppercase bg-[var(--bg-canvas)] border border-[var(--border-strong)] rounded-[2px] text-[var(--text-primary)] hover:bg-[var(--bg-recessed)]"
                        >
                          <RotateCcw className="w-3 h-3" /> Reset Token
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Row 2: Append-Only Audit Ledger + End-of-Day Privacy Wipe */}
      <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[var(--border-hairline)]">
        <section className="lg:col-span-8 flex flex-col">
          <div className="px-4 sm:px-5 py-3 bg-[var(--bg-recessed)] border-b border-[var(--border-hairline)] flex items-center justify-between">
            <h2 className="font-mono-tech text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-primary)]">
              Append-Only Audit Ledger (SQLite Immutable Triggers)
            </h2>
            <button
              type="button"
              onClick={() => void downloadAuditCsv()}
              className="h-7 px-2.5 inline-flex items-center gap-1.5 text-[10.5px] font-medium bg-[var(--bg-surface)] border border-[var(--border-strong)] rounded-[2px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            >
              <Download className="w-3 h-3" /> Export CSV
            </button>
          </div>

          <div className="max-h-52 overflow-y-auto font-mono-tech text-[11px]">
            {audit.length === 0 ? (
              <div className="p-4 text-center text-[var(--text-muted)]">No audit entries yet.</div>
            ) : (
              <table className="w-full text-left border-collapse">
                <thead className="sticky top-0 bg-[var(--bg-canvas)] border-b border-[var(--border-hairline)] text-[10px] uppercase text-[var(--text-muted)]">
                  <tr>
                    <th className="px-3 py-1.5">#</th>
                    <th className="px-3 py-1.5">Actor</th>
                    <th className="px-3 py-1.5">Action</th>
                    <th className="px-3 py-1.5">Detail</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)]">
                  {audit.slice(0, 50).map((row) => (
                    <tr key={row.seq} className="hover:bg-[var(--bg-hover)]">
                      <td className="px-3 py-1.5 text-[var(--text-muted)]">{row.seq}</td>
                      <td className="px-3 py-1.5 font-semibold text-[var(--text-primary)]">
                        {row.actor}
                      </td>
                      <td className="px-3 py-1.5 text-[var(--accent-brass)]">{row.action}</td>
                      <td className="max-w-xs truncate px-3 py-1.5 text-[var(--text-muted)]">
                        {row.detail ?? '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>

        <section className="lg:col-span-4 p-4 sm:p-5 bg-[#FEF2F2]/60 dark:bg-red-950/20 flex flex-col justify-between space-y-3">
          <div>
            <div className="flex items-center gap-2 text-[#991B1B] dark:text-red-300">
              <Trash2 className="w-4 h-4" />
              <h2 className="font-mono-tech text-[11px] font-semibold uppercase tracking-[0.08em]">
                End-of-Day Privacy Wipe
              </h2>
            </div>
            <p className="mt-1.5 text-[11.5px] text-[var(--text-secondary)] leading-relaxed">
              Purges temporary <code className="font-mono-tech">track_voter_link</code>, tracks,
              booth assignments, evidence, and templates, then runs{' '}
              <code className="font-mono-tech">VACUUM</code>.
            </p>
          </div>
          <div className="space-y-2">
            <input
              type="password"
              value={wipePassword}
              onChange={(e) => setWipePassword(e.target.value)}
              placeholder="Confirm Presiding Password"
              className="w-full h-9 px-3 text-[12px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[2px] text-[var(--text-primary)]"
            />
            <button
              type="button"
              disabled={!wipePassword}
              onClick={() =>
                void act(async () => {
                  if (!token) return;
                  const res = await verificationApi.endOfDayWipe(token, wipePassword);
                  setWipePassword('');
                  setStatusMsg(res.message);
                })
              }
              className="w-full h-9 bg-[#991B1B] hover:bg-[#7F1D1D] text-white text-[11px] font-semibold uppercase tracking-[0.06em] rounded-[2px] disabled:opacity-40"
            >
              Execute End-of-Day Wipe
            </button>
          </div>
        </section>
      </div>

      {(statusMsg || errorMsg) && (
        <div
          className={`px-5 py-2.5 text-[11.5px] flex items-center justify-between ${
            errorMsg
              ? 'bg-[#FEF2F2] text-[#991B1B] dark:bg-red-950/40 dark:text-red-300'
              : 'bg-[#FEFCE8] text-[#7C5410] dark:bg-amber-950/40 dark:text-amber-200'
          }`}
        >
          <span>{errorMsg ?? statusMsg}</span>
          <button
            type="button"
            onClick={() => {
              setStatusMsg(null);
              setErrorMsg(null);
            }}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
