import { useEffect, useRef, useState } from 'react';
import { Camera, CheckCircle2, RefreshCw, Wifi } from 'lucide-react';
import { VZ_WS_URL } from '../lib/env';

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

  // Frame capture loop while streaming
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
    <div className="mx-auto max-w-xl px-4 py-8">
      <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Camera className="h-5 w-5 text-cyan-400" />
            <h1 className="text-lg font-semibold text-white">Trinetra Browser Camera</h1>
          </div>
          {phase === 'streaming' && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-1 text-xs font-semibold text-emerald-300">
              <Wifi className="h-3.5 w-3.5" /> Streaming ({framesSent} frames)
            </span>
          )}
        </div>

        <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <input
            type="text"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Camera label (e.g. Entry Phone)"
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
          />
          <select
            value={facingMode}
            onChange={(e) => setFacingMode(e.target.value as 'environment' | 'user')}
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
          >
            <option value="environment">Rear Camera</option>
            <option value="user">Front / Selfie Camera</option>
          </select>
        </div>

        <div className="mb-4 overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
          <video ref={videoRef} muted playsInline className="aspect-video w-full object-cover" />
          <canvas ref={canvasRef} className="hidden" />
        </div>

        {pairCode && phase === 'pairing' && (
          <div className="mb-4 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-center">
            <div className="text-xs font-semibold uppercase tracking-wider text-amber-300">
              Show this pairing code to the Presiding Officer
            </div>
            <div className="mt-1 font-mono text-4xl font-bold tracking-[0.25em] text-white">
              {pairCode}
            </div>
            <div className="mt-1 text-xs text-slate-400">
              Waiting for Presiding Officer approval on /presiding...
            </div>
          </div>
        )}

        {cameraInfo && phase === 'streaming' && (
          <div className="mb-4 flex items-center justify-between rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-200">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4" />
              <span>
                Paired as <strong className="font-mono">{cameraInfo.camera_id}</strong> · Zone:{' '}
                <strong>{cameraInfo.zone}</strong>
              </span>
            </div>
            <span>{cameraInfo.fps} FPS</span>
          </div>
        )}

        {error && (
          <div className="mb-4 rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-300">
            {error}
          </div>
        )}

        <button
          type="button"
          onClick={() => void startCameraAndPair()}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-cyan-500 px-4 py-3 text-sm font-semibold text-slate-950 hover:bg-cyan-400"
        >
          <RefreshCw className="h-4 w-4" />
          {phase === 'idle' ? 'Start Camera & Request Pairing Code' : 'Restart & Re-Pair'}
        </button>
      </div>
    </div>
  );
}
