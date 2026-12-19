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
      <InstitutionalMasthead
        subtitle="Polling Officer Console · Station PS-042"
        rightSlot={
          role === 'presiding_officer' ? (
            <Link
              to="/presiding"
              className="px-2.5 py-1 rounded-[5px] bg-[var(--accent-primary)] text-[var(--accent-primary-fg)] text-[10.5px] font-semibold uppercase tracking-[0.04em] hover:bg-[var(--accent-primary-hover)]"
            >
              Presiding Command
            </Link>
          ) : null
        }
      />

      <ZoneBoundaryStrip occupancy={occupancy} />

      <main className="flex-1 mx-auto w-full max-w-[1600px] px-4 sm:px-6 py-4 grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-4">
          <VerificationConsole />
        </div>

        <div className="lg:col-span-5 space-y-4">
          <PipelineBar />
          <CameraGrid title="Multi-Camera Re-ID" />
        </div>

        <div className="lg:col-span-3 space-y-4">
          <AlertFeed allowResolve={role === 'presiding_officer'} title="Security & Anomaly Feed" />
          <StateBoard />
        </div>
      </main>

      <CivicFooter />
    </div>
  );
}
