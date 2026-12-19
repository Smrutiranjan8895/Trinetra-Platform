import { useState } from 'react';
import { Download, KeyRound, RotateCcw, ShieldCheck, Trash2 } from 'lucide-react';
import { verificationApi } from '../lib/verificationApi';
import { useTrinetraStore } from '../store/useTrinetraStore';

export function PresidingControls() {
  const token = useTrinetraStore((s) => s.token);
  const sessions = useTrinetraStore((s) => s.sessions);
  const booths = useTrinetraStore((s) => s.booths);
  const audit = useTrinetraStore((s) => s.audit);
  const workerOnline = useTrinetraStore((s) => s.workerOnline);
  const wsConnected = useTrinetraStore((s) => s.wsConnected);
  const refreshAll = useTrinetraStore((s) => s.refreshAll);

  const [wipePassword, setWipePassword] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const awaitingFallback = sessions.filter((s) => s.status === 'AWAITING_FALLBACK');
  const resettableSessions = sessions.filter((s) => s.status === 'COMPLETED' || s.status === 'ACTIVE');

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
    <div className="space-y-6">
      {/* Fallback Co-Approval + Booth Supervision */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
          <div className="mb-3 flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-amber-400" />
            <h2 className="text-base font-semibold text-white">Manual Fallback Co-Approval</h2>
          </div>

          {awaitingFallback.length === 0 ? (
            <p className="py-4 text-xs text-slate-500">No sessions awaiting fallback co-approval.</p>
          ) : (
            <div className="space-y-2.5">
              {awaitingFallback.map((s) => (
                <div
                  key={s.session_id}
                  className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs"
                >
                  <div className="font-semibold text-white">
                    Voter {s.voter_id} · Track {s.track_id ?? '-'}
                  </div>
                  <div className="mt-0.5 text-amber-200">
                    Reason: {s.fallback_reason ?? 'Biometric retries exhausted'} (by{' '}
                    {s.requested_by ?? 'officer'})
                  </div>
                  <div className="mt-2 flex gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        void act(async () => {
                          if (!token) return;
                          await verificationApi.approveFallback(token, s.session_id, true);
                          setStatusMsg(`Fallback approved for ${s.voter_id}`);
                        })
                      }
                      className="rounded bg-emerald-500 px-3 py-1 font-semibold text-slate-950 hover:bg-emerald-400"
                    >
                      Co-Approve Override
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void act(async () => {
                          if (!token) return;
                          await verificationApi.approveFallback(token, s.session_id, false);
                          setStatusMsg(`Fallback rejected for ${s.voter_id}`);
                        })
                      }
                      className="rounded bg-red-500/30 px-3 py-1 font-semibold text-red-200 hover:bg-red-500/40"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-indigo-400" />
              <h2 className="text-base font-semibold text-white">Booth Assignments &amp; Token Reset</h2>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span
                className={`rounded-full px-2 py-0.5 ${
                  wsConnected ? 'bg-emerald-500/20 text-emerald-300' : 'bg-red-500/20 text-red-300'
                }`}
              >
                WS: {wsConnected ? 'Live' : 'Reconnecting'}
              </span>
              <span
                className={`rounded-full px-2 py-0.5 ${
                  workerOnline
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'bg-amber-500/20 text-amber-300'
                }`}
              >
                ML: {workerOnline ? 'Online' : 'Offline'}
              </span>
            </div>
          </div>

          {booths.length === 0 ? (
            <p className="py-4 text-xs text-slate-500">No booths assigned yet.</p>
          ) : (
            <div className="space-y-2">
              {booths.map((b) => {
                const matchingSession = resettableSessions.find((s) => s.voter_id === b.voter_id);
                return (
                  <div
                    key={b.booth_id}
                    className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2 text-xs"
                  >
                    <div>
                      <span className="font-mono font-semibold text-white">{b.booth_id}</span> ·{' '}
                      <span className="text-slate-300">Voter {b.voter_id}</span> ·{' '}
                      <span className="font-semibold text-indigo-300">{b.status}</span>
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
                            setStatusMsg(`Issued fresh token for ${res.booth_id}`);
                          })
                        }
                        className="inline-flex items-center gap-1 rounded bg-indigo-500/25 px-2.5 py-1 font-medium text-indigo-200 hover:bg-indigo-500/35"
                      >
                        <RotateCcw className="h-3 w-3" /> Reset Token
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Audit Log & End-of-Day Wipe */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 lg:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-semibold text-white">Append-Only Audit Log</h2>
            <button
              type="button"
              onClick={() => void downloadAuditCsv()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1 text-xs font-medium text-slate-200 hover:bg-slate-700"
            >
              <Download className="h-3.5 w-3.5" /> Export CSV
            </button>
          </div>
          <div className="max-h-56 overflow-y-auto rounded-xl border border-slate-800 bg-slate-950 font-mono text-xs">
            {audit.length === 0 ? (
              <div className="p-4 text-center text-slate-500">No audit entries yet.</div>
            ) : (
              <table className="w-full text-left">
                <thead className="sticky top-0 bg-slate-900 text-slate-400">
                  <tr>
                    <th className="px-3 py-2">#</th>
                    <th className="px-3 py-2">Actor</th>
                    <th className="px-3 py-2">Action</th>
                    <th className="px-3 py-2">Detail</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {audit.slice(0, 50).map((row) => (
                    <tr key={row.seq}>
                      <td className="px-3 py-1.5 text-slate-500">{row.seq}</td>
                      <td className="px-3 py-1.5 text-cyan-300">{row.actor}</td>
                      <td className="px-3 py-1.5 text-white">{row.action}</td>
                      <td className="max-w-xs truncate px-3 py-1.5 text-slate-400">
                        {row.detail ?? '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>

        <section className="rounded-2xl border border-red-500/30 bg-red-500/5 p-5">
          <div className="mb-2 flex items-center gap-2 text-red-300">
            <Trash2 className="h-4 w-4" />
            <h2 className="text-base font-semibold">End-of-Day Privacy Wipe</h2>
          </div>
          <p className="mb-3 text-xs text-slate-400">
            Deletes temporary track-to-voter links, active tracks, booth assignments, sightings, and
            face templates, then runs <code className="text-slate-200">VACUUM</code>. Requires
            Presiding Officer re-authentication.
          </p>
          <input
            type="password"
            value={wipePassword}
            onChange={(e) => setWipePassword(e.target.value)}
            placeholder="Confirm Presiding Password"
            className="mb-3 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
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
            className="w-full rounded-lg bg-red-600 px-3 py-2 text-sm font-semibold text-white hover:bg-red-500 disabled:opacity-40"
          >
            Execute End-of-Day Wipe
          </button>
        </section>
      </div>

      {statusMsg && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
          {errorMsg}
        </div>
      )}
    </div>
  );
}
