import { useState } from 'react';
import { AlertTriangle, Eye, X } from 'lucide-react';
import { verificationApi, type AlertSummary } from '../lib/verificationApi';
import { useTrinetraStore } from '../store/useTrinetraStore';
import { StatusTag } from './CivicChrome';

export function AlertFeed({ allowResolve }: { allowResolve: boolean }) {
  const token = useTrinetraStore((s) => s.token);
  const alerts = useTrinetraStore((s) => s.alerts);
  const refreshAll = useTrinetraStore((s) => s.refreshAll);

  const [inspected, setInspected] = useState<AlertSummary | null>(null);

  const act = async (alertId: string, action: 'ack' | 'resolve' | 'escalate') => {
    if (!token) return;
    await verificationApi.actOnAlert(token, alertId, action);
    setInspected(null);
    await refreshAll();
  };

  const openCount = alerts.filter((a) => a.status === 'OPEN').length;

  return (
    <section className="flex-1 flex flex-col bg-[var(--bg-surface)]">
      <div className="px-4 sm:px-5 py-3 bg-[var(--bg-recessed)] border-b border-[var(--border-hairline)] flex items-center justify-between">
        <div className="flex items-center gap-2">
          <AlertTriangle className="w-3.5 h-3.5 text-[var(--accent-brass)]" />
          <h2 className="font-mono-tech text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-primary)]">
            Security &amp; Re-ID Alert Register
          </h2>
        </div>
        <StatusTag tone={openCount > 0 ? 'amber' : 'slate'} mono>
          {openCount} open
        </StatusTag>
      </div>

      {alerts.length === 0 ? (
        <div className="px-5 py-10 text-center text-[12px] text-[var(--text-muted)]">
          No alerts recorded. Advisory Re-ID flags and biometric exceptions will appear here.
        </div>
      ) : (
        <div className="divide-y divide-[var(--border-hairline)] max-h-[28rem] overflow-y-auto">
          {alerts.map((a) => {
            const leftStripe =
              a.level === 'ALERT'
                ? 'border-l-[#991B1B]'
                : a.level === 'REVIEW'
                  ? 'border-l-[#B45309]'
                  : 'border-l-[#0B1F3A] dark:border-l-slate-400';
            const tone = a.level === 'ALERT' ? 'crimson' : a.level === 'REVIEW' ? 'amber' : 'navy';
            const firstEv = a.evidence[0];

            return (
              <div
                key={a.alert_id}
                className={`p-4 border-l-[3px] ${leftStripe} hover:bg-[var(--bg-hover)] transition-colors space-y-2`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <StatusTag tone={tone} mono>
                      {a.level}
                    </StatusTag>
                    {a.track_id && (
                      <span className="font-mono-tech text-[11px] font-semibold text-[var(--text-primary)]">
                        {a.track_id}
                      </span>
                    )}
                    <span className="font-mono-tech text-[10px] text-[var(--text-muted)]">
                      ({a.status})
                    </span>
                  </div>
                  <span className="font-mono-tech text-[10px] text-[var(--text-muted)]">
                    {new Date(a.created_ms).toLocaleTimeString('en-IN', { hour12: false })} IST
                  </span>
                </div>

                <p className="text-[12px] font-semibold text-[var(--text-primary)]">{a.kind}</p>

                <div className="flex items-center justify-between pt-1 gap-2">
                  <span className="font-mono-tech text-[10px] text-[var(--text-muted)] truncate">
                    {firstEv
                      ? `Similarity: ${firstEv.score?.toFixed(2) ?? '—'} · ${firstEv.camera_id ?? 'system'}`
                      : 'System / State Transition Alert'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setInspected(a)}
                    className="h-7 px-2.5 inline-flex items-center gap-1 text-[11px] font-medium text-[var(--text-primary)] bg-[var(--bg-surface)] border border-[var(--border-strong)] rounded-[2px] hover:bg-[var(--bg-recessed)] shrink-0"
                  >
                    <Eye className="w-3 h-3" />
                    Inspect Evidence
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Slide-Over Inspect Evidence Drawer */}
      {inspected && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="fixed inset-0 bg-[#0B1F3A]/40" onClick={() => setInspected(null)} />
          <div className="relative z-10 w-full max-w-lg bg-[var(--bg-surface)] h-full border-l border-[var(--border-strong)] flex flex-col">
            <div className="px-5 py-4 bg-[var(--bg-recessed)] border-b border-[var(--border-hairline)] flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono-tech text-[11px] text-[var(--text-muted)]">
                    {inspected.alert_id.slice(0, 14)}
                  </span>
                  <StatusTag
                    tone={
                      inspected.level === 'ALERT'
                        ? 'crimson'
                        : inspected.level === 'REVIEW'
                          ? 'amber'
                          : 'navy'
                    }
                    mono
                  >
                    {inspected.level}
                  </StatusTag>
                </div>
                <h3 className="font-serif-editorial text-[17px] font-semibold text-[var(--text-primary)] mt-1">
                  {inspected.kind}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setInspected(null)}
                className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-5 overflow-y-auto flex-1">
              <div className="p-3 bg-[#FFFBEB] border border-[#FDE68A] border-l-[3px] border-l-[#B45309] text-[11.5px] text-[#78350F] flex items-start gap-2.5 dark:bg-amber-950/40 dark:border-amber-800 dark:text-amber-200">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#B45309]" />
                <span>
                  <strong>Re-ID is advisory — biometric verification is definitive.</strong> Alone,
                  appearance tracking cannot automatically block a voter.
                </span>
              </div>

              <div className="border border-[var(--border-hairline)] divide-y divide-[var(--border-hairline)] text-[12px]">
                <div className="px-3.5 py-2 flex justify-between">
                  <span className="text-[var(--text-muted)]">Track ID</span>
                  <span className="font-mono-tech font-semibold">{inspected.track_id ?? '—'}</span>
                </div>
                <div className="px-3.5 py-2 flex justify-between">
                  <span className="text-[var(--text-muted)]">Status</span>
                  <span className="font-mono-tech font-semibold">{inspected.status}</span>
                </div>
                <div className="px-3.5 py-2 flex justify-between">
                  <span className="text-[var(--text-muted)]">Recorded At</span>
                  <span className="font-mono-tech">
                    {new Date(inspected.created_ms).toLocaleString('en-IN')}
                  </span>
                </div>
              </div>

              {inspected.evidence.length > 0 ? (
                <div className="space-y-3">
                  <div className="font-mono-tech text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
                    Attached Evidence References
                  </div>
                  {inspected.evidence.map((ev, idx) => (
                    <div
                      key={idx}
                      className="border border-[var(--border-hairline)] p-3.5 bg-[var(--bg-canvas)] space-y-2"
                    >
                      <div className="flex justify-between text-[11px]">
                        <span className="font-mono-tech text-[var(--text-muted)]">
                          Camera: <strong className="text-[var(--text-primary)]">{ev.camera_id ?? '—'}</strong>
                        </span>
                        <span className="font-mono-tech text-[var(--text-muted)]">
                          Frame: <strong className="text-[var(--text-primary)]">{ev.frame_ref ?? '—'}</strong>
                        </span>
                      </div>
                      {typeof ev.score === 'number' && (
                        <>
                          <div className="flex justify-between text-[11px]">
                            <span className="text-[var(--text-muted)]">Similarity Score</span>
                            <span className="font-mono-tech font-semibold text-[var(--text-primary)]">
                              {ev.score.toFixed(2)} ({Math.round(ev.score * 100)}%)
                            </span>
                          </div>
                          <div className="w-full h-2 bg-[var(--bg-recessed)]">
                            <div
                              className={
                                inspected.level === 'ALERT' ? 'h-full bg-[#991B1B]' : 'h-full bg-[#B45309]'
                              }
                              style={{ width: `${Math.max(0, Math.min(100, Math.round(ev.score * 100)))}%` }}
                            />
                          </div>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[12px] text-[var(--text-muted)]">
                  No optical frame references attached to this state-machine alert.
                </p>
              )}
            </div>

            {inspected.status !== 'RESOLVED' && (
              <div className="px-5 py-3.5 bg-[var(--bg-recessed)] border-t border-[var(--border-hairline)] flex items-center justify-end gap-2">
                {inspected.status === 'OPEN' && (
                  <button
                    type="button"
                    onClick={() => void act(inspected.alert_id, 'ack')}
                    className="h-8 px-3 text-[11px] font-medium text-[var(--text-primary)] bg-[var(--bg-surface)] border border-[var(--border-strong)] rounded-[2px] hover:bg-[var(--bg-hover)]"
                  >
                    Acknowledge
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void act(inspected.alert_id, 'escalate')}
                  className="h-8 px-3 text-[11px] font-medium text-[#991B1B] bg-[var(--bg-surface)] border border-[#991B1B] rounded-[2px] hover:bg-[#FEF2F2] dark:text-red-300 dark:border-red-700"
                >
                  Escalate
                </button>
                {allowResolve && (
                  <button
                    type="button"
                    onClick={() => void act(inspected.alert_id, 'resolve')}
                    className="h-8 px-3.5 text-[11px] font-semibold text-[var(--accent-primary-fg)] bg-[var(--accent-primary)] rounded-[2px] hover:bg-[var(--accent-primary-hover)]"
                  >
                    Resolve
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
