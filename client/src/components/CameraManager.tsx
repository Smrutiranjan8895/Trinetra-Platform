import { useState } from 'react';
import { CameraZoneSchema, type CameraStatus, type CameraZone } from '@trinetra/shared';
import { CheckCircle2, Settings2 } from 'lucide-react';
import { verificationApi } from '../lib/verificationApi';
import { useTrinetraStore } from '../store/useTrinetraStore';

export function CameraManager() {
  const token = useTrinetraStore((s) => s.token);
  const cameras = useTrinetraStore((s) => s.cameras);
  const pendingPairings = useTrinetraStore((s) => s.pendingPairings);
  const refreshAll = useTrinetraStore((s) => s.refreshAll);

  const [pairCamIds, setPairCamIds] = useState<Record<string, string>>({});
  const [pairZones, setPairZones] = useState<Record<string, CameraZone>>({});
  const [msg, setMsg] = useState<string | null>(null);

  const approve = async (code: string) => {
    if (!token) return;
    const camId = (pairCamIds[code] ?? `cam-${code.slice(0, 3)}`).trim();
    const zone = pairZones[code] ?? 'QUEUE';
    await verificationApi.approvePairing(token, code, camId, zone);
    setMsg(`Approved camera ${camId} in zone ${zone}`);
    await refreshAll();
  };

  const updateZone = async (cameraId: string, zone: CameraZone) => {
    if (!token) return;
    await verificationApi.updateCamera(token, cameraId, { zone });
    await refreshAll();
  };

  const updateStatus = async (cameraId: string, status: CameraStatus) => {
    if (!token) return;
    await verificationApi.updateCamera(token, cameraId, { status });
    await refreshAll();
  };

  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
      <div className="mb-4 flex items-center gap-2">
        <Settings2 className="h-4 w-4 text-cyan-400" />
        <h2 className="text-base font-semibold text-white">Camera Manager &amp; Zone Assignment</h2>
      </div>

      {pendingPairings.length > 0 && (
        <div className="mb-4 space-y-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3">
          <div className="text-xs font-semibold uppercase tracking-wider text-amber-300">
            Pending Browser Camera Pairing Requests
          </div>
          {pendingPairings.map((p) => (
            <div
              key={p.code}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-950/70 p-2 text-xs"
            >
              <div>
                <span className="font-mono text-sm font-bold text-amber-300">{p.code}</span>{' '}
                <span className="text-slate-300">({p.label})</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  placeholder="cam-id"
                  value={pairCamIds[p.code] ?? `cam-${p.code.slice(0, 3)}`}
                  onChange={(e) => setPairCamIds({ ...pairCamIds, [p.code]: e.target.value })}
                  className="w-28 rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-white"
                />
                <select
                  value={pairZones[p.code] ?? 'QUEUE'}
                  onChange={(e) =>
                    setPairZones({ ...pairZones, [p.code]: e.target.value as CameraZone })
                  }
                  className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-white"
                >
                  {CameraZoneSchema.options.map((z) => (
                    <option key={z} value={z}>
                      {z}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => void approve(p.code)}
                  className="inline-flex items-center gap-1 rounded bg-emerald-500 px-2.5 py-1 font-semibold text-slate-950 hover:bg-emerald-400"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="space-y-2">
        {cameras.map((cam) => (
          <div
            key={cam.camera_id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2 text-xs"
          >
            <div className="flex items-center gap-2">
              <span className="font-mono text-sm font-semibold text-white">{cam.camera_id}</span>
              <span className="rounded bg-slate-800 px-2 py-0.5 text-slate-400">{cam.source}</span>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={cam.zone}
                onChange={(e) => void updateZone(cam.camera_id, e.target.value as CameraZone)}
                className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-cyan-300"
              >
                {CameraZoneSchema.options.map((z) => (
                  <option key={z} value={z}>
                    {z}
                  </option>
                ))}
              </select>
              <select
                value={cam.status}
                onChange={(e) => void updateStatus(cam.camera_id, e.target.value as CameraStatus)}
                className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-slate-200"
              >
                <option value="online">online</option>
                <option value="paused">paused</option>
                <option value="offline">offline</option>
              </select>
            </div>
          </div>
        ))}
      </div>

      {msg && <div className="mt-3 text-xs text-emerald-300">{msg}</div>}
    </section>
  );
}
