import { Link } from 'react-router-dom';
import { ArrowRight, Camera, Lock, MonitorCheck, Shield, UserCheck, Vote } from 'lucide-react';
import {
  CivicFooter,
  StatusTag,
  ThemeToggle,
  TrinetraEmblem,
} from '../components/CivicChrome';

const TERMINALS = [
  {
    to: '/officer',
    code: 'TERM-01',
    title: 'Polling Officer Console',
    desc: 'Voter lookup, biometric verification dossier, Y/N fingerprint simulator, live track registry & anomaly feed.',
    icon: UserCheck,
    zone: 'Verification Zone',
    tone: 'navy' as const,
  },
  {
    to: '/presiding',
    code: 'TERM-02',
    title: 'Presiding Officer Command Center',
    desc: 'KPI telemetry, manual fallback co-approval, Camera Registry, supervised token resets, audit log & end-of-day purge.',
    icon: Shield,
    zone: 'Verification Zone',
    tone: 'brass' as const,
  },
  {
    to: '/kiosk',
    code: 'TERM-03',
    title: 'Voter Guidance Kiosk',
    desc: 'High-contrast accessible instruction terminal driven via WebSocket. Zero scores or identity details shown.',
    icon: MonitorCheck,
    zone: 'Verification Zone',
    tone: 'slate' as const,
  },
  {
    to: '/camera',
    code: 'TERM-04',
    title: 'Optical Camera Node',
    desc: 'Browser camera pairing via 6-digit code for phones and laptops streaming frames to the Re-ID pipeline.',
    icon: Camera,
    zone: 'Verification Zone',
    tone: 'slate' as const,
  },
  {
    to: '/booth',
    code: 'TERM-05',
    title: 'Isolated Electronic Ballot Unit',
    desc: 'Physically and logically separated voting booth talking solely to Ballot Service (:4001) via single-use token.',
    icon: Vote,
    zone: 'Ballot Zone (Isolated)',
    tone: 'forest' as const,
  },
];

export function HomePage() {
  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <header className="bg-[var(--bg-surface)] border-b border-[var(--border-hairline)]">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <TrinetraEmblem size={38} />
            <div>
              <div className="flex items-center gap-2.5">
                <span className="text-[16px] font-bold tracking-[0.08em] uppercase">
                  TRINETRA · MULTI-BIOMETRIC VOTING SYSTEM
                </span>
                <StatusTag tone="navy" mono>
                  PS-042
                </StatusTag>
              </div>
              <div className="text-[11.5px] text-[var(--text-muted)]">
                Evidence-Fusion Biometric Verification &amp; Anonymous Ballot Infrastructure
              </div>
            </div>
          </div>
          <ThemeToggle />
        </div>
      </header>

      <div className="bg-[var(--bg-recessed)] border-b border-[var(--border-hairline)]">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-tech text-[var(--text-muted)]">
          <span className="inline-flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-[var(--accent-brass)]" />
            TWO-ZONE ARCHITECTURAL SEPARATION: VERIFICATION (:4000) ⇄ SINGLE-USE TOKEN ⇄ BALLOT
            (:4001)
          </span>
          <span className="text-[#147A58] dark:text-emerald-300 font-semibold">
            NO IDENTITY JOIN POSSIBLE
          </span>
        </div>
      </div>

      <main className="flex-1 mx-auto w-full max-w-6xl px-4 sm:px-6 py-10">
        <div className="mb-8">
          <div className="font-mono-tech text-[10.5px] font-semibold uppercase tracking-[0.1em] text-[var(--accent-brass)]">
            Station Terminal Directory
          </div>
          <h1 className="font-serif-editorial text-2xl sm:text-3xl font-semibold mt-1 text-[var(--text-primary)]">
            Select Polling Station Role or Device Terminal
          </h1>
          <p className="mt-2 max-w-3xl text-[13px] text-[var(--text-muted)] leading-relaxed">
            Biometric verification (Face + Liveness + Fingerprint) is definitive; multi-camera Re-ID
            tracking is strictly advisory. Ballots are encrypted and flushed in shuffled batches
            with zero timestamps or voter links.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {TERMINALS.map((t) => {
            const Icon = t.icon;
            return (
              <Link
                key={t.to}
                to={t.to}
                className="group bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[8px] shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-5 flex flex-col justify-between hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)] transition-colors"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-4">
                    <span className="font-mono-tech text-[10.5px] font-semibold text-[var(--text-muted)]">
                      {t.code}
                    </span>
                    <StatusTag tone={t.tone} mono>
                      {t.zone}
                    </StatusTag>
                  </div>

                  <div className="flex items-start gap-3">
                    <div className="p-2.5 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] text-[var(--text-primary)] shrink-0">
                      <Icon className="w-5 h-5" />
                    </div>
                    <div>
                      <h2 className="text-[15px] font-bold text-[var(--text-primary)] group-hover:underline">
                        {t.title}
                      </h2>
                      <p className="mt-1 text-[12px] leading-relaxed text-[var(--text-muted)]">
                        {t.desc}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-5 pt-3 border-t border-[var(--border-hairline)] flex items-center justify-between font-mono-tech text-[11px] font-semibold text-[var(--text-primary)]">
                  <span>OPEN {t.to.toUpperCase()}</span>
                  <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-1" />
                </div>
              </Link>
            );
          })}
        </div>
      </main>

      <CivicFooter zoneLabel="STATION TERMINAL DIRECTORY" />
    </div>
  );
}
