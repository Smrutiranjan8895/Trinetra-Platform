import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { TrackState } from '@trinetra/shared';
import {
  Activity,
  ArrowRight,
  Lock,
  LogOut,
  Moon,
  RefreshCw,
  ShieldAlert,
  Sun,
  User,
} from 'lucide-react';
import { useThemeStore } from '../store/useThemeStore';
import { useTrinetraStore } from '../store/useTrinetraStore';

export type TagTone = 'forest' | 'amber' | 'crimson' | 'navy' | 'brass' | 'slate';

const TAG_STYLES: Record<TagTone, string> = {
  forest:
    'text-[#147A58] bg-[#ECFDF5] border-[#A7F3D0] dark:text-emerald-300 dark:bg-emerald-950/50 dark:border-emerald-800',
  amber:
    'text-[#B45309] bg-[#FFFBEB] border-[#FDE68A] dark:text-amber-300 dark:bg-amber-950/50 dark:border-amber-800',
  crimson:
    'text-[#B91C1C] bg-[#FEF2F2] border-[#FECACA] dark:text-red-300 dark:bg-red-950/50 dark:border-red-800',
  navy:
    'text-[#0F2440] bg-[#EFF6FF] border-[#BFDBFE] dark:text-blue-200 dark:bg-blue-950/50 dark:border-blue-800',
  brass:
    'text-[#8A631D] bg-[#FEFCE8] border-[#E7CE8A] dark:text-amber-200 dark:bg-amber-950/40 dark:border-amber-700',
  slate:
    'text-[#475569] bg-[#F8FAFC] border-[#DCE3EC] dark:text-slate-300 dark:bg-slate-800/70 dark:border-slate-700',
};

export function StatusTag({
  tone = 'slate',
  mono = false,
  children,
}: {
  tone?: TagTone;
  mono?: boolean;
  children: ReactNode;
}) {
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.05em] border rounded-[4px] whitespace-nowrap shrink-0 ${
        TAG_STYLES[tone]
      } ${mono ? 'font-mono-tech' : ''}`}
    >
      {children}
    </span>
  );
}

export function getTrackStateTone(state: string): TagTone {
  switch (state) {
    case 'VERIFIED':
    case 'VOTED':
    case 'CLEAR':
    case 'COMPLETED':
      return 'forest';
    case 'FLAGGED':
    case 'DENIED':
    case 'ALERT':
      return 'crimson';
    case 'QUEUE':
    case 'REVIEW':
    case 'AWAITING_FALLBACK':
      return 'amber';
    case 'INSIDE':
    case 'ACTIVE':
      return 'navy';
    default:
      return 'slate';
  }
}

/** Official Trinetra Shield + Eye + Laurel Crest (no tricolor). */
export function TrinetraEmblem({ size = 40 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 44 44"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      {/* Left & right gold laurel arcs */}
      <path
        d="M9 32C5.2 27.6 4 21 5.8 14.8M11.5 35.5C9.2 33.8 7.5 31.6 6.4 29"
        stroke="#B08432"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path
        d="M35 32C38.8 27.6 40 21 38.2 14.8M32.5 35.5C34.8 33.8 36.5 31.6 37.6 29"
        stroke="#B08432"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      {/* Sovereign shield */}
      <path
        d="M22 5L10 9.6V19.6C10 27.8 15.2 34.4 22 36.8C28.8 34.4 34 27.8 34 19.6V9.6L22 5Z"
        className="fill-[#0F2440] stroke-[#B08432] dark:fill-[#162238]"
        strokeWidth="1.6"
      />
      {/* Inner crest outline */}
      <path
        d="M22 8.2L13 11.7V19.5C13 26 16.9 31.3 22 33.4C27.1 31.3 31 26 31 19.5V11.7L22 8.2Z"
        fill="#FFFFFF"
        fillOpacity="0.96"
      />
      {/* Optical eye */}
      <path
        d="M14.5 19C16.5 15.6 19.1 14.2 22 14.2C24.9 14.2 27.5 15.6 29.5 19C27.5 22.4 24.9 23.8 22 23.8C19.1 23.8 16.5 22.4 14.5 19Z"
        stroke="#0F2440"
        strokeWidth="1.5"
      />
      <circle cx="22" cy="19" r="2.6" fill="#B08432" />
      <circle cx="22" cy="19" r="1" fill="#0F2440" />
      {/* Ballot slot */}
      <rect x="17" y="27" width="10" height="1.8" rx="0.9" fill="#0F2440" />
    </svg>
  );
}

export function ThemeToggle() {
  const theme = useThemeStore((s) => s.theme);
  const toggleTheme = useThemeStore((s) => s.toggleTheme);

  return (
    <button
      type="button"
      onClick={toggleTheme}
      title={`Switch to ${theme === 'light' ? 'Dark' : 'Light'} Theme`}
      className="h-7 px-2.5 inline-flex items-center gap-1.5 text-[11px] font-medium border rounded-[5px] border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
    >
      {theme === 'light' ? (
        <>
          <Moon className="w-3.5 h-3.5 text-[var(--text-muted)]" />
          <span className="hidden sm:inline">Dark</span>
        </>
      ) : (
        <>
          <Sun className="w-3.5 h-3.5 text-[#EAB308]" />
          <span className="hidden sm:inline">Light</span>
        </>
      )}
    </button>
  );
}

export function useLiveClock(): string {
  const [clock, setClock] = useState(() =>
    new Date().toLocaleTimeString('en-IN', { hour12: false }),
  );
  useEffect(() => {
    const id = window.setInterval(() => {
      setClock(new Date().toLocaleTimeString('en-IN', { hour12: false }));
    }, 1000);
    return () => window.clearInterval(id);
  }, []);
  return clock;
}

export function InstitutionalMasthead({
  subtitle,
  rightSlot,
}: {
  subtitle: string;
  rightSlot?: ReactNode;
}) {
  const userId = useTrinetraStore((s) => s.userId);
  const role = useTrinetraStore((s) => s.role);
  const wsConnected = useTrinetraStore((s) => s.wsConnected);
  const sessions = useTrinetraStore((s) => s.sessions);
  const logout = useTrinetraStore((s) => s.logout);
  const refreshAll = useTrinetraStore((s) => s.refreshAll);

  const pendingCoApprovals = sessions.filter((s) => s.status === 'AWAITING_FALLBACK').length;

  return (
    <header className="bg-[var(--bg-surface)] border-b border-[var(--border-hairline)] shrink-0">
      <div className="mx-auto max-w-[1600px] px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-4">
        {/* Left: Crest + Official Title */}
        <Link to="/" className="flex items-center gap-3.5 min-w-0 group">
          <TrinetraEmblem size={42} />
          <div className="min-w-0">
            <div className="text-[16px] sm:text-[18px] font-bold tracking-[0.04em] uppercase text-[var(--text-primary)] leading-tight">
              TRINETRA · MULTI-BIOMETRIC VOTING SYSTEM
            </div>
            <div className="text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--text-muted)] mt-0.5">
              {subtitle}
            </div>
            <div className="mt-1 inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[4px] bg-[var(--bg-recessed)] border border-[var(--border-hairline)] text-[10px] font-mono-tech text-[var(--text-secondary)]">
              <Lock className="w-3 h-3 text-[var(--accent-brass)]" />
              POLLING STATION TERMINAL (PS-042) · VERIFICATION ZONE
            </div>
          </div>
        </Link>

        {/* Right: Multi-chip institutional status + actions */}
        <div className="flex flex-col items-end gap-1.5 shrink-0">
          <div className="flex flex-wrap items-center justify-end gap-1.5">
            {userId && (
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[5px] border text-[10.5px] font-mono-tech font-medium ${
                  wsConnected
                    ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#147A58] dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-300'
                    : 'bg-[#FFFBEB] border-[#FDE68A] text-[#B45309] dark:bg-amber-950/40 dark:border-amber-800 dark:text-amber-300'
                }`}
              >
                <Activity className="w-3 h-3" />
                {wsConnected ? 'REAL-TIME WEBSOCKET SYNCED' : 'WEBSOCKET RECONNECTING'}
              </span>
            )}
            <span className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] text-[10.5px] font-mono-tech text-[var(--text-secondary)]">
              BALLOT ZONE: ISOLATED (TOKEN-ONLY BRIDGE)
            </span>
            {rightSlot}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-1.5">
            {userId && (
              <>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] text-[10.5px] font-mono-tech text-[var(--text-primary)]">
                  <User className="w-3 h-3 text-[var(--text-muted)]" />
                  {role === 'presiding_officer' ? 'PRESIDING' : 'OFFICER'}: {userId.toUpperCase()}
                </span>
                {pendingCoApprovals > 0 && (
                  <span className="inline-flex items-center px-2.5 py-1 rounded-[5px] border border-[#FDE68A] bg-[#FFFBEB] text-[10.5px] font-mono-tech font-semibold text-[#B45309] dark:bg-amber-950/40 dark:border-amber-800 dark:text-amber-300">
                    CO-APPROVALS PENDING: {pendingCoApprovals}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => void refreshAll()}
                  className="h-7 px-2.5 inline-flex items-center gap-1 text-[11px] font-medium text-[var(--text-primary)] bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[5px] hover:bg-[var(--bg-hover)]"
                >
                  <RefreshCw className="w-3 h-3 text-[var(--text-muted)]" />
                  Refresh
                </button>
              </>
            )}
            <ThemeToggle />
            {userId && (
              <button
                type="button"
                onClick={logout}
                className="h-7 px-2.5 inline-flex items-center gap-1 text-[11px] font-medium text-[var(--text-primary)] bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[5px] hover:border-[#B91C1C] hover:text-[#B91C1C]"
              >
                <LogOut className="w-3 h-3 text-[var(--text-muted)]" />
                Log Out
              </button>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}

export function ZoneBoundaryStrip({ occupancy }: { occupancy: number }) {
  const clock = useLiveClock();
  const voters = useTrinetraStore((s) => s.voters);
  const sessions = useTrinetraStore((s) => s.sessions);
  const alerts = useTrinetraStore((s) => s.alerts);
  const workerOnline = useTrinetraStore((s) => s.workerOnline);

  const verifiedCount = voters.filter((v) => v.voted === 1).length +
    sessions.filter((s) => s.status === 'COMPLETED').length;
  const pendingCoApprovals = sessions.filter((s) => s.status === 'AWAITING_FALLBACK').length;
  const openAlerts = alerts.filter((a) => a.status === 'OPEN').length;

  return (
    <div className="bg-[var(--bg-recessed)] border-b border-[var(--border-hairline)] shrink-0">
      <div className="mx-auto max-w-[1600px] px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-x-5 gap-y-1 text-[11px] font-mono-tech text-[var(--text-muted)]">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
          <span>
            VOTING AREA OCCUPANCY: <strong className="text-[var(--text-primary)]">{occupancy} / 12</strong>
          </span>
          <span>
            TOTAL VERIFIED: <strong className="text-[#147A58] dark:text-emerald-300">{verifiedCount}</strong>
          </span>
          <span>
            PENDING CO-APPROVALS:{' '}
            <strong className="text-[var(--text-primary)]">{pendingCoApprovals}</strong>
          </span>
          <span>
            ACTIVE SECURITY ALERTS:{' '}
            <strong className={openAlerts > 0 ? 'text-[#B91C1C] dark:text-red-300' : 'text-[var(--text-primary)]'}>
              {openAlerts}
            </strong>
          </span>
        </div>
        <div className="flex items-center gap-3">
          <span>
            ML WORKER:{' '}
            <strong className={workerOnline ? 'text-[#147A58] dark:text-emerald-300' : 'text-[#B45309] dark:text-amber-300'}>
              {workerOnline ? 'ONLINE' : 'STANDBY'}
            </strong>
          </span>
          <span className="opacity-40">|</span>
          <span className="font-semibold text-[var(--text-primary)]">{clock} IST</span>
        </div>
      </div>
    </div>
  );
}

const PIPELINE_STATES: TrackState[] = ['QUEUE', 'VERIFIED', 'INSIDE', 'VOTED', 'EXITED'];

export function PipelineBar() {
  const tracks = useTrinetraStore((s) => s.tracks);
  const stateFilter = useTrinetraStore((s) => s.stateFilter);
  const setStateFilter = useTrinetraStore((s) => s.setStateFilter);

  const counts: Record<TrackState, number> = {
    QUEUE: 0,
    VERIFIED: 0,
    INSIDE: 0,
    VOTED: 0,
    EXITED: 0,
    FLAGGED: 0,
  };
  for (const t of tracks) {
    counts[t.state] = (counts[t.state] ?? 0) + 1;
  }

  return (
    <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[8px] p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      <div className="flex items-center justify-between mb-3">
        <span className="text-[11px] font-bold uppercase tracking-[0.06em] text-[var(--text-primary)]">
          Live State Machine Pipeline
        </span>
        <span className="inline-flex items-center gap-1.5 text-[10px] font-mono-tech font-semibold text-[#B91C1C] dark:text-red-300">
          <span className="w-1.5 h-1.5 rounded-full bg-[#B91C1C] dark:bg-red-400" />
          LIVE
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {PIPELINE_STATES.map((st, idx) => {
          const active = stateFilter === st;
          const isPositive = st === 'VERIFIED' || st === 'VOTED';
          return (
            <div key={st} className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setStateFilter(active ? null : st)}
                className={`px-3 py-1.5 rounded-[6px] border text-[11px] font-mono-tech font-semibold transition-colors inline-flex items-center gap-1.5 ${
                  active
                    ? 'bg-[var(--accent-primary)] border-[var(--accent-primary)] text-[var(--accent-primary-fg)]'
                    : isPositive && counts[st] > 0
                      ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#147A58] dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-300'
                      : 'bg-[var(--bg-recessed)] border-[var(--border-hairline)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    active ? 'bg-current' : isPositive ? 'bg-[#147A58]' : 'bg-[#64748B]'
                  }`}
                />
                {st} ({counts[st]})
              </button>
              {idx < PIPELINE_STATES.length - 1 && (
                <ArrowRight className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
              )}
            </div>
          );
        })}

        <div className="h-5 w-px bg-[var(--border-hairline)] mx-1 hidden sm:block" />

        <button
          type="button"
          onClick={() => setStateFilter(stateFilter === 'FLAGGED' ? null : 'FLAGGED')}
          className={`px-3 py-1.5 rounded-[6px] border text-[11px] font-mono-tech font-semibold inline-flex items-center gap-1.5 transition-colors ${
            stateFilter === 'FLAGGED'
              ? 'bg-[#B91C1C] border-[#B91C1C] text-white'
              : counts.FLAGGED > 0
                ? 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C] dark:bg-red-950/40 dark:border-red-800 dark:text-red-300'
                : 'bg-[var(--bg-recessed)] border-[var(--border-hairline)] text-[var(--text-muted)] hover:bg-[var(--bg-hover)]'
          }`}
        >
          <ShieldAlert className="w-3.5 h-3.5" />
          FLAGGED ({counts.FLAGGED})
        </button>
      </div>
    </div>
  );
}

export function CivicFooter({ zoneLabel = 'VERIFICATION ZONE ONLY' }: { zoneLabel?: string }) {
  return (
    <footer className="bg-[var(--bg-surface)] border-t border-[var(--border-hairline)] px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[10.5px] font-mono-tech text-[var(--text-muted)] shrink-0">
      <span>TRINETRA · PROTOTYPE ELECTION INFRASTRUCTURE · {zoneLabel}</span>
      <span>DPDP ACT 2023 COMPLIANT SIMULATION · BALLOT SECRECY ENFORCED</span>
    </footer>
  );
}
