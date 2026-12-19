import { useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  FileWarning,
  Fingerprint,
  FlaskConical,
  KeyRound,
  Play,
  RotateCcw,
  ScanFace,
  UserPlus,
  X,
} from 'lucide-react';
import { verificationApi } from '../lib/verificationApi';
import { useTrinetraStore } from '../store/useTrinetraStore';
import { StatusTag } from './CivicChrome';

export function VerificationConsole() {
  const token = useTrinetraStore((s) => s.token);
  const voters = useTrinetraStore((s) => s.voters);
  const tracks = useTrinetraStore((s) => s.tracks);
  const sessions = useTrinetraStore((s) => s.sessions);
  const cameras = useTrinetraStore((s) => s.cameras);
  const booths = useTrinetraStore((s) => s.booths);
  const lastFusion = useTrinetraStore((s) => s.lastFusion);
  const recentSightings = useTrinetraStore((s) => s.recentSightings);
  const deskVoterId = useTrinetraStore((s) => s.deskVoterId);
  const deskTrackId = useTrinetraStore((s) => s.deskTrackId);
  const setDeskSelection = useTrinetraStore((s) => s.setDeskSelection);
  const refreshAll = useTrinetraStore((s) => s.refreshAll);

  const [cameraId, setCameraId] = useState('cam-face');
  const [fallbackReason, setFallbackReason] = useState('Physical ID verified; sensor unreadable');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Enroll modal
  const [showEnrollModal, setShowEnrollModal] = useState(false);
  const [enrollVoterId, setEnrollVoterId] = useState('');
  const [enrollName, setEnrollName] = useState('');

  // Simulator drawer
  const [showSim, setShowSim] = useState(false);
  const [simCamId, setSimCamId] = useState('cam-queue');
  const [simTrackId, setSimTrackId] = useState('P1');
  const [simFaceScore, setSimFaceScore] = useState('0.88');
  const [simLiveness, setSimLiveness] = useState<'pass' | 'fail' | 'uncertain'>('pass');

  const activeSession = sessions.find(
    (s) => s.status === 'ACTIVE' || s.status === 'AWAITING_FALLBACK',
  );
  const latestSession = activeSession ?? sessions[0] ?? null;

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

  const handleEnrollSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!token || !enrollVoterId.trim() || !enrollName.trim()) return;
    await runAction(async () => {
      const res = await verificationApi.enrollVoter(token, {
        voter_id: enrollVoterId.trim().toUpperCase(),
        full_name: enrollName.trim(),
        camera_id: cameraId,
      });
      setDeskSelection(res.voter_id, deskTrackId);
      setStatusMsg(
        `Volunteer ${res.voter_id} registered${res.sent_to_worker ? ' & face template capture triggered on ML worker' : ' (ML worker offline; ready for simulator)'}.`,
      );
      setEnrollVoterId('');
      setEnrollName('');
      setShowEnrollModal(false);
    });
  };

  // Compute stepper progress for the active or latest session
  const sessionTrack = latestSession
    ? tracks.find((t) => t.track_id === latestSession.track_id)
    : undefined;
  const sessionBooth = latestSession
    ? booths.find((b) => b.voter_id === latestSession.voter_id)
    : undefined;
  const lastSightingForTrack = latestSession?.track_id
    ? recentSightings.find((s) => s.global_track_id === latestSession.track_id)
    : undefined;

  let activeStep = 1;
  if (latestSession) {
    if (latestSession.status === 'COMPLETED' || sessionTrack?.state === 'VERIFIED' || sessionBooth) {
      activeStep = 4;
    } else if (latestSession.face_score !== null && latestSession.fp_passed !== null) {
      activeStep = 3;
    } else if (latestSession.face_score !== null) {
      activeStep = 2;
    }
  }

  const faceScoreVal = latestSession?.face_score ?? 0;

  return (
    <div className="flex flex-col divide-y divide-[var(--border-hairline)]">
      {/* A. Verification Desk Toolbar */}
      <section className="p-4 sm:p-5 bg-[var(--bg-surface)]">
        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3.5">
          <div>
            <h2 className="font-serif-editorial text-[16px] font-semibold text-[var(--text-primary)]">
              Verification Desk Control
            </h2>
            <p className="text-[11px] text-[var(--text-muted)]">
              Bind anonymous track label to voter verification session
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowEnrollModal(true)}
              className="h-8 px-3 inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-primary)] bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[2px] hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)]"
            >
              <UserPlus className="w-3.5 h-3.5 text-[var(--text-muted)]" />
              Enroll Volunteer
            </button>
            <button
              type="button"
              onClick={() => setShowSim((v) => !v)}
              className={`h-8 px-3 inline-flex items-center gap-1.5 text-[11px] font-semibold border rounded-[2px] transition-colors ${
                showSim
                  ? 'bg-[#FFFBEB] border-[#B45309] text-[#B45309] dark:bg-amber-950/50 dark:text-amber-300'
                  : 'bg-[var(--bg-canvas)] border-[var(--border-strong)] text-[var(--text-primary)] hover:bg-[var(--bg-recessed)]'
              }`}
            >
              <FlaskConical className="w-3.5 h-3.5" />
              {showSim ? 'Hide Simulator' : 'Demo Simulator'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
          <div className="sm:col-span-4 space-y-1">
            <label className="block font-mono-tech text-[10px] uppercase tracking-[0.06em] text-[var(--text-muted)]">
              Voter Record
            </label>
            <select
              value={deskVoterId}
              onChange={(e) => setDeskSelection(e.target.value, deskTrackId)}
              className="w-full h-9 px-2.5 text-[12px] bg-[var(--bg-canvas)] border border-[var(--border-hairline)] rounded-[2px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
            >
              {voters.map((v) => (
                <option key={v.voter_id} value={v.voter_id}>
                  {v.voter_id} — {v.full_name} {v.voted ? '(VOTED)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2 space-y-1">
            <label className="block font-mono-tech text-[10px] uppercase tracking-[0.06em] text-[var(--text-muted)]">
              Track ID
            </label>
            <input
              type="text"
              list="desk-track-list"
              value={deskTrackId}
              onChange={(e) => setDeskSelection(deskVoterId, e.target.value)}
              className="w-full h-9 px-2.5 text-[12px] font-mono-tech bg-[var(--bg-canvas)] border border-[var(--border-hairline)] rounded-[2px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
            />
            <datalist id="desk-track-list">
              {tracks.map((t) => (
                <option key={t.track_id} value={t.track_id} />
              ))}
            </datalist>
          </div>

          <div className="sm:col-span-3 space-y-1">
            <label className="block font-mono-tech text-[10px] uppercase tracking-[0.06em] text-[var(--text-muted)]">
              Face Camera
            </label>
            <select
              value={cameraId}
              onChange={(e) => setCameraId(e.target.value)}
              className="w-full h-9 px-2.5 text-[12px] font-mono-tech bg-[var(--bg-canvas)] border border-[var(--border-hairline)] rounded-[2px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
            >
              {cameras.length === 0 ? (
                <option value="cam-face">cam-face</option>
              ) : (
                cameras.map((c) => (
                  <option key={c.camera_id} value={c.camera_id}>
                    {c.camera_id} ({c.zone})
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="sm:col-span-3">
            <button
              type="button"
              disabled={!token}
              onClick={() =>
                void runAction(async () => {
                  if (!token) return;
                  const res = await verificationApi.startSession(token, {
                    voter_id: deskVoterId,
                    track_id: deskTrackId.trim().toUpperCase(),
                    camera_id: cameraId.trim(),
                  });
                  setStatusMsg(
                    `Verification session opened for ${res.session.voter_id} [${res.session.track_id}].`,
                  );
                })
              }
              className="w-full h-9 px-3 bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-[var(--accent-primary-fg)] text-[11px] font-semibold tracking-[0.06em] uppercase rounded-[2px] inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-40"
            >
              <Play className="w-3 h-3 fill-current" />
              Start Session
            </button>
          </div>
        </div>
      </section>

      {/* Collapsible Demo ML Simulator Drawer */}
      {showSim && token && (
        <section className="p-4 sm:p-5 bg-[#FFFBEB]/60 dark:bg-amber-950/20 space-y-3">
          <div className="flex items-center justify-between">
            <span className="font-mono-tech text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[#B45309] dark:text-amber-300">
              Simulated ML Event Injector · Phase 2 Demo Mode
            </span>
            <StatusTag tone="amber" mono>
              DEV SIMULATOR
            </StatusTag>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3 bg-[var(--bg-surface)] border border-[var(--border-hairline)] space-y-2">
              <div className="text-[11px] font-semibold text-[var(--text-primary)]">
                1. Inject Re-ID Camera Sighting
              </div>
              <div className="flex gap-2">
                <select
                  value={simCamId}
                  onChange={(e) => setSimCamId(e.target.value)}
                  className="flex-1 h-8 px-2 text-[11px] font-mono-tech bg-[var(--bg-canvas)] border border-[var(--border-hairline)] rounded-[2px] text-[var(--text-primary)]"
                >
                  {cameras.map((c) => (
                    <option key={c.camera_id} value={c.camera_id}>
                      {c.camera_id} [{c.zone}]
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={simTrackId}
                  onChange={(e) => setSimTrackId(e.target.value)}
                  placeholder="P1"
                  className="w-16 h-8 px-2 text-[11px] font-mono-tech bg-[var(--bg-canvas)] border border-[var(--border-hairline)] rounded-[2px] text-[var(--text-primary)]"
                />
              </div>
              <button
                type="button"
                onClick={() =>
                  void runAction(async () => {
                    await verificationApi.simulateReid(token, {
                      camera_id: simCamId,
                      global_track_id: simTrackId.trim().toUpperCase(),
                    });
                    setStatusMsg(`Injected Re-ID sighting for ${simTrackId} at ${simCamId}.`);
                  })
                }
                className="w-full h-8 bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-[var(--accent-primary-fg)] text-[11px] font-semibold uppercase tracking-[0.05em] rounded-[2px]"
              >
                Send Re-ID Sighting
              </button>
            </div>

            <div className="p-3 bg-[var(--bg-surface)] border border-[var(--border-hairline)] space-y-2">
              <div className="text-[11px] font-semibold text-[var(--text-primary)]">
                2. Inject Face Result{' '}
                <span className="font-mono-tech font-normal text-[var(--text-muted)]">
                  {activeSession ? `(${activeSession.voter_id})` : '(start session first)'}
                </span>
              </div>
              <div className="flex gap-2">
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  max="1"
                  value={simFaceScore}
                  onChange={(e) => setSimFaceScore(e.target.value)}
                  className="w-20 h-8 px-2 text-[11px] font-mono-tech bg-[var(--bg-canvas)] border border-[var(--border-hairline)] rounded-[2px] text-[var(--text-primary)]"
                />
                <select
                  value={simLiveness}
                  onChange={(e) =>
                    setSimLiveness(e.target.value as 'pass' | 'fail' | 'uncertain')
                  }
                  className="flex-1 h-8 px-2 text-[11px] font-mono-tech bg-[var(--bg-canvas)] border border-[var(--border-hairline)] rounded-[2px] text-[var(--text-primary)]"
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
                      `Injected FaceResult (score=${simFaceScore}, liveness=${simLiveness}).`,
                    );
                  })
                }
                className="w-full h-8 bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-[var(--accent-primary-fg)] text-[11px] font-semibold uppercase tracking-[0.05em] rounded-[2px] disabled:opacity-40"
              >
                Send Face Result
              </button>
            </div>
          </div>
        </section>
      )}

      {/* B. Active Verification Dossier & Dual-Stream Evidence Fusion Matrix */}
      {latestSession && token ? (
        <section className="p-4 sm:p-5 bg-[var(--bg-canvas)] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="w-2 h-2 bg-[var(--accent-brass)]" />
              <h3 className="font-mono-tech text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--text-primary)]">
                Verification Dossier · {latestSession.voter_id} / {latestSession.track_id ?? '-'}
              </h3>
              <StatusTag
                tone={latestSession.status === 'COMPLETED' ? 'forest' : 'navy'}
                mono
              >
                {latestSession.status}
              </StatusTag>
            </div>
            <span className="font-mono-tech text-[11px] text-[var(--text-muted)]">
              RETRIES: FACE {latestSession.retries_face}/3 · FP {latestSession.retries_fp}/3
            </span>
          </div>

          {/* Numbered Horizontal Stepper */}
          <div className="grid grid-cols-2 sm:grid-cols-4 border border-[var(--border-hairline)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--border-hairline)] bg-[var(--bg-surface)]">
            {[
              { n: 1, title: '01 FACE + LIVENESS' },
              { n: 2, title: '02 FINGERPRINT' },
              { n: 3, title: '03 FUSION ENGINE' },
              { n: 4, title: '04 TOKEN ISSUE' },
            ].map((s) => {
              const done = activeStep > s.n || (activeStep === 4 && s.n === 4);
              const current = activeStep === s.n && !done;
              return (
                <div
                  key={s.n}
                  className={`px-3 py-2 text-[10px] font-mono-tech font-semibold tracking-[0.05em] flex items-center justify-between ${
                    done
                      ? 'bg-[#F0FDF4] text-[#166534] dark:bg-emerald-950/40 dark:text-emerald-300'
                      : current
                        ? 'bg-[var(--accent-primary)] text-[var(--accent-primary-fg)]'
                        : 'text-[var(--text-muted)]'
                  }`}
                >
                  <span className="truncate">{s.title}</span>
                  {done && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                </div>
              );
            })}
          </div>

          {/* Dual-Stream Evidence Fusion Matrix */}
          <div className="grid grid-cols-1 md:grid-cols-2 border border-[var(--border-hairline)] divide-y md:divide-y-0 md:divide-x divide-[var(--border-hairline)] bg-[var(--bg-surface)]">
            {/* STREAM A: Biometric (Definitive) */}
            <div className="p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-mono-tech text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--text-primary)]">
                  Stream A · Biometric
                </span>
                <StatusTag tone="navy">Definitive</StatusTag>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="inline-flex items-center gap-1.5 text-[var(--text-muted)]">
                    <ScanFace className="w-3.5 h-3.5" />
                    Face Match (Cosine)
                  </span>
                  <span className="font-mono-tech font-semibold text-[var(--text-primary)]">
                    {latestSession.face_score !== null
                      ? `${faceScoreVal.toFixed(2)} (${latestSession.liveness?.toUpperCase()})`
                      : 'AWAITING SCAN'}
                  </span>
                </div>
                <div className="w-full h-1.5 bg-[var(--bg-recessed)]">
                  <div
                    className={`h-full transition-all ${
                      latestSession.liveness === 'fail' ? 'bg-[#991B1B]' : 'bg-[#166534]'
                    }`}
                    style={{ width: `${Math.max(0, Math.min(100, Math.round(faceScoreVal * 100)))}%` }}
                  />
                </div>
                {latestSession.status === 'ACTIVE' && (
                  <button
                    type="button"
                    onClick={() =>
                      void runAction(async () => {
                        const res = await verificationApi.triggerFaceScan(
                          token,
                          latestSession.session_id,
                        );
                        setStatusMsg(
                          res.sent_to_worker
                            ? 'Face scan command sent to ML worker.'
                            : 'Kiosk prompted; ML worker offline (use Demo Simulator above to inject face result).',
                        );
                      })
                    }
                    className="h-7 px-2.5 text-[10.5px] font-semibold uppercase tracking-[0.05em] bg-[var(--bg-canvas)] border border-[var(--border-strong)] rounded-[2px] text-[var(--text-primary)] hover:bg-[var(--bg-recessed)]"
                  >
                    Trigger Face Scan
                  </button>
                )}
              </div>

              <div className="pt-1 space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="inline-flex items-center gap-1.5 text-[var(--text-muted)]">
                    <Fingerprint className="w-3.5 h-3.5" />
                    Fingerprint (Y/N Simulator)
                  </span>
                  <span className="font-mono-tech font-semibold text-[var(--text-primary)]">
                    {latestSession.fp_passed === null
                      ? 'PENDING'
                      : latestSession.fp_passed === 1
                        ? `PASS (${latestSession.fp_method})`
                        : `FAIL (${latestSession.fp_method})`}
                  </span>
                </div>
                {latestSession.status === 'ACTIVE' && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        void runAction(async () => {
                          await verificationApi.submitFingerprint(
                            token,
                            latestSession.session_id,
                            true,
                            'simulated',
                          );
                          setStatusMsg('Fingerprint recorded: PASS (SIMULATED).');
                        })
                      }
                      className="flex-1 h-8 text-[11px] font-semibold uppercase tracking-[0.05em] bg-[#166534] hover:bg-[#14532D] text-white rounded-[2px]"
                    >
                      YES (Pass)
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void runAction(async () => {
                          await verificationApi.submitFingerprint(
                            token,
                            latestSession.session_id,
                            false,
                            'simulated',
                          );
                          setStatusMsg('Fingerprint recorded: FAIL (SIMULATED).');
                        })
                      }
                      className="flex-1 h-8 text-[11px] font-semibold uppercase tracking-[0.05em] bg-[var(--bg-surface)] hover:bg-[#FEF2F2] text-[#991B1B] border border-[#991B1B] rounded-[2px] dark:hover:bg-red-950/40"
                    >
                      NO (Fail)
                    </button>
                  </div>
                )}
              </div>

              {latestSession.status === 'ACTIVE' && (
                <div className="space-y-2 pt-2 border-t border-[var(--border-hairline)]">
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      disabled={latestSession.retries_face >= 3}
                      onClick={() =>
                        void runAction(async () => {
                          await verificationApi.retryModality(
                            token,
                            latestSession.session_id,
                            'face',
                          );
                          setStatusMsg('Face scan reset for retry.');
                        })
                      }
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-40"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Retry Face ({latestSession.retries_face}/3)
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void runAction(async () => {
                          await verificationApi.requestFallback(
                            token,
                            latestSession.session_id,
                            fallbackReason,
                          );
                          setStatusMsg('Manual fallback requested for Presiding co-approval.');
                        })
                      }
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--accent-brass)] hover:underline"
                    >
                      <FileWarning className="w-3 h-3" />
                      Request Manual Fallback
                    </button>
                  </div>
                  <input
                    type="text"
                    value={fallbackReason}
                    onChange={(e) => setFallbackReason(e.target.value)}
                    placeholder="Manual fallback reason"
                    className="w-full h-7 px-2 text-[11px] bg-[var(--bg-canvas)] border border-[var(--border-hairline)] rounded-[2px] text-[var(--text-muted)]"
                  />
                </div>
              )}
            </div>

            {/* STREAM B: ML Re-ID (Advisory Only) */}
            <div className="p-4 space-y-3 flex flex-col justify-between bg-[var(--bg-canvas)]/60">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-mono-tech text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)]">
                    Stream B · ML Re-ID
                  </span>
                  <StatusTag tone="amber">Advisory Only</StatusTag>
                </div>

                <div className="space-y-1.5 text-[11px]">
                  <div className="flex justify-between">
                    <span className="text-[var(--text-muted)]">Track State</span>
                    <span className="font-mono-tech font-semibold text-[var(--text-primary)]">
                      {sessionTrack?.state ?? 'UNLINKED'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--text-muted)]">Cross-Cam Similarity</span>
                    <span className="font-mono-tech font-semibold text-[var(--text-primary)]">
                      {lastSightingForTrack ? lastSightingForTrack.similarity.toFixed(2) : '—'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--text-muted)]">Last Fusion Outcome</span>
                    <span className="font-mono-tech font-semibold text-[var(--text-primary)]">
                      {lastFusion && lastFusion.session_id === latestSession.session_id
                        ? `${lastFusion.bio_outcome} → ${lastFusion.decision}`
                        : latestSession.status}
                    </span>
                  </div>
                </div>

                {sessionBooth && (
                  <div className="p-2.5 bg-[#F0FDF4] border border-[#BBF7D0] flex items-center gap-2 text-[11px] text-[#166534] font-mono-tech dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-300">
                    <KeyRound className="w-3.5 h-3.5 shrink-0" />
                    BOOTH {sessionBooth.booth_id.toUpperCase()} · {sessionBooth.status}
                  </div>
                )}
              </div>

              <div className="pt-2.5 border-t border-[var(--border-hairline)] font-mono-tech text-[10px] font-semibold tracking-[0.06em] text-[#B45309] dark:text-amber-300 uppercase">
                RULE: Re-ID cannot block alone.
              </div>
            </div>
          </div>
        </section>
      ) : (
        <div className="px-5 py-4 bg-[var(--bg-canvas)] flex items-center justify-between text-[11px] text-[var(--text-muted)]">
          <span>
            No active verification dossier. Click{' '}
            <strong className="text-[var(--text-primary)]">Start Session</strong> or open{' '}
            <strong className="text-[var(--text-primary)]">Demo Simulator</strong>.
          </span>
          <StatusTag tone="slate" mono>
            STANDBY
          </StatusTag>
        </div>
      )}

      {(statusMsg || errorMsg) && (
        <div
          className={`px-5 py-2.5 text-[11.5px] flex items-center justify-between ${
            errorMsg
              ? 'bg-[#FEF2F2] text-[#991B1B] dark:bg-red-950/40 dark:text-red-300'
              : 'bg-[#FEFCE8] text-[#7C5410] dark:bg-amber-950/40 dark:text-amber-200'
          }`}
        >
          <span>{errorMsg ?? statusMsg}</span>
          <button
            type="button"
            onClick={() => {
              setStatusMsg(null);
              setErrorMsg(null);
            }}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Volunteer Registration Modal */}
      {showEnrollModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-[#0B1F3A]/40"
            onClick={() => setShowEnrollModal(false)}
          />
          <form
            onSubmit={(e) => void handleEnrollSubmit(e)}
            className="relative z-10 w-full max-w-md bg-[var(--bg-surface)] border border-[var(--border-strong)] shadow-xl"
          >
            <div className="px-5 py-3.5 bg-[var(--bg-recessed)] border-b border-[var(--border-hairline)] flex items-center justify-between">
              <h3 className="font-serif-editorial text-[16px] font-semibold text-[var(--text-primary)]">
                Official Volunteer Registration
              </h3>
              <button
                type="button"
                onClick={() => setShowEnrollModal(false)}
                className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div className="space-y-1">
                <label className="block font-mono-tech text-[10px] uppercase tracking-[0.06em] text-[var(--text-muted)]">
                  Volunteer ID
                </label>
                <input
                  type="text"
                  required
                  value={enrollVoterId}
                  onChange={(e) => setEnrollVoterId(e.target.value)}
                  placeholder="e.g., V1004"
                  className="w-full h-9 px-3 text-[12px] font-mono-tech bg-[var(--bg-canvas)] border border-[var(--border-hairline)] rounded-[2px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
                />
              </div>
              <div className="space-y-1">
                <label className="block font-mono-tech text-[10px] uppercase tracking-[0.06em] text-[var(--text-muted)]">
                  Full Name / Label
                </label>
                <input
                  type="text"
                  required
                  value={enrollName}
                  onChange={(e) => setEnrollName(e.target.value)}
                  placeholder="e.g., Volunteer Delta"
                  className="w-full h-9 px-3 text-[12px] bg-[var(--bg-canvas)] border border-[var(--border-hairline)] rounded-[2px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
                />
              </div>
              <p className="text-[11px] text-[var(--text-muted)] bg-[var(--bg-canvas)] border border-[var(--border-hairline)] p-2.5">
                Only AES-256-GCM encrypted biometric embeddings are retained temporarily in the
                Verification Zone; raw images are discarded.
              </p>
            </div>
            <div className="px-5 py-3 bg-[var(--bg-recessed)] border-t border-[var(--border-hairline)] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowEnrollModal(false)}
                className="h-8 px-3 text-[11px] font-medium text-[var(--text-muted)] bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[2px]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="h-8 px-4 text-[11px] font-semibold text-[var(--accent-primary-fg)] bg-[var(--accent-primary)] rounded-[2px] hover:bg-[var(--accent-primary-hover)]"
              >
                Register Volunteer
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
