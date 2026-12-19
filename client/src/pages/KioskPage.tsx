import { useEffect, useState } from 'react';
import type { KioskMessagePayload, KioskStep, WsEnvelope } from '@trinetra/shared';
import {
  AlertCircle,
  ArrowRightCircle,
  Camera,
  CheckCircle2,
  Fingerprint,
  Hand,
  Hourglass,
} from 'lucide-react';
import { VZ_WS_URL } from '../lib/env';
import {
  CivicFooter,
  CivicTopRule,
  StatusTag,
  ThemeToggle,
  TrinetraEmblem,
} from '../components/CivicChrome';

const STEP_ACCENT: Record<KioskStep, { border: string; iconBg: string; text: string }> = {
  IDLE: {
    border: 'border-[var(--border-hairline)]',
    iconBg: 'bg-[var(--bg-recessed)] text-[var(--text-primary)]',
    text: 'text-[var(--text-primary)]',
  },
  LOOK_AT_CAMERA: {
    border: 'border-[#0B1F3A] dark:border-[#D4A64A]',
    iconBg: 'bg-[#0B1F3A] text-white dark:bg-[#D4A64A] dark:text-[#0B1220]',
    text: 'text-[#0B1F3A] dark:text-[#E8EEF7]',
  },
  PLACE_FINGER: {
    border: 'border-[#0B1F3A] dark:border-[#D4A64A]',
    iconBg: 'bg-[#0B1F3A] text-white dark:bg-[#D4A64A] dark:text-[#0B1220]',
    text: 'text-[#0B1F3A] dark:text-[#E8EEF7]',
  },
  PROCEED_TO_BOOTH: {
    border: 'border-[#166534]',
    iconBg: 'bg-[#166534] text-white',
    text: 'text-[#166534] dark:text-emerald-300',
  },
  THANK_YOU: {
    border: 'border-[#166534]',
    iconBg: 'bg-[#166534] text-white',
    text: 'text-[#166534] dark:text-emerald-300',
  },
  TRY_AGAIN: {
    border: 'border-[#B45309]',
    iconBg: 'bg-[#B45309] text-white',
    text: 'text-[#B45309] dark:text-amber-300',
  },
  WAIT_FOR_OFFICER: {
    border: 'border-[#991B1B]',
    iconBg: 'bg-[#991B1B] text-white',
    text: 'text-[#991B1B] dark:text-red-300',
  },
};

function StepIcon({ step }: { step: KioskStep }) {
  const cls = 'h-16 w-16 sm:h-20 sm:w-20';
  switch (step) {
    case 'LOOK_AT_CAMERA':
      return <Camera className={cls} />;
    case 'PLACE_FINGER':
      return <Fingerprint className={cls} />;
    case 'PROCEED_TO_BOOTH':
      return <ArrowRightCircle className={cls} />;
    case 'THANK_YOU':
      return <CheckCircle2 className={cls} />;
    case 'TRY_AGAIN':
      return <AlertCircle className={cls} />;
    case 'WAIT_FOR_OFFICER':
      return <Hand className={cls} />;
    default:
      return <Hourglass className={cls} />;
  }
}

export function KioskPage() {
  const [step, setStep] = useState<KioskStep>('IDLE');
  const [message, setMessage] = useState('Welcome. Please wait for the polling officer.');
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    let closed = false;
    let ws: WebSocket | null = null;
    let retryTimer: number | null = null;

    const connect = () => {
      if (closed) return;
      ws = new WebSocket(`${VZ_WS_URL}/ws/kiosk`);
      ws.onopen = () => setConnected(true);
      ws.onmessage = (ev) => {
        try {
          const env = JSON.parse(ev.data as string) as WsEnvelope<KioskMessagePayload>;
          if (env.type === 'kiosk_step' && env.payload) {
            setStep(env.payload.step);
            setMessage(env.payload.message);
          }
        } catch {
          // Ignore malformed message
        }
      };
      ws.onclose = () => {
        setConnected(false);
        if (!closed) {
          retryTimer = window.setTimeout(connect, 2000);
        }
      };
    };

    connect();
    return () => {
      closed = true;
      if (retryTimer !== null) window.clearTimeout(retryTimer);
      ws?.close();
    };
  }, []);

  const theme = STEP_ACCENT[step];

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <CivicTopRule />

      <header className="bg-[var(--bg-surface)] border-b border-[var(--border-hairline)] px-4 sm:px-6 h-14 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <TrinetraEmblem />
          <div>
            <div className="text-[14px] font-bold tracking-[0.14em] uppercase">
              TRINETRA · VOTER KIOSK
            </div>
            <div className="font-serif-editorial text-[12px] text-[var(--text-muted)]">
              Station PS-042 · Privacy-Protected Guidance Display
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <StatusTag tone={connected ? 'forest' : 'amber'} mono>
            {connected ? 'LIVE SYNC' : 'CONNECTING'}
          </StatusTag>
          <ThemeToggle />
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-6">
        <div
          className={`w-full max-w-3xl bg-[var(--bg-surface)] border-2 p-8 sm:p-14 text-center transition-colors ${theme.border}`}
        >
          <div className="font-mono-tech text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--text-muted)] mb-8">
            STEP · {step.replaceAll('_', ' ')}
          </div>

          <div className={`mx-auto mb-8 inline-flex p-7 border border-[var(--border-hairline)] ${theme.iconBg}`}>
            <StepIcon step={step} />
          </div>

          <h1
            className={`font-serif-editorial text-3xl sm:text-5xl font-semibold leading-snug ${theme.text}`}
          >
            {message}
          </h1>

          <p className="mt-8 text-base sm:text-lg text-[var(--text-muted)]">
            Please follow the instructions above. No biometric scores or voter identities are shown
            on this display.
          </p>
        </div>
      </main>

      <CivicFooter zoneLabel="VOTER KIOSK TERMINAL" />
    </div>
  );
}
