import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useTrinetraStore } from '../store/useTrinetraStore';
import { LoginCard } from '../components/LoginCard';
import { VerificationConsole } from '../components/VerificationConsole';
import { StateBoard } from '../components/StateBoard';
import { AlertFeed } from '../components/AlertFeed';
import { CameraGrid } from '../components/CameraGrid';
import { CameraManager } from '../components/CameraManager';
import { PresidingControls } from '../components/PresidingControls';
import {
  CivicFooter,
  CivicTopRule,
  InstitutionalMasthead,
  PipelineBar,
  ZoneBoundaryStrip,
} from '../components/CivicChrome';

export function PresidingPage() {
  const token = useTrinetraStore((s) => s.token);
  const userId = useTrinetraStore((s) => s.userId);
  const role = useTrinetraStore((s) => s.role);
  const tracks = useTrinetraStore((s) => s.tracks);
  const logout = useTrinetraStore((s) => s.logout);
  const refreshAll = useTrinetraStore((s) => s.refreshAll);
  const connectAdminWs = useTrinetraStore((s) => s.connectAdminWs);

  useEffect(() => {
    if (!token) return;
    void refreshAll();
    return connectAdminWs();
  }, [token, refreshAll, connectAdminWs]);

  if (!token) {
    return <LoginCard title="Presiding Officer Login" />;
  }

  if (role !== 'presiding_officer') {
    return (
      <div className="min-h-screen flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
        <CivicTopRule />
        <InstitutionalMasthead subtitle="Presiding Officer Console · Access Denied" />
        <div className="flex-1 flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-[var(--bg-surface)] border border-[#991B1B] p-6 text-center space-y-4">
            <h1 className="font-serif-editorial text-xl font-semibold text-[#991B1B] dark:text-red-300">
              Presiding Officer Role Required
            </h1>
            <p className="text-[12.5px] text-[var(--text-muted)]">
              Signed in as <code className="font-mono-tech">{userId}</code> ({role}). Sign out and
              authenticate as a Presiding Officer to access co-approval, Camera Manager, and
              end-of-day purge controls.
            </p>
            <div className="flex justify-center gap-3">
              <Link
                to="/officer"
                className="h-9 px-4 inline-flex items-center text-[11px] font-semibold uppercase bg-[var(--bg-recessed)] border border-[var(--border-strong)] rounded-[2px]"
              >
                Officer View
              </Link>
              <button
                type="button"
                onClick={logout}
                className="h-9 px-4 text-[11px] font-semibold uppercase bg-[#991B1B] text-white rounded-[2px]"
              >
                Sign Out
              </button>
            </div>
          </div>
        </div>
        <CivicFooter />
      </div>
    );
  }

  const occupancy = tracks.filter((t) => t.state === 'INSIDE' || t.state === 'VOTED').length;

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <CivicTopRule />

      <InstitutionalMasthead
        subtitle="Presiding Officer Command Console · Station PS-042"
        rightSlot={
          <Link
            to="/officer"
            className="h-8 px-3 inline-flex items-center text-[11px] font-medium bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[2px] hover:bg-[var(--bg-hover)]"
          >
            Officer View
          </Link>
        }
      />

      <ZoneBoundaryStrip occupancy={occupancy} />
      <PipelineBar />
      <PresidingControls />

      <main className="flex-1 grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[var(--border-hairline)]">
        <div className="lg:col-span-7 flex flex-col divide-y divide-[var(--border-hairline)] bg-[var(--bg-surface)]">
          <VerificationConsole />
          <StateBoard />
        </div>

        <div className="lg:col-span-5 flex flex-col divide-y divide-[var(--border-hairline)] bg-[var(--bg-canvas)]">
          <CameraManager />
          <AlertFeed allowResolve={true} />
          <CameraGrid />
        </div>
      </main>

      <CivicFooter />
    </div>
  );
}
