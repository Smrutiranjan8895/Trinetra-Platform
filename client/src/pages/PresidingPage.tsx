import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTrinetraStore } from '../store/useTrinetraStore';
import { LoginCard } from '../components/LoginCard';
import { VerificationConsole } from '../components/VerificationConsole';
import { StateBoard } from '../components/StateBoard';
import { AlertFeed } from '../components/AlertFeed';
import { CameraGrid } from '../components/CameraGrid';
import { CameraManager } from '../components/CameraManager';
import { EvidenceFusionMatrix } from '../components/EvidenceFusionMatrix';
import {
  AuditLogCard,
  GovernanceControlCard,
  PresidingOverviewCard,
} from '../components/PresidingControls';
import {
  CivicFooter,
  InstitutionalMasthead,
  PipelineBar,
  ZoneBoundaryStrip,
} from '../components/CivicChrome';

export function PresidingPage() {
  const token = useTrinetraStore((s) => s.token);
  const userId = useTrinetraStore((s) => s.userId);
  const role = useTrinetraStore((s) => s.role);
  const voters = useTrinetraStore((s) => s.voters);
  const tracks = useTrinetraStore((s) => s.tracks);
  const sessions = useTrinetraStore((s) => s.sessions);
  const alerts = useTrinetraStore((s) => s.alerts);
  const logout = useTrinetraStore((s) => s.logout);
  const refreshAll = useTrinetraStore((s) => s.refreshAll);
  const connectAdminWs = useTrinetraStore((s) => s.connectAdminWs);

  const [tab, setTab] = useState<'command' | 'desk'>('command');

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
        <InstitutionalMasthead subtitle="Presiding Officer Command Center · Access Denied" />
        <div className="flex-1 flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-[var(--bg-surface)] border border-[#FECACA] rounded-[8px] p-6 text-center space-y-4">
            <h1 className="text-lg font-bold text-[#B91C1C] dark:text-red-300">
              Presiding Officer Role Required
            </h1>
            <p className="text-[12.5px] text-[var(--text-muted)]">
              Signed in as <code className="font-mono-tech">{userId}</code> ({role}). Sign out and
              log in as a Presiding Officer to access co-approval, Camera Registry, and end-of-day
              controls.
            </p>
            <div className="flex justify-center gap-3">
              <Link
                to="/officer"
                className="h-9 px-4 inline-flex items-center text-[11px] font-semibold uppercase bg-[var(--bg-recessed)] border border-[var(--border-strong)] rounded-[5px]"
              >
                Officer View
              </Link>
              <button
                type="button"
                onClick={logout}
                className="h-9 px-4 text-[11px] font-semibold uppercase bg-[#B91C1C] text-white rounded-[5px]"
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
  const capacityPct = Math.min(100, Math.round((occupancy / 12) * 100));
  const verifiedTotal =
    voters.filter((v) => v.voted === 1).length +
    sessions.filter((s) => s.status === 'COMPLETED').length;
  const ballotsCast = voters.filter((v) => v.voted === 1).length;
  const openAlerts = alerts.filter((a) => a.status === 'OPEN');
  const redCount = openAlerts.filter((a) => a.level === 'ALERT').length;
  const yellowCount = openAlerts.filter((a) => a.level === 'REVIEW').length;

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <InstitutionalMasthead
        subtitle="Presiding Officer Command Center · Station PS-042"
        rightSlot={
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setTab('command')}
              className={`px-2.5 py-1 rounded-[5px] text-[10.5px] font-semibold uppercase border ${
                tab === 'command'
                  ? 'bg-[var(--accent-primary)] border-[var(--accent-primary)] text-[var(--accent-primary-fg)]'
                  : 'bg-[var(--bg-surface)] border-[var(--border-hairline)] text-[var(--text-primary)]'
              }`}
            >
              Command Center
            </button>
            <button
              type="button"
              onClick={() => setTab('desk')}
              className={`px-2.5 py-1 rounded-[5px] text-[10.5px] font-semibold uppercase border ${
                tab === 'desk'
                  ? 'bg-[var(--accent-primary)] border-[var(--accent-primary)] text-[var(--accent-primary-fg)]'
                  : 'bg-[var(--bg-surface)] border-[var(--border-hairline)] text-[var(--text-primary)]'
              }`}
            >
              Verification Desk
            </button>
          </div>
        }
      />

      <ZoneBoundaryStrip occupancy={occupancy} />

      <main className="flex-1 mx-auto w-full max-w-[1600px] px-4 sm:px-6 py-4 space-y-4">
        {/* Top 4 KPI Cards */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[8px] p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex items-end justify-between">
            <div>
              <div className="text-[10.5px] font-bold uppercase tracking-[0.05em] text-[var(--text-muted)]">
                Total Verified Voters
              </div>
              <div className="mt-1.5 font-mono-tech text-3xl font-bold text-[var(--text-primary)]">
                {verifiedTotal}
              </div>
              <div className="mt-1 text-[11px] font-medium text-[#147A58] dark:text-emerald-300">
                Verification Zone cleared
              </div>
            </div>
            <svg width="76" height="32" viewBox="0 0 76 32" fill="none" aria-hidden="true">
              <path
                d="M2 26 C14 26, 18 16, 30 19 C42 22, 48 10, 60 12 C66 13, 70 6, 74 4"
                stroke="#147A58"
                strokeWidth="2"
                fill="none"
              />
            </svg>
          </div>

          <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[8px] p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <div className="text-[10.5px] font-bold uppercase tracking-[0.05em] text-[var(--text-muted)]">
              Currently Inside Voting Zone
            </div>
            <div className="mt-1.5 font-mono-tech text-3xl font-bold text-[#147A58] dark:text-emerald-300">
              {occupancy}{' '}
              <span className="text-lg font-medium text-[var(--text-muted)]">/ 12</span>
            </div>
            <div className="mt-2 flex items-center gap-3">
              <div className="flex-1 h-2 rounded-full bg-[var(--bg-recessed)] overflow-hidden">
                <div className="h-full bg-[#147A58]" style={{ width: `${capacityPct}%` }} />
              </div>
              <span className="font-mono-tech text-[10.5px] text-[var(--text-muted)]">
                Capacity: {capacityPct}%
              </span>
            </div>
          </div>

          <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[8px] p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <div className="text-[10.5px] font-bold uppercase tracking-[0.05em] text-[var(--text-muted)]">
              Total Anonymous Ballots Cast
            </div>
            <div className="mt-1.5 font-mono-tech text-3xl font-bold text-[var(--text-primary)]">
              {ballotsCast}
            </div>
            <div className="mt-1 text-[11px] text-[var(--text-muted)]">
              Verified Anonymous Token Consumed
            </div>
          </div>

          <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[8px] p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <div className="text-[10.5px] font-bold uppercase tracking-[0.05em] text-[var(--text-muted)]">
              Security &amp; Re-ID Alerts
            </div>
            <div
              className={`mt-1.5 font-mono-tech text-3xl font-bold ${
                openAlerts.length > 0
                  ? 'text-[#B91C1C] dark:text-red-300'
                  : 'text-[var(--text-primary)]'
              }`}
            >
              {openAlerts.length} ACTIVE
            </div>
            <div className="mt-1 text-[11px] text-[#B91C1C] dark:text-red-300">
              {redCount} Alert, {yellowCount} Review
            </div>
          </div>
        </section>

        {tab === 'command' ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <div className="lg:col-span-3 space-y-4">
              <PresidingOverviewCard />
              <CameraManager />
              <GovernanceControlCard />
            </div>

            <div className="lg:col-span-5 space-y-4">
              <CameraGrid title="Live Multi-Camera Re-ID Viewports" />
              <EvidenceFusionMatrix />
            </div>

            <div className="lg:col-span-4 space-y-4">
              <AlertFeed allowResolve={true} title="Critical Alerts & Re-ID Conflicts" />
              <AuditLogCard />
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <PipelineBar />
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              <div className="lg:col-span-5">
                <VerificationConsole />
              </div>
              <div className="lg:col-span-7">
                <StateBoard />
              </div>
            </div>
          </div>
        )}
      </main>

      <CivicFooter />
    </div>
  );
}
