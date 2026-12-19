import { useState } from 'react';
import { CameraZoneSchema, type CameraStatus, type CameraZone } from '@trinetra/shared';
import { CheckCircle2, Settings2 } from 'lucide-react';
import { verificationApi } from '../lib/verificationApi';
import { useTrinetraStore } from '../store/useTrinetraStore';
import { StatusTag } from './CivicChrome';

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
    setMsg(`Approved camera ${camId} in zone ${zone}.`);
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
    <section className="flex flex-col bg-[var(--bg-surface)]">
      <div className="px-4 sm:px-5 py-3 bg-[var(--bg-recessed)] border-b border-[var(--border-hairline)] flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Settings2 className="w-3.5 h-3.5 text-[var(--text-primary)]" />
          <h2 className="font-mono-tech text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-primary)]">
            Camera Registry &amp; Zone Assignment
          </h2>
        </div>
        {pendingPairings.length > 0 && (
          <StatusTag tone="amber" mono>
            {pendingPairings.length} pairing
          </StatusTag>
        )}
      </div>

      <div className="p-4 space-y-3">
        {pendingPairings.length > 0 && (
          <div className="border border-[#FDE68A] border-l-[3px] border-l-[#B45309] bg-[#FFFBEB] dark:bg-amber-950/30 dark:border-amber-800 p-3 space-y-2">
            <div className="font-mono-tech text-[10px] font-semibold uppercase tracking-[0.06em] text-[#B45309] dark:text-amber-300">
              Pending Browser Camera Pairing Requests
            </div>
            {pendingPairings.map((p) => (
              <div
                key={p.code}
                className="flex flex-wrap items-center justify-between gap-2 bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-2 text-xs"
              >
                <div>
                  <span className="font-mono-tech text-sm font-bold text-[#B45309] dark:text-amber-300">
                    {p.code}
                  </span>{' '}
                  <span className="text-[var(--text-muted)]">({p.label})</span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <input
                    type="text"
                    placeholder="cam-id"
                    value={pairCamIds[p.code] ?? `cam-${p.code.slice(0, 3)}`}
                    onChange={(e) => setPairCamIds({ ...pairCamIds, [p.code]: e.target.value })}
                    className="w-24 h-7 px-2 font-mono-tech text-[11px] bg-[var(--bg-canvas)] border border-[var(--border-hairline)] rounded-[2px] text-[var(--text-primary)]"
                  />
                  <select
                    value={pairZones[p.code] ?? 'QUEUE'}
                    onChange={(e) =>
                      setPairZones({ ...pairZones, [p.code]: e.target.value as CameraZone })
                    }
                    className="h-7 px-2 font-mono-tech text-[11px] bg-[var(--bg-canvas)] border border-[var(--border-hairline)] rounded-[2px] text-[var(--text-primary)]"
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
                    className="h-7 px-2.5 inline-flex items-center gap-1 bg-[#166534] hover:bg-[#14532D] text-white text-[10.5px] font-semibold uppercase rounded-[2px]"
                  >
                    <CheckCircle2 className="w-3 h-3" /> Approve
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="divide-y divide-[var(--border-hairline)] border border-[var(--border-hairline)]">
          {cameras.map((cam) => (
            <div
              key={cam.camera_id}
              className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)]"
            >
              <div className="flex items-center gap-2">
                <span className="font-mono-tech font-semibold text-[var(--text-primary)]">
                  {cam.camera_id}
                </span>
                <StatusTag tone="slate" mono>
                  {cam.source}
                </StatusTag>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={cam.zone}
                  onChange={(e) => void updateZone(cam.camera_id, e.target.value as CameraZone)}
                  className="h-7 px-2 font-mono-tech text-[11px] bg-[var(--bg-canvas)] border border-[var(--border-hairline)] rounded-[2px] text-[var(--text-primary)]"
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
                  className="h-7 px-2 font-mono-tech text-[11px] bg-[var(--bg-canvas)] border border-[var(--border-hairline)] rounded-[2px] text-[var(--text-primary)]"
                >
                  <option value="online">online</option>
                  <option value="paused">paused</option>
                  <option value="offline">offline</option>
                </select>
              </div>
            </div>
          ))}
        </div>

        {msg && (
          <div className="text-[11px] font-mono-tech text-[#166534] dark:text-emerald-300">
            {msg}
          </div>
        )}
      </div>
    </section>
  );
}
