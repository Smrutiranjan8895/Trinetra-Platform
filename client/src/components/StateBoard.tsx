import type { TrackState } from '@trinetra/shared';
import { CheckCircle2, XCircle } from 'lucide-react';
import { verificationApi } from '../lib/verificationApi';
import { useTrinetraStore } from '../store/useTrinetraStore';

const ALL_STATES: TrackState[] = ['QUEUE', 'VERIFIED', 'INSIDE', 'VOTED', 'EXITED', 'FLAGGED'];

const STATE_BADGE: Record<TrackState, string> = {
  QUEUE: 'bg-slate-800 text-slate-200 border-slate-700',
  VERIFIED: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/40',
  INSIDE: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/40',
  VOTED: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
  EXITED: 'bg-slate-700/40 text-slate-300 border-slate-600',
  FLAGGED: 'bg-red-500/20 text-red-300 border-red-500/50',
};

export function StateBoard() {
  const token = useTrinetraStore((s) => s.token);
  const tracks = useTrinetraStore((s) => s.tracks);
  const refreshAll = useTrinetraStore((s) => s.refreshAll);

  const counts = ALL_STATES.reduce(
    (acc, st) => {
      acc[st] = tracks.filter((t) => t.state === st).length;
      return acc;
    },
    {} as Record<TrackState, number>,
  );

  const occupancyInside = counts.INSIDE + counts.VOTED;

  const handleResolve = async (trackId: string, action: 'clear' | 'deny') => {
    if (!token) return;
    await verificationApi.resolveTrack(token, trackId, action);
    await refreshAll();
  };

  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-white">Live Track State Board</h2>
        <span className="rounded-full border border-indigo-500/40 bg-indigo-500/15 px-3 py-1 text-xs font-medium text-indigo-300">
          Voting Area Occupancy: {occupancyInside}
        </span>
      </div>

      <div className="mb-4 grid grid-cols-3 gap-2 sm:grid-cols-6">
        {ALL_STATES.map((st) => (
          <div key={st} className={`rounded-xl border px-3 py-2 text-center ${STATE_BADGE[st]}`}>
            <div className="text-lg font-bold">{counts[st]}</div>
            <div className="text-[11px] font-medium tracking-wide">{st}</div>
          </div>
        ))}
      </div>

      {tracks.length === 0 ? (
        <p className="py-6 text-center text-sm text-slate-500">
          No active person tracks yet. Sightings or sessions will appear here.
        </p>
      ) : (
        <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
          {tracks.map((t) => (
            <div
              key={t.track_id}
              className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2 text-sm"
            >
              <div className="flex items-center gap-3">
                <span className="font-mono font-semibold text-white">{t.track_id}</span>
                <span
                  className={`rounded-md border px-2 py-0.5 text-xs font-medium ${STATE_BADGE[t.state]}`}
                >
                  {t.state}
                </span>
                <span className="text-xs text-slate-400">
                  {t.last_camera_id ? `cam: ${t.last_camera_id}` : 'no camera'} · v{t.version}
                </span>
              </div>

              {t.state === 'FLAGGED' && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleResolve(t.track_id, 'clear')}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/20 px-2.5 py-1 text-xs font-medium text-emerald-300 hover:bg-emerald-500/30"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Clear
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleResolve(t.track_id, 'deny')}
                    className="inline-flex items-center gap-1 rounded-lg bg-red-500/20 px-2.5 py-1 text-xs font-medium text-red-300 hover:bg-red-500/30"
                  >
                    <XCircle className="h-3.5 w-3.5" /> Deny
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
