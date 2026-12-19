import { useTrinetraStore } from '../store/useTrinetraStore';

export function EvidenceFusionMatrix() {
  const lastFusion = useTrinetraStore((s) => s.lastFusion);
  const recentSightings = useTrinetraStore((s) => s.recentSightings);

  const latestSighting = recentSightings[0];
  const bioPct =
    lastFusion && typeof lastFusion.face_score === 'number'
      ? `${(lastFusion.face_score * 100).toFixed(1)}% Confidence`
      : 'Awaiting Biometric Scan';
  const reidPct = latestSighting
    ? `${(latestSighting.similarity * 100).toFixed(1)}% Spatial Match`
    : 'No Active Re-ID Sighting';

  const outcomeTone =
    lastFusion?.decision === 'CLEAR'
      ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#147A58] dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-300'
      : lastFusion?.decision === 'ALERT' || lastFusion?.decision === 'DENY'
        ? 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C] dark:bg-red-950/40 dark:border-red-800 dark:text-red-300'
        : 'bg-[var(--bg-recessed)] border-[var(--border-hairline)] text-[var(--text-primary)]';

  return (
    <section className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[8px] shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-4">
      <div className="text-[11px] font-bold uppercase tracking-[0.06em] text-[var(--text-primary)] mb-3">
        Evidence-Fusion Decision Matrix
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-11 items-center gap-2">
        <div className="sm:col-span-5 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] p-3 text-center">
          <div className="text-[10.5px] font-semibold text-[var(--text-primary)]">
            Stream A (Face + Liveness + Fingerprint)
          </div>
          <div className="mt-1 font-mono-tech text-[11px] text-[#147A58] dark:text-emerald-300 font-semibold">
            {bioPct} (DEFINITIVE)
          </div>
        </div>

        <div className="sm:col-span-1 text-center font-mono-tech text-[11px] font-bold text-[var(--text-muted)]">
          vs
        </div>

        <div className="sm:col-span-5 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] p-3 text-center">
          <div className="text-[10.5px] font-semibold text-[var(--text-primary)]">
            Stream B (Multi-Camera Re-ID)
          </div>
          <div className="mt-1 font-mono-tech text-[11px] text-[#B45309] dark:text-amber-300 font-semibold">
            {reidPct} (ADVISORY)
          </div>
        </div>
      </div>

      <div className="flex justify-center my-2">
        <div className="h-4 w-px bg-[var(--border-strong)]" />
      </div>

      <div className={`rounded-[6px] border px-4 py-2.5 text-center ${outcomeTone}`}>
        <div className="text-[11px] font-bold uppercase tracking-[0.06em]">
          {lastFusion ? `${lastFusion.bio_outcome} · ${lastFusion.decision}` : 'FUSION ENGINE STANDBY'}
        </div>
        <div className="text-[10.5px] opacity-90 mt-0.5">
          {lastFusion
            ? lastFusion.reason
            : 'Re-ID alone triggers human review only; biometric decision is authoritative.'}
        </div>
      </div>
    </section>
  );
}
