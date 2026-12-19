import { useEffect, useState } from 'react';
import type { KioskMessagePayload, KioskStep, WsEnvelope } from '@trinetra/shared';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Fingerprint,
  Hand,
  Hourglass,
  ArrowRightCircle,
} from 'lucide-react';
import { VZ_WS_URL } from '../lib/env';

const STEP_STYLE: Record<KioskStep, { bg: string; accent: string }> = {
  IDLE: { bg: 'bg-slate-950', accent: 'text-slate-300' },
  LOOK_AT_CAMERA: { bg: 'bg-slate-950', accent: 'text-cyan-300' },
  PLACE_FINGER: { bg: 'bg-slate-950', accent: 'text-indigo-300' },
  PROCEED_TO_BOOTH: { bg: 'bg-emerald-950', accent: 'text-emerald-300' },
  THANK_YOU: { bg: 'bg-emerald-950', accent: 'text-emerald-200' },
  TRY_AGAIN: { bg: 'bg-amber-950', accent: 'text-amber-300' },
  WAIT_FOR_OFFICER: { bg: 'bg-red-950', accent: 'text-red-200' },
};

function StepIcon({ step }: { step: KioskStep }) {
  const cls = 'h-24 w-24';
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

  const theme = STEP_STYLE[step];

  return (
    <div
      className={`flex min-h-screen flex-col items-center justify-center px-6 text-center transition-colors duration-300 ${theme.bg}`}
    >
      <div className="mb-4 text-xs font-semibold uppercase tracking-widest text-slate-400">
        Voter Kiosk · {connected ? 'Connected' : 'Connecting...'}
      </div>

      <div className={`mb-8 rounded-full border border-white/15 bg-white/5 p-8 ${theme.accent}`}>
        <StepIcon step={step} />
      </div>

      <h1 className={`max-w-3xl text-3xl font-bold leading-snug sm:text-5xl ${theme.accent}`}>
        {message}
      </h1>

      <p className="mt-8 text-lg text-slate-400">
        Follow on-screen instructions. No personal data is displayed on this screen.
      </p>
    </div>
  );
}
