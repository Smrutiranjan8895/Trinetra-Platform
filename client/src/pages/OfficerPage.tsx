import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useTrinetraStore } from '../store/useTrinetraStore';
import { LoginCard } from '../components/LoginCard';
import { VerificationConsole } from '../components/VerificationConsole';
import { StateBoard } from '../components/StateBoard';
import { AlertFeed } from '../components/AlertFeed';
import { CameraGrid } from '../components/CameraGrid';
import {
  CivicFooter,
  CivicTopRule,
  InstitutionalMasthead,
  PipelineBar,
  ZoneBoundaryStrip,
} from '../components/CivicChrome';

export function OfficerPage() {
  const token = useTrinetraStore((s) => s.token);
  const role = useTrinetraStore((s) => s.role);
  const tracks = useTrinetraStore((s) => s.tracks);
  const refreshAll = useTrinetraStore((s) => s.refreshAll);
  const connectAdminWs = useTrinetraStore((s) => s.connectAdminWs);

  useEffect(() => {
    if (!token) return;
    void refreshAll();
    return connectAdminWs();
  }, [token, refreshAll, connectAdminWs]);

  if (!token) {
    return <LoginCard title="Polling Officer Login" />;
  }

  const occupancy = tracks.filter((t) => t.state === 'INSIDE' || t.state === 'VOTED').length;

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <CivicTopRule />

      <InstitutionalMasthead
        subtitle="Polling Officer Console · Station PS-042"
        rightSlot={
          role === 'presiding_officer' ? (
            <Link
              to="/presiding"
              className="h-8 px-3 inline-flex items-center text-[11px] font-semibold uppercase tracking-[0.05em] bg-[var(--accent-primary)] text-[var(--accent-primary-fg)] rounded-[2px] hover:bg-[var(--accent-primary-hover)]"
            >
              Presiding View
            </Link>
          ) : null
        }
      />

      <ZoneBoundaryStrip occupancy={occupancy} />
      <PipelineBar />

      <main className="flex-1 grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[var(--border-hairline)]">
        <div className="lg:col-span-7 flex flex-col divide-y divide-[var(--border-hairline)] bg-[var(--bg-surface)]">
          <VerificationConsole />
          <StateBoard />
        </div>

        <div className="lg:col-span-5 flex flex-col divide-y divide-[var(--border-hairline)] bg-[var(--bg-canvas)]">
          <CameraGrid />
          <AlertFeed allowResolve={role === 'presiding_officer'} />
        </div>
      </main>

      <CivicFooter />
    </div>
  );
}
