import { useState } from 'react';
import {
  Camera,
  Fingerprint,
  FlaskConical,
  Play,
  RefreshCw,
  ShieldAlert,
  UserPlus,
} from 'lucide-react';
import { verificationApi } from '../lib/verificationApi';
import { useTrinetraStore } from '../store/useTrinetraStore';

export function VerificationConsole() {
  const token = useTrinetraStore((s) => s.token);
  const voters = useTrinetraStore((s) => s.voters);
  const tracks = useTrinetraStore((s) => s.tracks);
  const sessions = useTrinetraStore((s) => s.sessions);
  const cameras = useTrinetraStore((s) => s.cameras);
  const lastFusion = useTrinetraStore((s) => s.lastFusion);
  const refreshAll = useTrinetraStore((s) => s.refreshAll);

  const [voterId, setVoterId] = useState('V1001');
  const [trackId, setTrackId] = useState('P1');
  const [cameraId, setCameraId] = useState('cam-face');
  const [fallbackReason, setFallbackReason] = useState('Sensor mismatch / unreadable print');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Volunteer enrollment modal state
  const [showEnroll, setShowEnroll] = useState(false);
  const [enrollVoterId, setEnrollVoterId] = useState('');
  const [enrollName, setEnrollName] = useState('');

  // Simulator drawer state
  const [showSim, setShowSim] = useState(false);
  const [simCamId, setSimCamId] = useState('cam-queue');
  const [simTrackId, setSimTrackId] = useState('P1');
  const [simFaceScore, setSimFaceScore] = useState('0.84');
  const [simLiveness, setSimLiveness] = useState<'pass' | 'fail' | 'uncertain'>('pass');

  const activeSession = sessions.find(
    (s) => s.status === 'ACTIVE' || s.status === 'AWAITING_FALLBACK',
  );

  const runAction = async (fn: () => Promise<void>) => {
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await fn();
      await refreshAll();
    } catch (err) {
      setErrorMsg((err as Error).message);
    }
  };

  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-white">Verification Station Control</h2>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowEnroll((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
          >
            <UserPlus className="h-3.5 w-3.5" /> Enroll Volunteer
          </button>
          <button
            type="button"
            onClick={() => setShowSim((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-purple-500/40 bg-purple-500/15 px-3 py-1.5 text-xs font-medium text-purple-200 hover:bg-purple-500/25"
          >
            <FlaskConical className="h-3.5 w-3.5" /> Demo Simulator
          </button>
        </div>
      </div>

      {showEnroll && token && (
        <div className="mb-4 rounded-xl border border-cyan-500/30 bg-cyan-500/5 p-4">
          <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-cyan-300">
            Volunteer Enrollment
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <input
              type="text"
              placeholder="Voter ID (e.g. V1004)"
              value={enrollVoterId}
              onChange={(e) => setEnrollVoterId(e.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-white"
            />
            <input
              type="text"
              placeholder="Full Name"
              value={enrollName}
              onChange={(e) => setEnrollName(e.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-white"
            />
            <button
              type="button"
              onClick={() =>
                void runAction(async () => {
                  const res = await verificationApi.enrollVoter(token, {
                    voter_id: enrollVoterId.trim(),
                    full_name: enrollName.trim(),
                    camera_id: cameraId,
                  });
                  setStatusMsg(
                    `Voter ${res.voter_id} saved${res.sent_to_worker ? ' & face capture sent to ML' : ' (ML offline; usable in simulator mode)'}`,
                  );
                  setEnrollVoterId('');
                  setEnrollName('');
                  setShowEnroll(false);
                })
              }
              className="rounded-lg bg-cyan-500 px-3 py-1.5 text-sm font-semibold text-slate-950 hover:bg-cyan-400"
            >
              Register &amp; Capture
            </button>
          </div>
        </div>
      )}

      {/* Start New Verification Session */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
        <div>
          <label className="mb-1 block text-xs text-slate-400">Voter</label>
          <select
            value={voterId}
            onChange={(e) => setVoterId(e.target.value)}
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-sm text-white"
          >
            {voters.map((v) => (
              <option key={v.voter_id} value={v.voter_id}>
                {v.voter_id} — {v.full_name} {v.voted ? '(VOTED)' : ''}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs text-slate-400">Track (P-label)</label>
          <input
            type="text"
            list="track-suggestions"
            value={trackId}
            onChange={(e) => setTrackId(e.target.value)}
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-sm font-mono text-white"
          />
          <datalist id="track-suggestions">
            {tracks.map((t) => (
              <option key={t.track_id} value={t.track_id} />
            ))}
          </datalist>
        </div>

        <div>
          <label className="mb-1 block text-xs text-slate-400">Face Station Camera</label>
          <input
            type="text"
            list="cam-suggestions"
            value={cameraId}
            onChange={(e) => setCameraId(e.target.value)}
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-sm font-mono text-white"
          />
          <datalist id="cam-suggestions">
            {cameras.map((c) => (
              <option key={c.camera_id} value={c.camera_id} />
            ))}
          </datalist>
        </div>

        <div className="flex items-end">
          <button
            type="button"
            disabled={!token}
            onClick={() =>
              void runAction(async () => {
                if (!token) return;
                const res = await verificationApi.startSession(token, {
                  voter_id: voterId,
                  track_id: trackId.trim(),
                  camera_id: cameraId.trim(),
                });
                setStatusMsg(`Started session ${res.session.session_id.slice(0, 12)}...`);
              })
            }
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-cyan-500 px-3 py-2 text-sm font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
          >
            <Play className="h-4 w-4" /> Start Session
          </button>
        </div>
      </div>

      {/* Active Session Controls */}
      {activeSession && token && (
        <div className="mt-4 rounded-xl border border-slate-800 bg-slate-950/80 p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-sm">
            <div>
              <span className="font-mono text-xs text-slate-400">{activeSession.session_id}</span>
              <div className="font-semibold text-white">
                Voter {activeSession.voter_id} · Track {activeSession.track_id ?? '-'}
              </div>
            </div>
            <span className="rounded-md bg-cyan-500/20 px-2.5 py-1 text-xs font-semibold text-cyan-300">
              {activeSession.status}
            </span>
          </div>

          <div className="mb-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
            <div className="rounded-lg border border-slate-800 bg-slate-900 p-2">
              <div className="text-slate-400">Face Score</div>
              <div className="font-mono text-sm font-semibold text-white">
                {activeSession.face_score !== null ? activeSession.face_score.toFixed(2) : 'Pending'}
              </div>
            </div>
            <div className="rounded-lg border border-slate-800 bg-slate-900 p-2">
              <div className="text-slate-400">Liveness</div>
              <div className="font-mono text-sm font-semibold text-white">
                {activeSession.liveness ?? 'Pending'}
              </div>
            </div>
            <div className="rounded-lg border border-slate-800 bg-slate-900 p-2">
              <div className="text-slate-400">Fingerprint</div>
              <div className="font-mono text-sm font-semibold text-white">
                {activeSession.fp_passed === null
                  ? 'Pending'
                  : activeSession.fp_passed
                    ? `PASS (${activeSession.fp_method})`
                    : `FAIL (${activeSession.fp_method})`}
              </div>
            </div>
            <div className="rounded-lg border border-slate-800 bg-slate-900 p-2">
              <div className="text-slate-400">Retries</div>
              <div className="font-mono text-sm font-semibold text-white">
                Face {activeSession.retries_face}/3 · FP {activeSession.retries_fp}/3
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() =>
                void runAction(async () => {
                  const res = await verificationApi.triggerFaceScan(token, activeSession.session_id);
                  setStatusMsg(
                    res.sent_to_worker
                      ? 'Face scan requested from ML worker.'
                      : 'Kiosk prompted; ML worker offline (use Demo Simulator to inject face result).',
                  );
                })
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-700"
            >
              <Camera className="h-3.5 w-3.5 text-cyan-400" /> Trigger Face Scan
            </button>

            <button
              type="button"
              onClick={() =>
                void runAction(async () => {
                  await verificationApi.submitFingerprint(
                    token,
                    activeSession.session_id,
                    true,
                    'simulated',
                  );
                  setStatusMsg('Fingerprint recorded: PASS (SIMULATED)');
                })
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/20 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/30"
            >
              <Fingerprint className="h-3.5 w-3.5" /> FP Simulator: Y (Pass)
            </button>

            <button
              type="button"
              onClick={() =>
                void runAction(async () => {
                  await verificationApi.submitFingerprint(
                    token,
                    activeSession.session_id,
                    false,
                    'simulated',
                  );
                  setStatusMsg('Fingerprint recorded: FAIL (SIMULATED)');
                })
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-red-500/20 px-3 py-1.5 text-xs font-semibold text-red-300 hover:bg-red-500/30"
            >
              <Fingerprint className="h-3.5 w-3.5" /> FP Simulator: N (Fail)
            </button>

            <button
              type="button"
              onClick={() =>
                void runAction(async () => {
                  await verificationApi.retryModality(token, activeSession.session_id, 'face');
                  setStatusMsg('Retrying face scan');
                })
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Retry Face
            </button>

            <button
              type="button"
              onClick={() =>
                void runAction(async () => {
                  await verificationApi.requestFallback(
                    token,
                    activeSession.session_id,
                    fallbackReason,
                  );
                  setStatusMsg('Manual fallback requested (awaiting Presiding Officer approval).');
                })
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500/20 px-3 py-1.5 text-xs font-semibold text-amber-300 hover:bg-amber-500/30"
            >
              <ShieldAlert className="h-3.5 w-3.5" /> Request Fallback
            </button>
          </div>

          <div className="mt-2">
            <input
              type="text"
              value={fallbackReason}
              onChange={(e) => setFallbackReason(e.target.value)}
              placeholder="Fallback justification (verified physical ID)"
              className="w-full rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-300"
            />
          </div>
        </div>
      )}

      {/* Last Fusion Breakdown */}
      {lastFusion && (
        <div className="mt-4 rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-slate-200">
              Last Fusion: {lastFusion.bio_outcome} →{' '}
              <span className="text-cyan-300">{lastFusion.decision}</span>
            </span>
            <span className="text-slate-400">{lastFusion.reason}</span>
          </div>
        </div>
      )}

      {/* Collapsible Simulator Drawer */}
      {showSim && token && (
        <div className="mt-4 rounded-xl border border-purple-500/30 bg-purple-500/5 p-4 text-xs">
          <div className="mb-3 font-semibold uppercase tracking-wider text-purple-300">
            Simulated ML Event Injector (Dev / Phase 2 Testing)
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-2 rounded-lg border border-slate-800 bg-slate-950/70 p-3">
              <div className="font-semibold text-slate-200">Simulate Re-ID Camera Sighting</div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={simCamId}
                  onChange={(e) => setSimCamId(e.target.value)}
                  placeholder="cam-queue / cam-entry / cam-exit"
                  className="flex-1 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-white"
                />
                <input
                  type="text"
                  value={simTrackId}
                  onChange={(e) => setSimTrackId(e.target.value)}
                  placeholder="P1"
                  className="w-20 rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-white"
                />
              </div>
              <button
                type="button"
                onClick={() =>
                  void runAction(async () => {
                    await verificationApi.simulateReid(token, {
                      camera_id: simCamId.trim(),
                      global_track_id: simTrackId.trim(),
                    });
                    setStatusMsg(`Injected Re-ID sighting for ${simTrackId} at ${simCamId}`);
                  })
                }
                className="w-full rounded bg-purple-500/30 px-3 py-1.5 font-semibold text-purple-200 hover:bg-purple-500/40"
              >
                Send Re-ID Sighting
              </button>
            </div>

            <div className="space-y-2 rounded-lg border border-slate-800 bg-slate-950/70 p-3">
              <div className="font-semibold text-slate-200">
                Simulate Face Result {activeSession ? `(${activeSession.voter_id})` : '(no active session)'}
              </div>
              <div className="flex gap-2">
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  max="1"
                  value={simFaceScore}
                  onChange={(e) => setSimFaceScore(e.target.value)}
                  className="w-24 rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-white"
                />
                <select
                  value={simLiveness}
                  onChange={(e) =>
                    setSimLiveness(e.target.value as 'pass' | 'fail' | 'uncertain')
                  }
                  className="flex-1 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-white"
                >
                  <option value="pass">Liveness: PASS</option>
                  <option value="fail">Liveness: FAIL (Spoof)</option>
                  <option value="uncertain">Liveness: UNCERTAIN</option>
                </select>
              </div>
              <button
                type="button"
                disabled={!activeSession}
                onClick={() =>
                  void runAction(async () => {
                    if (!activeSession) return;
                    await verificationApi.simulateFace(token, {
                      session_id: activeSession.session_id,
                      claimed_voter_id: activeSession.voter_id,
                      face_score: Number(simFaceScore),
                      liveness: simLiveness,
                    });
                    setStatusMsg(
                      `Injected FaceResult (score=${simFaceScore}, liveness=${simLiveness})`,
                    );
                  })
                }
                className="w-full rounded bg-purple-500/30 px-3 py-1.5 font-semibold text-purple-200 hover:bg-purple-500/40 disabled:opacity-40"
              >
                Send Face Result
              </button>
            </div>
          </div>
        </div>
      )}

      {statusMsg && (
        <div className="mt-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div className="mt-3 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
          {errorMsg}
        </div>
      )}
    </section>
  );
}
