import { Link } from 'react-router-dom';
import { Camera, MonitorCheck, Shield, UserCheck, Vote } from 'lucide-react';

const SCREENS = [
  {
    to: '/officer',
    title: 'Polling Officer Console',
    desc: 'Voter lookup, biometric verification, Y/N fingerprint simulator, live tracks & alerts.',
    icon: UserCheck,
    zone: 'Verification Zone',
  },
  {
    to: '/presiding',
    title: 'Presiding Officer Console',
    desc: 'Co-approval overrides, Camera Manager, booth token resets, audit log & end-of-day wipe.',
    icon: Shield,
    zone: 'Verification Zone',
  },
  {
    to: '/kiosk',
    title: 'Voter Kiosk',
    desc: 'High-contrast guided voter prompts over WebSocket. Shows zero scores or identities.',
    icon: MonitorCheck,
    zone: 'Verification Zone',
  },
  {
    to: '/camera',
    title: 'Browser Camera Node',
    desc: 'Pair any phone or laptop camera by code to stream frames to the ML Re-ID pipeline.',
    icon: Camera,
    zone: 'Verification Zone',
  },
  {
    to: '/booth',
    title: 'Anonymous Voting Booth',
    desc: 'Isolated ballot interface communicating solely with Ballot Service (:4001).',
    icon: Vote,
    zone: 'Ballot Zone (Isolated)',
  },
];

export function HomePage() {
  return (
    <div className="mx-auto max-w-5xl px-6 py-14">
      <div className="mb-10">
        <span className="inline-flex items-center rounded-full border border-cyan-500/40 bg-cyan-500/10 px-3 py-1 text-xs font-semibold text-cyan-300">
          TRINETRA PROTOTYPE · TWO-ZONE ARCHITECTURE
        </span>
        <h1 className="mt-4 text-3xl font-bold tracking-tight text-white sm:text-4xl">
          Multi-Biometric &amp; Re-ID Polling Station System
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-slate-400">
          Select a station role or device screen below. Identity verification and camera tracking run
          in the temporary Verification Zone, strictly separated from the anonymous Ballot Zone.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {SCREENS.map((s) => {
          const Icon = s.icon;
          return (
            <Link
              key={s.to}
              to={s.to}
              className="group rounded-2xl border border-slate-800 bg-slate-900/70 p-5 transition hover:border-cyan-500/50 hover:bg-slate-900"
            >
              <div className="mb-3 flex items-center justify-between">
                <div className="rounded-xl bg-slate-800 p-2.5 text-cyan-400 group-hover:bg-cyan-500/15">
                  <Icon className="h-5 w-5" />
                </div>
                <span className="rounded-md bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-slate-300">
                  {s.zone}
                </span>
              </div>
              <h2 className="text-base font-semibold text-white">{s.title}</h2>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-400">{s.desc}</p>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
