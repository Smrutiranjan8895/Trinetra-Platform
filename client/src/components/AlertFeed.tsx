import { useState } from 'react';
import { AlertTriangle, Eye, X } from 'lucide-react';
import { verificationApi, type AlertSummary } from '../lib/verificationApi';
import { useTrinetraStore } from '../store/useTrinetraStore';
import { StatusTag } from './CivicChrome';

export function AlertFeed({
  allowResolve,
  title = 'Security & Anomaly Feed',
}: {
  allowResolve: boolean;
  title?: string;
}) {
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
    <section className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[8px] shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-4 space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-[11px] font-bold uppercase tracking-[0.06em] text-[var(--text-primary)]">
          {title}
        </h2>
        <StatusTag tone={openCount > 0 ? 'crimson' : 'slate'} mono>
          {openCount} open
        </StatusTag>
      </div>

      {alerts.length === 0 ? (
        <div className="py-8 text-center text-[11.5px] text-[var(--text-muted)] border border-dashed border-[var(--border-strong)] rounded-[6px]">
          No active alerts or Re-ID flags.
        </div>
      ) : (
        <div className="space-y-2.5 max-h-96 overflow-y-auto pr-0.5">
          {alerts.map((a) => {
            const cardStyle =
              a.level === 'ALERT'
                ? 'bg-[#FEF2F2] border-[#FECACA] dark:bg-red-950/35 dark:border-red-800'
                : a.level === 'REVIEW'
                  ? 'bg-[#FFFBEB] border-[#FDE68A] dark:bg-amber-950/35 dark:border-amber-800'
                  : 'bg-[var(--bg-recessed)] border-[var(--border-hairline)]';

            const headingColor =
              a.level === 'ALERT'
                ? 'text-[#B91C1C] dark:text-red-300'
                : a.level === 'REVIEW'
                  ? 'text-[#B45309] dark:text-amber-300'
                  : 'text-[var(--text-primary)]';

            const firstEv = a.evidence[0];

            return (
              <div key={a.alert_id} className={`rounded-[6px] border p-3 space-y-2 ${cardStyle}`}>
                <div className="flex items-start justify-between gap-2">
                  <div className={`flex items-center gap-1.5 text-[11px] font-bold ${headingColor}`}>
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {a.level}: {a.kind} {a.track_id ? `(${a.track_id})` : ''}
                    </span>
                  </div>
                  <span className="font-mono-tech text-[9.5px] text-[var(--text-muted)] shrink-0">
                    {a.status}
                  </span>
                </div>

                <div className="text-[11px] text-[var(--text-secondary)]">
                  {firstEv
                    ? `Camera ${firstEv.camera_id ?? '?'} · Similarity ${firstEv.score?.toFixed(2) ?? '—'} · ${new Date(a.created_ms).toLocaleTimeString('en-IN', { hour12: false })}`
                    : `Logged at ${new Date(a.created_ms).toLocaleTimeString('en-IN', { hour12: false })}`}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => setInspected(a)}
                    className="h-7 px-2.5 inline-flex items-center gap-1 rounded-[4px] bg-[var(--bg-surface)] border border-[var(--border-strong)] text-[10.5px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                  >
                    <Eye className="w-3 h-3" />
                    {a.level === 'REVIEW' ? 'Inspect' : 'Inspect Evidence'}
                  </button>
                  {a.status !== 'RESOLVED' && allowResolve && (
                    <button
                      type="button"
                      onClick={() => void act(a.alert_id, 'resolve')}
                      className="h-7 px-2.5 rounded-[4px] bg-[#B91C1C] hover:bg-[#991B1B] text-white text-[10.5px] font-semibold"
                    >
                      Resolve
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Slide-Over Inspect Evidence Drawer */}
      {inspected && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="fixed inset-0 bg-[#0F2440]/40" onClick={() => setInspected(null)} />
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
                <h3 className="text-[16px] font-bold text-[var(--text-primary)] mt-1">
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

            <div className="p-5 space-y-4 overflow-y-auto flex-1">
              <div className="p-3 rounded-[6px] bg-[#FFFBEB] border border-[#FDE68A] text-[11.5px] text-[#78350F] flex items-start gap-2.5 dark:bg-amber-950/40 dark:border-amber-800 dark:text-amber-200">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#B45309]" />
                <span>
                  <strong>Re-ID is advisory — biometric verification is definitive.</strong> Alone,
                  appearance tracking cannot automatically block a voter.
                </span>
              </div>

              <div className="rounded-[6px] border border-[var(--border-hairline)] divide-y divide-[var(--border-hairline)] text-[12px]">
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

              {inspected.evidence.length > 0 && (
                <div className="space-y-2.5">
                  <div className="font-mono-tech text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
                    Attached Evidence References
                  </div>
                  {inspected.evidence.map((ev, idx) => (
                    <div
                      key={idx}
                      className="rounded-[6px] border border-[var(--border-hairline)] p-3.5 bg-[var(--bg-recessed)] space-y-2"
                    >
                      <div className="flex justify-between text-[11px] font-mono-tech">
                        <span>Camera: {ev.camera_id ?? '—'}</span>
                        <span>Frame: {ev.frame_ref ?? '—'}</span>
                      </div>
                      {typeof ev.score === 'number' && (
                        <>
                          <div className="flex justify-between text-[11px]">
                            <span className="text-[var(--text-muted)]">Similarity Score</span>
                            <span className="font-mono-tech font-semibold">
                              {ev.score.toFixed(2)} ({Math.round(ev.score * 100)}%)
                            </span>
                          </div>
                          <div className="w-full h-2 rounded-full bg-[var(--border-hairline)] overflow-hidden">
                            <div
                              className={
                                inspected.level === 'ALERT' ? 'h-full bg-[#B91C1C]' : 'h-full bg-[#B45309]'
                              }
                              style={{ width: `${Math.max(0, Math.min(100, Math.round(ev.score * 100)))}%` }}
                            />
                          </div>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {inspected.status !== 'RESOLVED' && (
              <div className="px-5 py-3.5 bg-[var(--bg-recessed)] border-t border-[var(--border-hairline)] flex items-center justify-end gap-2">
                {inspected.status === 'OPEN' && (
                  <button
                    type="button"
                    onClick={() => void act(inspected.alert_id, 'ack')}
                    className="h-8 px-3 text-[11px] font-semibold bg-[var(--bg-surface)] border border-[var(--border-strong)] rounded-[5px] hover:bg-[var(--bg-hover)]"
                  >
                    Acknowledge
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void act(inspected.alert_id, 'escalate')}
                  className="h-8 px-3 text-[11px] font-semibold text-[#B91C1C] bg-[var(--bg-surface)] border border-[#B91C1C] rounded-[5px] hover:bg-[#FEF2F2] dark:text-red-300 dark:border-red-700"
                >
                  Escalate
                </button>
                {allowResolve && (
                  <button
                    type="button"
                    onClick={() => void act(inspected.alert_id, 'resolve')}
                    className="h-8 px-3.5 text-[11px] font-semibold text-[var(--accent-primary-fg)] bg-[var(--accent-primary)] rounded-[5px]"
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
