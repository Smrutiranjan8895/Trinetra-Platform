import { Video, VideoOff } from 'lucide-react';
import { verificationApi } from '../lib/verificationApi';
import { useTrinetraStore } from '../store/useTrinetraStore';

export function CameraGrid() {
  const token = useTrinetraStore((s) => s.token);
  const cameras = useTrinetraStore((s) => s.cameras);

  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-base font-semibold text-white">Live Camera Feeds</h2>
        <span className="text-xs text-slate-400">
          {cameras.filter((c) => c.status === 'online').length} / {cameras.length} online
        </span>
      </div>

      {cameras.length === 0 ? (
        <p className="py-6 text-center text-sm text-slate-500">
          No cameras registered yet. Pair a device on <code>/camera</code>.
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {cameras.map((cam) => (
            <div
              key={cam.camera_id}
              className="overflow-hidden rounded-xl border border-slate-800 bg-slate-950"
            >
              <div className="flex items-center justify-between border-b border-slate-800 px-3 py-2 text-xs">
                <div className="flex items-center gap-2 font-mono text-white">
                  {cam.status === 'online' ? (
                    <Video className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <VideoOff className="h-3.5 w-3.5 text-slate-500" />
                  )}
                  {cam.camera_id}
                </div>
                <div className="flex items-center gap-2">
                  <span className="rounded bg-slate-800 px-2 py-0.5 font-medium text-cyan-300">
                    {cam.zone}
                  </span>
                  <span
                    className={`rounded px-1.5 py-0.5 ${
                      cam.status === 'online'
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {cam.status}
                  </span>
                </div>
              </div>
              <div className="flex aspect-video items-center justify-center bg-slate-950">
                {cam.status === 'online' && token ? (
                  <img
                    src={verificationApi.mjpegUrl(cam.camera_id, token)}
                    alt={`Live stream ${cam.camera_id}`}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span className="text-xs text-slate-600">Camera {cam.status}</span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
