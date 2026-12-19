import { CheckCircle2, XCircle } from 'lucide-react';
import { verificationApi } from '../lib/verificationApi';
import { useTrinetraStore } from '../store/useTrinetraStore';
import { getTrackStateTone, StatusTag } from './CivicChrome';

export function StateBoard() {
  const token = useTrinetraStore((s) => s.token);
  const tracks = useTrinetraStore((s) => s.tracks);
  const stateFilter = useTrinetraStore((s) => s.stateFilter);
  const setStateFilter = useTrinetraStore((s) => s.setStateFilter);
  const loadTrackIntoDesk = useTrinetraStore((s) => s.loadTrackIntoDesk);
  const sessions = useTrinetraStore((s) => s.sessions);
  const refreshAll = useTrinetraStore((s) => s.refreshAll);

  const filtered = stateFilter ? tracks.filter((t) => t.state === stateFilter) : tracks;

  const handleResolve = async (trackId: string, action: 'clear' | 'deny') => {
    if (!token) return;
    await verificationApi.resolveTrack(token, trackId, action);
    await refreshAll();
  };

  return (
    <section className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[8px] shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden">
      <div className="px-4 py-3 border-b border-[var(--border-hairline)] flex items-center justify-between">
        <div className="flex items-center gap-2">
          <h3 className="text-[11px] font-bold uppercase tracking-[0.06em] text-[var(--text-primary)]">
            Live Track Registry
          </h3>
          {stateFilter && (
            <button
              type="button"
              onClick={() => setStateFilter(null)}
              className="font-mono-tech text-[10px] text-[#B91C1C] dark:text-red-300 hover:underline"
            >
              [Clear: {stateFilter}]
            </button>
          )}
        </div>
        <span className="font-mono-tech text-[10px] text-[var(--text-muted)]">
          {filtered.length} tracked
        </span>
      </div>

      {filtered.length === 0 ? (
        <div className="px-4 py-8 text-center text-[11.5px] text-[var(--text-muted)]">
          No tracks in register yet.
        </div>
      ) : (
        <div className="overflow-x-auto max-h-64 overflow-y-auto">
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 bg-[var(--bg-recessed)] border-b border-[var(--border-hairline)]">
              <tr className="text-[10px] font-semibold uppercase tracking-[0.04em] text-[var(--text-muted)]">
                <th className="py-2 px-3">Track ID</th>
                <th className="py-2 px-3">Camera</th>
                <th className="py-2 px-3">Time</th>
                <th className="py-2 px-3">State</th>
                <th className="py-2 px-3 text-right">Act</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)] text-[11px]">
              {filtered.map((t) => {
                const linkedSession = sessions.find((s) => s.track_id === t.track_id);
                const updatedText = t.last_seen_ms
                  ? new Date(t.last_seen_ms).toLocaleTimeString('en-IN', { hour12: false })
                  : '—';

                return (
                  <tr key={t.track_id} className="hover:bg-[var(--bg-hover)]">
                    <td className="py-2 px-3 font-mono-tech font-semibold text-[var(--text-primary)]">
                      {t.track_id}
                    </td>
                    <td className="py-2 px-3 font-mono-tech text-[var(--text-muted)]">
                      {t.last_camera_id ?? '—'}
                    </td>
                    <td className="py-2 px-3 font-mono-tech text-[var(--text-muted)]">
                      {updatedText}
                    </td>
                    <td className="py-2 px-3">
                      <StatusTag tone={getTrackStateTone(t.state)} mono>
                        {t.state}
                      </StatusTag>
                    </td>
                    <td className="py-2 px-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {t.state === 'FLAGGED' && (
                          <>
                            <button
                              type="button"
                              title="Clear track"
                              onClick={() => void handleResolve(t.track_id, 'clear')}
                              className="text-[#147A58] hover:opacity-80"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              title="Deny track"
                              onClick={() => void handleResolve(t.track_id, 'deny')}
                              className="text-[#B91C1C] hover:opacity-80"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => loadTrackIntoDesk(t.track_id, linkedSession?.voter_id)}
                          className="text-[10.5px] font-semibold text-[var(--text-primary)] hover:underline"
                        >
                          Load
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
