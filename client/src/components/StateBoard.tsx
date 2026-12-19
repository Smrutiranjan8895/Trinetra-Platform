import { CheckCircle2, XCircle } from 'lucide-react';
import { verificationApi } from '../lib/verificationApi';
import { useTrinetraStore } from '../store/useTrinetraStore';
import { getTrackStateTone, StatusTag } from './CivicChrome';

export function StateBoard() {
  const token = useTrinetraStore((s) => s.token);
  const tracks = useTrinetraStore((s) => s.tracks);
  const sessions = useTrinetraStore((s) => s.sessions);
  const stateFilter = useTrinetraStore((s) => s.stateFilter);
  const setStateFilter = useTrinetraStore((s) => s.setStateFilter);
  const loadTrackIntoDesk = useTrinetraStore((s) => s.loadTrackIntoDesk);
  const refreshAll = useTrinetraStore((s) => s.refreshAll);

  const filtered = stateFilter ? tracks.filter((t) => t.state === stateFilter) : tracks;

  const handleResolve = async (trackId: string, action: 'clear' | 'deny') => {
    if (!token) return;
    await verificationApi.resolveTrack(token, trackId, action);
    await refreshAll();
  };

  return (
    <section className="flex-1 flex flex-col bg-[var(--bg-surface)]">
      <div className="px-4 sm:px-5 py-3 bg-[var(--bg-recessed)] border-b border-[var(--border-hairline)] flex items-center justify-between">
        <div className="flex items-center gap-2">
          <h3 className="font-mono-tech text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-primary)]">
            Active Track Register
          </h3>
          {stateFilter && (
            <button
              type="button"
              onClick={() => setStateFilter(null)}
              className="font-mono-tech text-[10px] text-[#991B1B] dark:text-red-300 hover:underline"
            >
              [Clear filter: {stateFilter}]
            </button>
          )}
        </div>
        <span className="font-mono-tech text-[10px] text-[var(--text-muted)]">
          {filtered.length} record(s)
        </span>
      </div>

      {filtered.length === 0 ? (
        <div className="px-5 py-12 text-center text-[12px] text-[var(--text-muted)]">
          Register empty. Active person tracks from cameras or sessions will be listed here.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)] font-mono-tech text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
                <th className="py-2 px-4">Track</th>
                <th className="py-2 px-4">Voter ID</th>
                <th className="py-2 px-4">Current State</th>
                <th className="py-2 px-4">Last Camera</th>
                <th className="py-2 px-4">Updated</th>
                <th className="py-2 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)] text-[11.5px]">
              {filtered.map((t) => {
                const linkedSession = sessions.find((s) => s.track_id === t.track_id);
                const updatedText = t.last_seen_ms
                  ? new Date(t.last_seen_ms).toLocaleTimeString('en-IN', { hour12: false })
                  : '—';

                return (
                  <tr key={t.track_id} className="hover:bg-[var(--bg-hover)]">
                    <td className="py-2.5 px-4 font-mono-tech font-semibold text-[var(--text-primary)]">
                      {t.track_id}
                      <span className="ml-1.5 text-[10px] font-normal text-[var(--text-muted)]">
                        v{t.version}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 font-mono-tech text-[var(--text-muted)]">
                      {linkedSession?.voter_id ?? '—'}
                    </td>
                    <td className="py-2.5 px-4">
                      <StatusTag tone={getTrackStateTone(t.state)} mono>
                        {t.state}
                      </StatusTag>
                    </td>
                    <td className="py-2.5 px-4 font-mono-tech text-[var(--text-muted)]">
                      {t.last_camera_id ?? '—'}
                    </td>
                    <td className="py-2.5 px-4 font-mono-tech text-[var(--text-muted)]">
                      {updatedText}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <div className="inline-flex items-center gap-2">
                        {t.state === 'FLAGGED' && (
                          <>
                            <button
                              type="button"
                              onClick={() => void handleResolve(t.track_id, 'clear')}
                              className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold uppercase bg-[#F0FDF4] text-[#166534] border border-[#BBF7D0] rounded-[2px] hover:bg-emerald-100"
                            >
                              <CheckCircle2 className="w-3 h-3" /> Clear
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleResolve(t.track_id, 'deny')}
                              className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold uppercase bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA] rounded-[2px] hover:bg-red-100"
                            >
                              <XCircle className="w-3 h-3" /> Deny
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => loadTrackIntoDesk(t.track_id, linkedSession?.voter_id)}
                          className="text-[11px] font-medium text-[var(--text-primary)] hover:underline"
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
