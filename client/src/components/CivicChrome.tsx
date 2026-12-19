import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { TrackState } from '@trinetra/shared';
import { ArrowRight, Lock, LogOut, Moon, RefreshCw, ShieldAlert, Sun } from 'lucide-react';
import { useThemeStore } from '../store/useThemeStore';
import { useTrinetraStore } from '../store/useTrinetraStore';

export type TagTone = 'forest' | 'amber' | 'crimson' | 'navy' | 'brass' | 'slate';

const TAG_STYLES: Record<TagTone, string> = {
  forest:
    'text-[#166534] bg-[#F0FDF4] border-[#BBF7D0] dark:text-emerald-300 dark:bg-emerald-950/50 dark:border-emerald-800',
  amber:
    'text-[#B45309] bg-[#FFFBEB] border-[#FDE68A] dark:text-amber-300 dark:bg-amber-950/50 dark:border-amber-800',
  crimson:
    'text-[#991B1B] bg-[#FEF2F2] border-[#FECACA] dark:text-red-300 dark:bg-red-950/50 dark:border-red-800',
  navy:
    'text-[#0B1F3A] bg-[#F1F5F9] border-[#94A3B8] dark:text-slate-200 dark:bg-slate-800 dark:border-slate-600',
  brass:
    'text-[#7C5410] bg-[#FEFCE8] border-[#E7CE8A] dark:text-amber-200 dark:bg-amber-950/40 dark:border-amber-700',
  slate:
    'text-[#475569] bg-[#F8F9FA] border-[#CFD6DE] dark:text-slate-300 dark:bg-slate-900 dark:border-slate-700',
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
      className={`inline-flex items-center px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.06em] border rounded-[2px] whitespace-nowrap shrink-0 ${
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

export function TrinetraEmblem({ size = 28 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <path
        d="M16 2L4 6.5V15.2C4 22.3 9.1 28.4 16 30.2C22.9 28.4 28 22.3 28 15.2V6.5L16 2Z"
        className="stroke-[#0B1F3A] fill-white dark:stroke-[#D4A64A] dark:fill-[#111A2C]"
        strokeWidth="1.6"
      />
      <path
        d="M8.5 14.5C10.5 11.2 13 9.8 16 9.8C19 9.8 21.5 11.2 23.5 14.5C21.5 17.8 19 19.2 16 19.2C13 19.2 10.5 17.8 8.5 14.5Z"
        className="stroke-[#0B1F3A] dark:stroke-[#E8EEF7]"
        strokeWidth="1.4"
      />
      <circle cx="16" cy="14.5" r="2.3" className="fill-[#9A6B16] dark:fill-[#D4A64A]" />
      <rect x="11.5" y="22.5" width="9" height="1.6" className="fill-[#0B1F3A] dark:fill-[#D4A64A]" />
    </svg>
  );
}

export function CivicTopRule() {
  return (
    <div className="h-[3px] w-full flex shrink-0">
      <div className="flex-1 bg-[#D97706]" />
      <div className="flex-1 bg-[#FFFFFF] dark:bg-slate-400" />
      <div className="flex-1 bg-[#15803D]" />
    </div>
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
      className="h-8 px-2.5 inline-flex items-center gap-1.5 text-[11px] font-medium border rounded-[2px] border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
    >
      {theme === 'light' ? (
        <>
          <Moon className="w-3.5 h-3.5 text-[var(--text-muted)]" />
          <span className="hidden sm:inline">Dark</span>
        </>
      ) : (
        <>
          <Sun className="w-3.5 h-3.5 text-[#D4A64A]" />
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
  const logout = useTrinetraStore((s) => s.logout);
  const refreshAll = useTrinetraStore((s) => s.refreshAll);

  return (
    <header className="bg-[var(--bg-surface)] border-b border-[var(--border-hairline)] shrink-0">
      <div className="px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <Link to="/" className="flex items-center gap-3 min-w-0 group">
            <TrinetraEmblem />
            <div className="min-w-0">
              <div className="flex items-center gap-2.5">
                <span className="text-[15px] font-bold tracking-[0.14em] uppercase text-[var(--text-primary)] group-hover:underline">
                  TRINETRA
                </span>
                {userId && (
                  <span
                    className={`hidden sm:inline-flex items-center gap-1.5 text-[10px] font-mono-tech uppercase tracking-[0.06em] px-1.5 py-0.5 border rounded-[2px] ${
                      wsConnected
                        ? 'text-[#166534] bg-[#F0FDF4] border-[#BBF7D0] dark:text-emerald-300 dark:bg-emerald-950/50 dark:border-emerald-800'
                        : 'text-[#B45309] bg-[#FFFBEB] border-[#FDE68A] dark:text-amber-300 dark:bg-amber-950/50 dark:border-amber-800'
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        wsConnected ? 'bg-[#166534] dark:bg-emerald-400' : 'bg-[#B45309]'
                      }`}
                    />
                    {wsConnected ? 'WS Live' : 'Syncing'}
                  </span>
                )}
              </div>
              <div className="font-serif-editorial text-[12px] text-[var(--text-muted)] leading-tight truncate">
                {subtitle}
              </div>
            </div>
          </Link>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {rightSlot}
          {userId && (
            <>
              <div className="hidden md:flex items-center gap-2 pr-3 border-r border-[var(--border-hairline)] text-[11px]">
                <span className="text-[var(--text-muted)]">Officer</span>
                <span className="font-mono-tech font-semibold text-[var(--text-primary)]">
                  {userId}
                </span>
                {role && (
                  <StatusTag tone="navy" mono>
                    {role}
                  </StatusTag>
                )}
              </div>
              <button
                type="button"
                onClick={() => void refreshAll()}
                className="h-8 px-2.5 inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-primary)] bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[2px] hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)] transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                <span className="hidden sm:inline">Refresh</span>
              </button>
            </>
          )}
          <ThemeToggle />
          {userId && (
            <button
              type="button"
              onClick={logout}
              className="h-8 px-2.5 inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-primary)] bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[2px] hover:border-[#991B1B] hover:text-[#991B1B] transition-colors"
            >
              <LogOut className="w-3.5 h-3.5 text-[var(--text-muted)]" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}

export function ZoneBoundaryStrip({ occupancy }: { occupancy: number }) {
  const clock = useLiveClock();
  const workerOnline = useTrinetraStore((s) => s.workerOnline);

  return (
    <div className="bg-[var(--bg-recessed)] border-b border-[var(--border-hairline)] px-4 sm:px-6 py-1.5 shrink-0">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[10.5px] font-mono-tech text-[var(--text-muted)]">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="font-semibold text-[var(--text-primary)]">STATION: PS-042</span>
          <span className="opacity-50">|</span>
          <span className="inline-flex items-center gap-1 text-[var(--text-primary)]">
            <Lock className="w-3 h-3 text-[var(--accent-brass)]" />
            VERIFICATION ZONE <span>(Temporary · Identity-Linked)</span>
          </span>
          <span className="opacity-50 hidden md:inline">|</span>
          <span className="hidden md:inline text-[#7C5410] dark:text-amber-300 font-semibold">
            BRIDGE: SINGLE-USE TOKEN ONLY
          </span>
          <span className="opacity-50 hidden lg:inline">|</span>
          <span className="hidden lg:inline text-[#166534] dark:text-emerald-300">
            BALLOT ZONE: ISOLATED (No Cameras)
          </span>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <span>
            ML:{' '}
            <strong
              className={
                workerOnline
                  ? 'text-[#166534] dark:text-emerald-300'
                  : 'text-[#B45309] dark:text-amber-300'
              }
            >
              {workerOnline ? 'ONLINE' : 'STANDBY'}
            </strong>
          </span>
          <span className="opacity-50">|</span>
          <span>
            OCCUPANCY: <strong className="text-[var(--text-primary)]">{occupancy}</strong>
          </span>
          <span className="opacity-50">|</span>
          <span className="text-[var(--text-primary)] font-semibold">{clock} IST</span>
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
    <div className="bg-[var(--bg-surface)] border-b border-[var(--border-hairline)] px-4 sm:px-6 py-3 shrink-0">
      <div className="flex flex-col lg:flex-row lg:items-center gap-2.5">
        <div className="flex-1 grid grid-cols-2 sm:grid-cols-5 border border-[var(--border-hairline)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--border-hairline)]">
          {PIPELINE_STATES.map((st, idx) => {
            const active = stateFilter === st;
            return (
              <button
                key={st}
                type="button"
                onClick={() => setStateFilter(active ? null : st)}
                className={`relative px-3.5 py-2.5 text-left transition-colors ${
                  active
                    ? 'bg-[var(--accent-primary)] text-[var(--accent-primary-fg)]'
                    : 'bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`text-[10px] font-mono-tech font-semibold tracking-[0.08em] ${
                      active ? 'opacity-80' : 'text-[var(--text-muted)]'
                    }`}
                  >
                    0{idx + 1} · {st}
                  </span>
                  {idx < PIPELINE_STATES.length - 1 && (
                    <ArrowRight
                      className={`w-3 h-3 hidden sm:block ${
                        active ? 'opacity-80' : 'text-[var(--border-strong)]'
                      }`}
                    />
                  )}
                </div>
                <div className="font-mono-tech text-xl font-semibold mt-0.5 tabular-nums">
                  {counts[st]}
                </div>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setStateFilter(stateFilter === 'FLAGGED' ? null : 'FLAGGED')}
          className={`lg:w-36 px-3.5 py-2.5 text-left border transition-colors shrink-0 ${
            stateFilter === 'FLAGGED'
              ? 'bg-[#991B1B] border-[#991B1B] text-white'
              : counts.FLAGGED > 0
                ? 'bg-[#FEF2F2] border-[#991B1B] text-[#991B1B] dark:bg-red-950/40 dark:text-red-300 dark:border-red-700'
                : 'bg-[var(--bg-canvas)] border-[var(--border-hairline)] text-[var(--text-muted)] hover:border-[var(--border-strong)]'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-mono-tech font-semibold tracking-[0.08em]">
              FLAGGED
            </span>
            <ShieldAlert className="w-3.5 h-3.5" />
          </div>
          <div className="font-mono-tech text-xl font-semibold mt-0.5 tabular-nums">
            {counts.FLAGGED}
          </div>
        </button>
      </div>
    </div>
  );
}

export function CivicFooter({ zoneLabel = 'VERIFICATION ZONE ONLY' }: { zoneLabel?: string }) {
  return (
    <footer className="bg-[var(--bg-recessed)] border-t border-[var(--border-hairline)] px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[10.5px] font-mono-tech text-[var(--text-muted)] shrink-0">
      <span>TRINETRA · PROTOTYPE ELECTION INFRASTRUCTURE · {zoneLabel}</span>
      <span>DPDP ACT 2023 COMPLIANT SIMULATION · BALLOT SECRECY ENFORCED</span>
    </footer>
  );
}
