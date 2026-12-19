import { Camera } from 'lucide-react';
import { verificationApi } from '../lib/verificationApi';
import { useTrinetraStore } from '../store/useTrinetraStore';
import { StatusTag, useLiveClock } from './CivicChrome';

function OfflineViewfinder({ cameraId }: { cameraId: string }) {
  return (
    <div className="aspect-video w-full bg-[var(--bg-recessed)] relative flex items-center justify-center overflow-hidden">
      <svg className="absolute inset-0 w-full h-full opacity-55" viewBox="0 0 240 135">
        <defs>
          <pattern
            id={`off-grid-${cameraId}`}
            width="24"
            height="24"
            patternUnits="userSpaceOnUse"
          >
            <path d="M 24 0 L 0 0 0 24" fill="none" stroke="#94A3B8" strokeWidth="0.5" />
          </pattern>
        </defs>
        <rect width="240" height="135" fill={`url(#off-grid-${cameraId})`} />
        <line
          x1="120"
          y1="0"
          x2="120"
          y2="135"
          stroke="#94A3B8"
          strokeWidth="0.5"
          strokeDasharray="3 3"
        />
        <line
          x1="0"
          y1="67.5"
          x2="240"
          y2="67.5"
          stroke="#94A3B8"
          strokeWidth="0.5"
          strokeDasharray="3 3"
        />
      </svg>
      <div className="relative z-10 px-2.5 py-1 bg-[var(--bg-surface)] border border-[var(--border-strong)] text-[10px] font-mono-tech font-semibold tracking-[0.12em] text-[var(--text-muted)]">
        SIGNAL OFFLINE
      </div>
    </div>
  );
}

export function CameraGrid() {
  const token = useTrinetraStore((s) => s.token);
  const cameras = useTrinetraStore((s) => s.cameras);
  const clock = useLiveClock();

  const onlineCount = cameras.filter((c) => c.status === 'online').length;

  return (
    <section className="flex flex-col">
      <div className="px-4 sm:px-5 py-3 bg-[var(--bg-recessed)] border-b border-[var(--border-hairline)] flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Camera className="w-3.5 h-3.5 text-[var(--text-primary)]" />
          <h2 className="font-mono-tech text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-primary)]">
            Optical Surveillance Grid
          </h2>
        </div>
        <StatusTag tone={onlineCount > 0 ? 'forest' : 'slate'} mono>
          {onlineCount} / {cameras.length} Online
        </StatusTag>
      </div>

      {cameras.length === 0 ? (
        <div className="px-5 py-10 text-center text-[12px] text-[var(--text-muted)] bg-[var(--bg-surface)]">
          No cameras registered yet. Pair a browser device on <code>/camera</code>.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]">
          {cameras.map((cam, idx) => {
            const isOnline = cam.status === 'online';
            const rightBorder = idx % 2 === 0 ? 'sm:border-r border-[var(--border-hairline)]' : '';
            const bottomBorder =
              idx < cameras.length - 1 ? 'border-b border-[var(--border-hairline)]' : '';

            return (
              <div key={cam.camera_id} className={`${rightBorder} ${bottomBorder}`}>
                <div className="px-3 py-2 bg-[var(--bg-canvas)] border-b border-[var(--border-hairline)] space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-tech text-[11px] font-semibold text-[var(--text-primary)] truncate">
                      {cam.camera_id}
                    </span>
                    <StatusTag tone={isOnline ? 'forest' : 'slate'} mono>
                      {cam.status.toUpperCase()}
                    </StatusTag>
                  </div>
                  <div className="flex items-center justify-between text-[10px] font-mono-tech text-[var(--text-muted)]">
                    <span className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] px-1.5 py-0.5">
                      {cam.zone}
                    </span>
                    <span className="truncate ml-2 uppercase">{cam.source}</span>
                  </div>
                </div>

                {isOnline && token ? (
                  <div className="aspect-video w-full bg-[#0E1726] relative overflow-hidden">
                    <img
                      src={verificationApi.mjpegUrl(cam.camera_id, token)}
                      alt={`Live stream ${cam.camera_id}`}
                      className="h-full w-full object-cover"
                    />
                    <div className="absolute bottom-1.5 left-2.5 right-2.5 flex items-center justify-between text-[9.5px] font-mono-tech text-slate-200 bg-black/50 px-1.5 py-0.5">
                      <span>{clock}</span>
                      <span>OPTICAL · LIVE</span>
                    </div>
                  </div>
                ) : (
                  <OfflineViewfinder cameraId={cam.camera_id} />
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
