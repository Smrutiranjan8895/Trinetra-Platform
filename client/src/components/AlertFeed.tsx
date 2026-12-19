import { AlertTriangle, Bell, Check, ArrowUpRight } from 'lucide-react';
import { verificationApi } from '../lib/verificationApi';
import { useTrinetraStore } from '../store/useTrinetraStore';

const LEVEL_STYLES = {
  INFO: 'border-sky-500/40 bg-sky-500/10 text-sky-200',
  REVIEW: 'border-amber-500/50 bg-amber-500/15 text-amber-200',
  ALERT: 'border-red-500/60 bg-red-500/15 text-red-200',
};

export function AlertFeed({ allowResolve }: { allowResolve: boolean }) {
  const token = useTrinetraStore((s) => s.token);
  const alerts = useTrinetraStore((s) => s.alerts);
  const refreshAll = useTrinetraStore((s) => s.refreshAll);

  const act = async (alertId: string, action: 'ack' | 'resolve' | 'escalate') => {
    if (!token) return;
    await verificationApi.actOnAlert(token, alertId, action);
    await refreshAll();
  };

  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Bell className="h-4 w-4 text-amber-400" />
          <h2 className="text-base font-semibold text-white">Security &amp; Re-ID Alert Feed</h2>
        </div>
        <span className="text-xs text-slate-400">
          {alerts.filter((a) => a.status === 'OPEN').length} open
        </span>
      </div>

      {alerts.length === 0 ? (
        <p className="py-6 text-center text-sm text-slate-500">No alerts raised.</p>
      ) : (
        <div className="max-h-80 space-y-2.5 overflow-y-auto pr-1">
          {alerts.map((a) => (
            <div key={a.alert_id} className={`rounded-xl border p-3 text-sm ${LEVEL_STYLES[a.level]}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span className="font-semibold">{a.level}</span>
                  <span className="font-mono text-xs">{a.kind}</span>
                  {a.track_id && (
                    <span className="rounded bg-black/30 px-1.5 py-0.5 font-mono text-xs">
                      {a.track_id}
                    </span>
                  )}
                </div>
                <span className="rounded bg-black/30 px-2 py-0.5 text-[11px] font-medium">
                  {a.status}
                </span>
              </div>

              {a.evidence.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2 text-xs opacity-90">
                  {a.evidence.map((ev, idx) => (
                    <span key={idx} className="rounded bg-black/25 px-2 py-0.5 font-mono">
                      cam={ev.camera_id ?? '?'} sim={ev.score?.toFixed(2) ?? '-'} ref=
                      {ev.frame_ref ?? '-'}
                    </span>
                  ))}
                </div>
              )}

              {a.status !== 'RESOLVED' && (
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {a.status === 'OPEN' && (
                    <button
                      type="button"
                      onClick={() => void act(a.alert_id, 'ack')}
                      className="inline-flex items-center gap-1 rounded bg-white/10 px-2.5 py-1 text-xs font-medium hover:bg-white/20"
                    >
                      <Check className="h-3 w-3" /> Acknowledge
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void act(a.alert_id, 'escalate')}
                    className="inline-flex items-center gap-1 rounded bg-white/10 px-2.5 py-1 text-xs font-medium hover:bg-white/20"
                  >
                    <ArrowUpRight className="h-3 w-3" /> Escalate
                  </button>
                  {allowResolve && (
                    <button
                      type="button"
                      onClick={() => void act(a.alert_id, 'resolve')}
                      className="inline-flex items-center gap-1 rounded bg-emerald-500/25 px-2.5 py-1 text-xs font-medium text-emerald-200 hover:bg-emerald-500/35"
                    >
                      Resolve
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
