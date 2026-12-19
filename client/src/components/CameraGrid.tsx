import { verificationApi } from '../lib/verificationApi';
import { useTrinetraStore } from '../store/useTrinetraStore';
import { useLiveClock } from './CivicChrome';

function StandbyViewport({ cameraId }: { cameraId: string }) {
  return (
    <div className="aspect-video w-full bg-[#EEF2F6] dark:bg-[#0E1626] relative flex items-center justify-center overflow-hidden">
      <svg className="absolute inset-0 w-full h-full opacity-50" viewBox="0 0 240 135">
        <defs>
          <pattern id={`grid-${cameraId}`} width="24" height="24" patternUnits="userSpaceOnUse">
            <path d="M 24 0 L 0 0 0 24" fill="none" stroke="#CBD5E1" strokeWidth="0.6" />
          </pattern>
        </defs>
        <rect width="240" height="135" fill={`url(#grid-${cameraId})`} />
      </svg>
      <div className="absolute top-2.5 left-2.5 w-3 h-3 border-t border-l border-[#94A3B8]" />
      <div className="absolute top-2.5 right-2.5 w-3 h-3 border-t border-r border-[#94A3B8]" />
      <div className="absolute bottom-2.5 left-2.5 w-3 h-3 border-b border-l border-[#94A3B8]" />
      <div className="absolute bottom-2.5 right-2.5 w-3 h-3 border-b border-r border-[#94A3B8]" />
      <span className="relative z-10 px-2.5 py-1 rounded-[4px] bg-[var(--bg-surface)] border border-[var(--border-strong)] font-mono-tech text-[10px] font-semibold tracking-[0.08em] text-[var(--text-muted)]">
        SIGNAL STANDBY
      </span>
    </div>
  );
}

export function CameraGrid({ title = 'Multi-Camera Re-ID' }: { title?: string }) {
  const token = useTrinetraStore((s) => s.token);
  const cameras = useTrinetraStore((s) => s.cameras);
  const clock = useLiveClock();

  const onlineCount = cameras.filter((c) => c.status === 'online').length;

  return (
    <section className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[8px] shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-4">
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-[11px] font-bold uppercase tracking-[0.06em] text-[var(--text-primary)]">
          {title}
        </h2>
        <span className="inline-flex items-center gap-1.5 font-mono-tech text-[10px] font-semibold text-[#B91C1C] dark:text-red-300">
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              onlineCount > 0 ? 'bg-[#147A58]' : 'bg-[#B91C1C]'
            }`}
          />
          {onlineCount > 0 ? `${onlineCount} LIVE` : 'STANDBY'}
        </span>
      </div>

      {cameras.length === 0 ? (
        <div className="py-10 text-center text-[12px] text-[var(--text-muted)] border border-dashed border-[var(--border-strong)] rounded-[6px]">
          No cameras registered yet. Pair a camera on <code>/camera</code>.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {cameras.map((cam) => {
            const isOnline = cam.status === 'online';
            return (
              <div
                key={cam.camera_id}
                className="relative overflow-hidden rounded-[6px] border border-[var(--border-hairline)] bg-[#0E1726]"
              >
                {/* Top Left & Top Right Viewport Badges */}
                <div className="absolute top-2 left-2 z-20 px-2 py-0.5 rounded-[4px] bg-[#0F2440]/85 text-white font-mono-tech text-[9.5px] font-semibold uppercase">
                  {cam.camera_id}
                </div>
                <div className="absolute top-2 right-2 z-20 px-2 py-0.5 rounded-[4px] bg-black/65 text-white font-mono-tech text-[9.5px] font-semibold uppercase">
                  {cam.zone}
                </div>

                {isOnline && token ? (
                  <div className="aspect-video w-full relative">
                    <img
                      src={verificationApi.mjpegUrl(cam.camera_id, token)}
                      alt={`Live stream ${cam.camera_id}`}
                      className="h-full w-full object-cover"
                    />
                  </div>
                ) : (
                  <StandbyViewport cameraId={cam.camera_id} />
                )}

                {/* Bottom Telemetry Bar */}
                <div className="absolute bottom-2 left-2 right-2 z-20 flex items-center justify-between text-[9.5px] font-mono-tech">
                  <span className="px-1.5 py-0.5 rounded-[3px] bg-black/65 text-slate-100">
                    {isOnline ? 'LIVE · 4 FPS' : cam.status.toUpperCase()}
                  </span>
                  <span className="px-1.5 py-0.5 rounded-[3px] bg-black/65 text-slate-100">
                    {clock}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
