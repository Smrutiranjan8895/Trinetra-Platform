import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CameraZoneSchema, type CameraStatus, type CameraZone } from '@trinetra/shared';
import { CheckCircle2 } from 'lucide-react';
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
    setMsg(`Approved ${camId} (${zone}).`);
    await refreshAll();
  };

  const updateZone = async (cameraId: string, zone: CameraZone) => {
    if (!token) return;
    await verificationApi.updateCamera(token, cameraId, { zone });
    await refreshAll();
  };

  const toggleOnline = async (cameraId: string, current: CameraStatus) => {
    if (!token) return;
    const next: CameraStatus = current === 'online' ? 'paused' : 'online';
    await verificationApi.updateCamera(token, cameraId, { status: next });
    await refreshAll();
  };

  return (
    <section className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[8px] shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-4 space-y-3">
      <h2 className="text-[11px] font-bold uppercase tracking-[0.06em] text-[var(--text-primary)]">
        Camera &amp; Zone Registry (ML Re-ID)
      </h2>

      {pendingPairings.length > 0 && (
        <div className="rounded-[6px] border border-[#FDE68A] bg-[#FFFBEB] dark:bg-amber-950/30 dark:border-amber-800 p-2.5 space-y-2">
          <div className="font-mono-tech text-[10px] font-semibold uppercase text-[#B45309] dark:text-amber-300">
            Pending Pairing Requests
          </div>
          {pendingPairings.map((p) => (
            <div key={p.code} className="space-y-1.5 rounded-[5px] bg-[var(--bg-surface)] p-2 border border-[var(--border-hairline)] text-xs">
              <div className="flex justify-between">
                <span className="font-mono-tech font-bold text-[#B45309] dark:text-amber-300">
                  {p.code}
                </span>
                <span className="text-[var(--text-muted)]">{p.label}</span>
              </div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={pairCamIds[p.code] ?? `cam-${p.code.slice(0, 3)}`}
                  onChange={(e) => setPairCamIds({ ...pairCamIds, [p.code]: e.target.value })}
                  className="w-24 h-7 px-2 font-mono-tech text-[11px] bg-[var(--bg-recessed)] border border-[var(--border-hairline)] rounded-[4px]"
                />
                <select
                  value={pairZones[p.code] ?? 'QUEUE'}
                  onChange={(e) =>
                    setPairZones({ ...pairZones, [p.code]: e.target.value as CameraZone })
                  }
                  className="flex-1 h-7 px-1.5 font-mono-tech text-[11px] bg-[var(--bg-recessed)] border border-[var(--border-hairline)] rounded-[4px]"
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
                  className="h-7 px-2 inline-flex items-center gap-1 bg-[#147A58] text-white text-[10.5px] font-semibold rounded-[4px]"
                >
                  <CheckCircle2 className="w-3 h-3" /> Approve
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="space-y-2.5">
        {cameras.map((cam) => {
          const isOnline = cam.status === 'online';
          return (
            <div key={cam.camera_id} className="flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => void toggleOnline(cam.camera_id, cam.status)}
                  aria-label={`Toggle ${cam.camera_id}`}
                  className={`relative w-9 h-5 rounded-full transition-colors shrink-0 ${
                    isOnline ? 'bg-[#147A58]' : 'bg-[var(--border-strong)]'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white transition-transform ${
                      isOnline ? 'translate-x-4' : 'translate-x-0'
                    }`}
                  />
                </button>
                <div className="min-w-0">
                  <div className="font-mono-tech font-semibold text-[11.5px] text-[var(--text-primary)] truncate">
                    {cam.camera_id}
                  </div>
                  <div className="font-mono-tech text-[9.5px] text-[var(--text-muted)] truncate">
                    {cam.status.toUpperCase()} · {cam.source.toUpperCase()}
                  </div>
                </div>
              </div>

              <select
                value={cam.zone}
                onChange={(e) => void updateZone(cam.camera_id, e.target.value as CameraZone)}
                className="h-7 px-2 font-mono-tech text-[10.5px] bg-[var(--bg-recessed)] border border-[var(--border-hairline)] rounded-[4px] text-[var(--text-primary)]"
              >
                {CameraZoneSchema.options.map((z) => (
                  <option key={z} value={z}>
                    {z}
                  </option>
                ))}
              </select>
            </div>
          );
        })}
      </div>

      {msg && (
        <div className="text-[11px] font-mono-tech text-[#147A58] dark:text-emerald-300">
          {msg}
        </div>
      )}

      <Link
        to="/camera"
        target="_blank"
        className="w-full h-8 inline-flex items-center justify-center rounded-[5px] border border-[var(--border-strong)] bg-[var(--bg-recessed)] hover:bg-[var(--bg-hover)] text-[10.5px] font-semibold uppercase tracking-[0.04em] text-[var(--text-primary)]"
      >
        Pair New Camera Device
      </Link>
    </section>
  );
}
