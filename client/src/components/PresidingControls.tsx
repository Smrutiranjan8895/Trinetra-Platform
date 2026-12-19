import { useState } from 'react';
import { Download, RotateCcw, Trash2, X } from 'lucide-react';
import { verificationApi } from '../lib/verificationApi';
import { useTrinetraStore } from '../store/useTrinetraStore';
import { StatusTag } from './CivicChrome';

export function PresidingOverviewCard() {
  const token = useTrinetraStore((s) => s.token);
  const sessions = useTrinetraStore((s) => s.sessions);
  const booths = useTrinetraStore((s) => s.booths);
  const refreshAll = useTrinetraStore((s) => s.refreshAll);

  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const awaitingFallback = sessions.filter((s) => s.status === 'AWAITING_FALLBACK');
  const resettableSessions = sessions.filter(
    (s) => s.status === 'COMPLETED' || s.status === 'ACTIVE',
  );

  const act = async (fn: () => Promise<void>) => {
    setMsg(null);
    setErr(null);
    try {
      await fn();
      await refreshAll();
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  return (
    <section className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[8px] shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-4 space-y-3">
      <h2 className="text-[11px] font-bold uppercase tracking-[0.06em] text-[var(--text-primary)]">
        Presiding Overview &amp; Co-Approvals
      </h2>

      {awaitingFallback.length === 0 ? (
        <div className="p-3 rounded-[6px] bg-[var(--bg-recessed)] border border-[var(--border-hairline)] text-[11.5px] text-[var(--text-muted)]">
          No pending manual fallback co-approvals.
        </div>
      ) : (
        <div className="space-y-2.5">
          {awaitingFallback.map((s) => (
            <div
              key={s.session_id}
              className="rounded-[6px] border border-[#FDE68A] bg-[#FFFBEB] dark:bg-amber-950/30 dark:border-amber-800 p-3 space-y-2"
            >
              <div className="flex items-center gap-1.5 text-[10.5px] font-bold text-[#B45309] dark:text-amber-300">
                <span className="w-2 h-2 rounded-full bg-[#B91C1C]" />
                PENDING MANUAL FALLBACK CO-APPROVAL
              </div>
              <div className="text-[11.5px] font-semibold text-[var(--text-primary)]">
                ID: {s.voter_id} · Track {s.track_id ?? '—'}
              </div>
              <div className="text-[11px] text-[var(--text-secondary)]">
                Reason: {s.fallback_reason ?? 'Biometric fallback requested'} (by{' '}
                {s.requested_by ?? 'officer'})
              </div>
              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() =>
                    void act(async () => {
                      if (!token) return;
                      await verificationApi.approveFallback(token, s.session_id, true);
                      setMsg(`Co-approved override for ${s.voter_id}.`);
                    })
                  }
                  className="h-8 rounded-[5px] bg-[#147A58] hover:bg-[#0F6146] text-white text-[10.5px] font-semibold uppercase"
                >
                  Co-Approve
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void act(async () => {
                      if (!token) return;
                      await verificationApi.approveFallback(token, s.session_id, false);
                      setMsg(`Rejected override for ${s.voter_id}.`);
                    })
                  }
                  className="h-8 rounded-[5px] bg-[var(--bg-surface)] border border-[var(--border-strong)] text-[10.5px] font-semibold uppercase text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                >
                  Deny Entry
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {booths.length > 0 && (
        <div className="pt-2 border-t border-[var(--border-hairline)] space-y-2">
          <div className="font-mono-tech text-[10px] font-semibold uppercase text-[var(--text-muted)]">
            Supervised Booth Token Reset
          </div>
          {booths.map((b) => {
            const matching = resettableSessions.find((s) => s.voter_id === b.voter_id);
            return (
              <div
                key={b.booth_id}
                className="flex items-center justify-between text-[11px] bg-[var(--bg-recessed)] px-2.5 py-1.5 rounded-[5px]"
              >
                <span className="font-mono-tech">
                  {b.booth_id} · {b.voter_id}
                </span>
                <div className="flex items-center gap-1.5">
                  <StatusTag
                    tone={b.status === 'CAST' ? 'forest' : b.status === 'ARMED' ? 'navy' : 'amber'}
                    mono
                  >
                    {b.status}
                  </StatusTag>
                  {b.status !== 'CAST' && matching && (
                    <button
                      type="button"
                      onClick={() =>
                        void act(async () => {
                          if (!token) return;
                          const res = await verificationApi.resetBoothToken(
                            token,
                            matching.session_id,
                          );
                          setMsg(`Reissued token for ${res.booth_id}.`);
                        })
                      }
                      className="h-6 px-2 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[10px] font-semibold inline-flex items-center gap-1"
                    >
                      <RotateCcw className="w-2.5 h-2.5" /> Reset
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {(msg || err) && (
        <div className="flex items-center justify-between text-[11px] text-[#147A58] dark:text-emerald-300">
          <span>{err ?? msg}</span>
          <button
            type="button"
            onClick={() => {
              setMsg(null);
              setErr(null);
            }}
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      )}
    </section>
  );
}

export function GovernanceControlCard() {
  const token = useTrinetraStore((s) => s.token);
  const refreshAll = useTrinetraStore((s) => s.refreshAll);

  const [password, setPassword] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const handleWipe = async () => {
    if (!token || !password) return;
    setMsg(null);
    setErr(null);
    try {
      const res = await verificationApi.endOfDayWipe(token, password);
      setPassword('');
      setMsg(res.message);
      await refreshAll();
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  return (
    <section className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[8px] shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-4 space-y-3">
      <h2 className="text-[11px] font-bold uppercase tracking-[0.06em] text-[var(--text-primary)]">
        Governance &amp; Session Control
      </h2>

      <div className="flex items-center gap-2 text-[11.5px] font-semibold text-[#147A58] dark:text-emerald-300">
        <span className="w-2 h-2 rounded-full bg-[#147A58]" />
        ACTIVE POLLING SESSION
      </div>

      <div className="rounded-[6px] border border-[#FECACA] bg-[#FEF2F2]/60 dark:bg-red-950/25 dark:border-red-800 p-3 space-y-2">
        <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#B91C1C] dark:text-red-300">
          <Trash2 className="w-3.5 h-3.5" />
          END-OF-DAY DATA PURGE
        </div>
        <p className="text-[10.5px] text-[var(--text-secondary)] leading-relaxed">
          Deletes voter templates, track links &amp; temp logs from{' '}
          <code className="font-mono-tech">verification.db</code> (<code>ballot.db</code> remains
          intact).
        </p>
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Confirm Presiding Password"
          className="w-full h-8 px-2.5 text-[11.5px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[5px]"
        />
        <button
          type="button"
          disabled={!password}
          onClick={() => void handleWipe()}
          className="w-full h-8 rounded-[5px] bg-[#B91C1C] hover:bg-[#991B1B] text-white text-[10.5px] font-semibold uppercase disabled:opacity-40"
        >
          Execute End-of-Day Purge
        </button>
      </div>

      {msg && <div className="text-[11px] text-[#147A58] dark:text-emerald-300">{msg}</div>}
      {err && <div className="text-[11px] text-[#B91C1C] dark:text-red-300">{err}</div>}
    </section>
  );
}

export function AuditLogCard() {
  const token = useTrinetraStore((s) => s.token);
  const audit = useTrinetraStore((s) => s.audit);

  const downloadCsv = async () => {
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
    <section className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[8px] shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden">
      <div className="px-4 py-3 border-b border-[var(--border-hairline)] flex items-center justify-between">
        <h2 className="text-[11px] font-bold uppercase tracking-[0.06em] text-[var(--text-primary)]">
          Append-Only Audit Log (Sequence Tracking)
        </h2>
        <button
          type="button"
          onClick={() => void downloadCsv()}
          className="h-7 px-2.5 inline-flex items-center gap-1 rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] hover:bg-[var(--bg-hover)] text-[10.5px] font-semibold"
        >
          <Download className="w-3 h-3" /> CSV
        </button>
      </div>

      <div className="max-h-60 overflow-y-auto">
        {audit.length === 0 ? (
          <div className="p-6 text-center text-[11.5px] text-[var(--text-muted)]">
            No audit events recorded yet.
          </div>
        ) : (
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 bg-[var(--bg-recessed)] border-b border-[var(--border-hairline)]">
              <tr className="text-[10px] font-semibold text-[var(--text-muted)]">
                <th className="py-2 px-3">Timestamp</th>
                <th className="py-2 px-3">Seq.</th>
                <th className="py-2 px-3">Action</th>
                <th className="py-2 px-3">Actor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)] text-[11px]">
              {audit.slice(0, 40).map((row) => (
                <tr key={row.seq} className="hover:bg-[var(--bg-hover)]">
                  <td className="py-2 px-3 font-mono-tech text-[var(--text-muted)]">
                    {new Date(row.ts_ms).toLocaleTimeString('en-IN', { hour12: false })}
                  </td>
                  <td className="py-2 px-3 font-mono-tech text-[var(--text-muted)]">#{row.seq}</td>
                  <td className="py-2 px-3 text-[var(--text-primary)] font-medium truncate max-w-[140px]">
                    {row.action}
                  </td>
                  <td className="py-2 px-3 font-mono-tech text-[var(--text-muted)]">{row.actor}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
