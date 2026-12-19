import { useEffect, useRef, useState } from 'react';
import { Camera, CheckCircle2, RefreshCw, Wifi } from 'lucide-react';
import { VZ_WS_URL } from '../lib/env';
import {
  CivicFooter,
  StatusTag,
  ThemeToggle,
  TrinetraEmblem,
} from '../components/CivicChrome';

type CameraPhase = 'idle' | 'pairing' | 'streaming' | 'error';

export function CameraPage() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [label, setLabel] = useState('Phone Camera 1');
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [phase, setPhase] = useState<CameraPhase>('idle');
  const [pairCode, setPairCode] = useState<string | null>(null);
  const [cameraInfo, setCameraInfo] = useState<{
    camera_id: string;
    zone: string;
    fps: number;
  } | null>(null);
  const [framesSent, setFramesSent] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const stopAll = () => {
    wsRef.current?.close();
    wsRef.current = null;
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
  };

  useEffect(() => {
    return () => stopAll();
  }, []);

  useEffect(() => {
    if (phase !== 'streaming' || !cameraInfo) return;
    const intervalMs = Math.max(100, Math.round(1000 / cameraInfo.fps));

    const timer = window.setInterval(() => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      const ws = wsRef.current;
      if (!video || !canvas || !ws || ws.readyState !== WebSocket.OPEN) return;
      if (video.readyState < 2) return;

      canvas.width = 480;
      canvas.height = 360;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

      canvas.toBlob(
        (blob) => {
          if (!blob || ws.readyState !== WebSocket.OPEN) return;
          void blob.arrayBuffer().then((buf) => {
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(buf);
              setFramesSent((n) => n + 1);
            }
          });
        },
        'image/jpeg',
        0.68,
      );
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [phase, cameraInfo]);

  const startCameraAndPair = async () => {
    stopAll();
    setError(null);
    setPairCode(null);
    setCameraInfo(null);
    setFramesSent(0);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }

      if ('wakeLock' in navigator) {
        void navigator.wakeLock.request('screen').catch(() => undefined);
      }

      const ws = new WebSocket(`${VZ_WS_URL}/ws/camera`);
      wsRef.current = ws;

      ws.onopen = () => {
        setPhase('pairing');
        ws.send(JSON.stringify({ type: 'pair_request', label: label.trim() || 'Browser Camera' }));
      };

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data as string) as {
            type: string;
            code?: string;
            camera_id?: string;
            zone?: string;
            fps?: number;
          };
          if (msg.type === 'pair_code' && msg.code) {
            setPairCode(msg.code);
          } else if (msg.type === 'pair_approved' && msg.camera_id && msg.zone) {
            setCameraInfo({
              camera_id: msg.camera_id,
              zone: msg.zone,
              fps: msg.fps ?? 4,
            });
            setPhase('streaming');
          } else if (msg.type === 'config' && msg.camera_id && msg.zone) {
            setCameraInfo({
              camera_id: msg.camera_id,
              zone: msg.zone,
              fps: msg.fps ?? 4,
            });
          }
        } catch {
          // Ignore invalid JSON
        }
      };

      ws.onerror = () => {
        setError('WebSocket connection error');
        setPhase('error');
      };
    } catch (err) {
      setError((err as Error).message || 'Could not access camera (HTTPS required on phones)');
      setPhase('error');
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <header className="bg-[var(--bg-surface)] border-b border-[var(--border-hairline)] px-4 sm:px-6 h-16 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <TrinetraEmblem size={36} />
          <div>
            <div className="text-[14px] font-bold tracking-[0.08em] uppercase">
              TRINETRA · OPTICAL NODE
            </div>
            <div className="text-[11px] text-[var(--text-muted)]">
              Browser Camera Ingest Terminal
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {phase === 'streaming' && (
            <StatusTag tone="forest" mono>
              <Wifi className="w-3 h-3 mr-1" /> STREAMING · {framesSent}
            </StatusTag>
          )}
          <ThemeToggle />
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-xl px-4 py-8">
        <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[8px] shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden">
          <div className="px-5 py-3.5 bg-[var(--bg-recessed)] border-b border-[var(--border-hairline)] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Camera className="w-4 h-4 text-[var(--text-primary)]" />
              <span className="font-mono-tech text-[11px] font-semibold uppercase tracking-[0.08em]">
                Camera Pairing &amp; Frame Stream
              </span>
            </div>
            <StatusTag tone="navy" mono>
              {phase.toUpperCase()}
            </StatusTag>
          </div>

          <div className="p-5 space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="block font-mono-tech text-[10px] uppercase text-[var(--text-muted)]">
                  Device Label
                </label>
                <input
                  type="text"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  className="w-full h-9 px-3 text-[12px] bg-[var(--bg-canvas)] border border-[var(--border-hairline)] rounded-[5px]"
                />
              </div>
              <div className="space-y-1">
                <label className="block font-mono-tech text-[10px] uppercase text-[var(--text-muted)]">
                  Lens Selection
                </label>
                <select
                  value={facingMode}
                  onChange={(e) => setFacingMode(e.target.value as 'environment' | 'user')}
                  className="w-full h-9 px-3 text-[12px] bg-[var(--bg-canvas)] border border-[var(--border-hairline)] rounded-[5px]"
                >
                  <option value="environment">Rear Camera</option>
                  <option value="user">Front / Selfie Camera</option>
                </select>
              </div>
            </div>

            <div className="overflow-hidden rounded-[6px] border border-[var(--border-hairline)] bg-[#0E1726]">
              <video ref={videoRef} muted playsInline className="aspect-video w-full object-cover" />
              <canvas ref={canvasRef} className="hidden" />
            </div>

            {pairCode && phase === 'pairing' && (
              <div className="rounded-[6px] border border-[#FDE68A] bg-[#FFFBEB] dark:bg-amber-950/40 dark:border-amber-800 p-4 text-center">
                <div className="font-mono-tech text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[#B45309] dark:text-amber-300">
                  Present Pairing Code to Presiding Officer
                </div>
                <div className="mt-1 font-mono-tech text-4xl font-bold tracking-[0.25em] text-[var(--text-primary)]">
                  {pairCode}
                </div>
                <div className="mt-1 text-[11px] text-[var(--text-muted)]">
                  Awaiting approval on /presiding Camera Registry...
                </div>
              </div>
            )}

            {cameraInfo && phase === 'streaming' && (
              <div className="rounded-[6px] border border-[#A7F3D0] bg-[#ECFDF5] dark:bg-emerald-950/40 dark:border-emerald-800 p-3 flex items-center justify-between text-xs text-[#147A58] dark:text-emerald-300">
                <div className="flex items-center gap-2 font-mono-tech">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    PAIRED: <strong>{cameraInfo.camera_id}</strong> · ZONE:{' '}
                    <strong>{cameraInfo.zone}</strong>
                  </span>
                </div>
                <span className="font-mono-tech">{cameraInfo.fps} FPS</span>
              </div>
            )}

            {error && (
              <div className="rounded-[6px] border border-[#FECACA] bg-[#FEF2F2] dark:bg-red-950/40 dark:border-red-800 p-3 text-xs text-[#B91C1C] dark:text-red-300">
                {error}
              </div>
            )}

            <button
              type="button"
              onClick={() => void startCameraAndPair()}
              className="w-full h-10 inline-flex items-center justify-center gap-2 bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-[var(--accent-primary-fg)] text-[12px] font-semibold uppercase tracking-[0.06em] rounded-[5px]"
            >
              <RefreshCw className="w-4 h-4" />
              {phase === 'idle' ? 'Start Camera & Generate Pairing Code' : 'Restart & Re-Pair'}
            </button>
          </div>
        </div>
      </main>

      <CivicFooter zoneLabel="OPTICAL CAPTURE TERMINAL" />
    </div>
  );
}
