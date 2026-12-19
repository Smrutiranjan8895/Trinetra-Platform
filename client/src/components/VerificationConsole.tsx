import { useState, type FormEvent } from 'react';
import {
  browserSupportsWebAuthn,
  startAuthentication,
  startRegistration,
} from '@simplewebauthn/browser';
import {
  Check,
  Fingerprint,
  FlaskConical,
  KeyRound,
  Play,
  RotateCcw,
  ScanFace,
  ShieldCheck,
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
  const [fallbackReason, setFallbackReason] = useState('ID document verified; sensor fallback');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [showEnrollModal, setShowEnrollModal] = useState(false);
  const [enrollVoterId, setEnrollVoterId] = useState('');
  const [enrollName, setEnrollName] = useState('');

  const [showSim, setShowSim] = useState(false);
  const [simCamId, setSimCamId] = useState('cam-queue');
  const [simTrackId, setSimTrackId] = useState('P1');
  const [simFaceScore, setSimFaceScore] = useState('0.88');
  const [simLiveness, setSimLiveness] = useState<'pass' | 'fail' | 'uncertain'>('pass');
  const webAuthnSupported = browserSupportsWebAuthn();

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
        `Voter ${res.voter_id} registered${res.sent_to_worker ? ' & face capture sent to ML' : ' (ready for simulator)'}.`,
      );
      setEnrollVoterId('');
      setEnrollName('');
      setShowEnrollModal(false);
    });
  };

  const sessionVoter = latestSession
    ? voters.find((v) => v.voter_id === latestSession.voter_id)
    : voters.find((v) => v.voter_id === deskVoterId);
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
    <section className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[8px] shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-4 space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="text-[11px] font-bold uppercase tracking-[0.06em] text-[var(--text-primary)]">
            Active Voter Verification
          </h2>
          {latestSession && (
            <span className="font-mono-tech text-[10px] text-[var(--text-muted)]">
              · {latestSession.session_id.slice(0, 11)}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowEnrollModal(true)}
            className="h-7 px-2.5 inline-flex items-center gap-1 text-[10.5px] font-medium text-[var(--text-primary)] bg-[var(--bg-recessed)] border border-[var(--border-hairline)] rounded-[5px] hover:bg-[var(--bg-hover)]"
          >
            <UserPlus className="w-3 h-3" /> Enroll
          </button>
          <button
            type="button"
            onClick={() => setShowSim((v) => !v)}
            className={`h-7 px-2.5 inline-flex items-center gap-1 text-[10.5px] font-medium border rounded-[5px] transition-colors ${
              showSim
                ? 'bg-[#FFFBEB] border-[#FDE68A] text-[#B45309] dark:bg-amber-950/40 dark:border-amber-800 dark:text-amber-300'
                : 'bg-[var(--bg-recessed)] border-[var(--border-hairline)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            <FlaskConical className="w-3 h-3" /> Simulator
          </button>
        </div>
      </div>

      {/* 4-Step Connected Node Stepper */}
      <div className="relative flex items-start justify-between px-1 pt-1">
        <div className="absolute left-6 right-6 top-4 h-[1.5px] bg-[var(--border-hairline)]" />
        {[
          { n: 1, label: '1. FACE & LIVENESS' },
          { n: 2, label: '2. FINGERPRINT' },
          { n: 3, label: '3. EVIDENCE FUSION' },
          { n: 4, label: '4. TOKEN DISPATCH' },
        ].map((s) => {
          const done = Boolean(latestSession) && (activeStep > s.n || (activeStep === 4 && s.n === 4));
          const current = Boolean(latestSession) && activeStep === s.n && !done;
          return (
            <div key={s.n} className="relative z-10 flex flex-col items-center text-center w-1/4">
              <div
                className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold border transition-colors ${
                  done
                    ? 'bg-[#0F2440] border-[#0F2440] text-white dark:bg-emerald-600 dark:border-emerald-600'
                    : current
                      ? 'bg-[var(--bg-surface)] border-[#0F2440] text-[#0F2440] dark:border-blue-400 dark:text-blue-300'
                      : 'bg-[var(--bg-surface)] border-[var(--border-hairline)] text-[var(--text-muted)]'
                }`}
              >
                {done ? <Check className="w-3.5 h-3.5" /> : s.n}
              </div>
              <span className="mt-1.5 text-[9px] font-mono-tech font-semibold tracking-[0.03em] text-[var(--text-muted)] leading-tight">
                {s.label}
              </span>
            </div>
          );
        })}
      </div>

      {/* Session Starter Bar */}
      <div className="p-2.5 rounded-[6px] bg-[var(--bg-recessed)] border border-[var(--border-hairline)] space-y-2">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
          <select
            value={deskVoterId}
            onChange={(e) => setDeskSelection(e.target.value, deskTrackId)}
            className="sm:col-span-6 h-8 px-2 text-[11.5px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[5px] text-[var(--text-primary)]"
          >
            {voters.map((v) => (
              <option key={v.voter_id} value={v.voter_id}>
                {v.voter_id} — {v.full_name} {v.has_face_template ? '[Face ✓]' : '[No Face]'}{' '}
                {v.has_webauthn ? '[Passkey ✓]' : ''} {v.voted ? '(VOTED)' : ''}
              </option>
            ))}
          </select>

          <input
            type="text"
            list="desk-track-list"
            value={deskTrackId}
            onChange={(e) => setDeskSelection(deskVoterId, e.target.value)}
            placeholder="Track P1"
            className="sm:col-span-3 h-8 px-2 text-[11.5px] font-mono-tech bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[5px] text-[var(--text-primary)]"
          />
          <datalist id="desk-track-list">
            {tracks.map((t) => (
              <option key={t.track_id} value={t.track_id} />
            ))}
          </datalist>

          <select
            value={cameraId}
            onChange={(e) => setCameraId(e.target.value)}
            className="sm:col-span-3 h-8 px-2 text-[11px] font-mono-tech bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[5px] text-[var(--text-primary)]"
          >
            {cameras.length === 0 ? (
              <option value="cam-face">cam-face</option>
            ) : (
              cameras.map((c) => (
                <option key={c.camera_id} value={c.camera_id}>
                  {c.camera_id}
                </option>
              ))
            )}
          </select>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <button
            type="button"
            disabled={!token}
            onClick={() =>
              void runAction(async () => {
                if (!token) return;
                const res = await verificationApi.startSession(token, {
                  voter_id: deskVoterId,
                  track_id: deskTrackId.trim().toUpperCase(),
                  camera_id: cameraId,
                });
                setStatusMsg(`Opened session for ${res.session.voter_id} (${res.session.track_id}).`);
              })
            }
            className="flex-1 h-8 bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-[var(--accent-primary-fg)] text-[11px] font-semibold uppercase tracking-[0.06em] rounded-[5px] inline-flex items-center justify-center gap-1.5 disabled:opacity-40"
          >
            <Play className="w-3 h-3 fill-current" />
            Start Verification Session
          </button>

          <button
            type="button"
            disabled={!token || !webAuthnSupported}
            title={
              webAuthnSupported
                ? 'Enroll hardware / platform WebAuthn passkey for selected voter'
                : 'WebAuthn requires HTTPS or localhost'
            }
            onClick={() =>
              void runAction(async () => {
                if (!token) return;
                const { options } = await verificationApi.webauthnRegisterOptions(token, deskVoterId);
                const attestation = await startRegistration({ optionsJSON: options });
                const res = await verificationApi.webauthnRegisterVerify(
                  token,
                  deskVoterId,
                  attestation,
                );
                setStatusMsg(
                  res.verified
                    ? `WebAuthn Passkey enrolled for ${deskVoterId}.`
                    : `Passkey registration did not verify for ${deskVoterId}.`,
                );
              })
            }
            className="h-8 px-3 border border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:bg-[var(--bg-recessed)] text-[var(--text-primary)] text-[10.5px] font-semibold rounded-[5px] inline-flex items-center justify-center gap-1.5 disabled:opacity-40"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-[#147A58]" />
            Enroll Passkey
          </button>
        </div>
      </div>

      {/* Collapsible Dev Simulator */}
      {showSim && token && (
        <div className="p-3 rounded-[6px] border border-[#FDE68A] bg-[#FFFBEB]/70 dark:bg-amber-950/25 dark:border-amber-800 space-y-2.5 text-[11px]">
          <div className="flex items-center justify-between">
            <span className="font-mono-tech font-semibold text-[#B45309] dark:text-amber-300">
              DEMO ML SIMULATOR
            </span>
            <StatusTag tone="amber" mono>
              FAKE EVENTS
            </StatusTag>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <select
              value={simCamId}
              onChange={(e) => setSimCamId(e.target.value)}
              className="h-7 px-2 font-mono-tech bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[4px]"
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
              className="h-7 px-2 font-mono-tech bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[4px]"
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
                setStatusMsg(`Injected Re-ID sighting for ${simTrackId} on ${simCamId}.`);
              })
            }
            className="w-full h-7 bg-[var(--accent-primary)] text-[var(--accent-primary-fg)] font-semibold rounded-[4px]"
          >
            Send Re-ID Sighting
          </button>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <input
              type="number"
              step="0.01"
              min="0"
              max="1"
              value={simFaceScore}
              onChange={(e) => setSimFaceScore(e.target.value)}
              className="h-7 px-2 font-mono-tech bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[4px]"
            />
            <select
              value={simLiveness}
              onChange={(e) => setSimLiveness(e.target.value as 'pass' | 'fail' | 'uncertain')}
              className="h-7 px-2 font-mono-tech bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[4px]"
            >
              <option value="pass">Liveness: PASS</option>
              <option value="fail">Liveness: FAIL</option>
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
                setStatusMsg(`Injected FaceResult (${simFaceScore}, ${simLiveness}).`);
              })
            }
            className="w-full h-7 bg-[#147A58] text-white font-semibold rounded-[4px] disabled:opacity-40"
          >
            Send Face Result
          </button>
        </div>
      )}

      {/* Active Dossier Details */}
      {latestSession && token ? (
        <>
          <div className="px-3 py-2 rounded-[6px] bg-[var(--bg-recessed)] border border-[var(--border-hairline)] text-[11.5px] space-y-0.5">
            <div className="font-semibold text-[var(--text-primary)]">
              Voter ID: <span className="font-mono-tech">{latestSession.voter_id}</span> ·{' '}
              {sessionVoter?.full_name ?? 'Volunteer'}
            </div>
            <div className="font-mono-tech text-[11px] text-[var(--text-muted)]">
              Track Label: {latestSession.track_id ?? '—'} ({sessionTrack?.state ?? 'QUEUE'})
            </div>
          </div>

          {/* Side-by-side Stream A & Stream B */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Stream A */}
            <div className="rounded-[6px] border border-[var(--border-hairline)] p-3 space-y-3 bg-[var(--bg-surface)]">
              <div className="text-[10.5px] font-bold text-[var(--text-primary)]">
                Stream A (Biometrics · Definitive)
              </div>

              <div className="flex items-center gap-2.5">
                <div className="w-12 h-12 rounded-[5px] border border-[#A7F3D0] bg-[#ECFDF5] dark:bg-emerald-950/40 dark:border-emerald-800 flex items-center justify-center shrink-0">
                  <ScanFace className="w-6 h-6 text-[#147A58] dark:text-emerald-300" />
                </div>
                <div className="min-w-0">
                  <div className="text-[10px] font-mono-tech font-bold text-[#147A58] dark:text-emerald-300">
                    LIVENESS: {latestSession.liveness?.toUpperCase() ?? 'PENDING'}
                  </div>
                  <div className="text-[13px] font-bold text-[var(--text-primary)]">
                    {latestSession.face_score !== null
                      ? `${Math.round(faceScoreVal * 100)}% Match`
                      : 'Awaiting Scan'}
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
                              ? 'Face scan requested from ML worker.'
                              : 'Kiosk prompted; ML offline (use Simulator to inject face result).',
                          );
                        })
                      }
                      className="mt-1 text-[10px] font-semibold text-[#0F2440] dark:text-blue-300 hover:underline"
                    >
                      Trigger Face Scan →
                    </button>
                  )}
                </div>
              </div>

              <div className="pt-2 border-t border-[var(--border-hairline)] space-y-2">
                <div className="flex items-center gap-2">
                  <div className="w-9 h-9 rounded-[5px] border border-[#A7F3D0] bg-[#ECFDF5] dark:bg-emerald-950/40 dark:border-emerald-800 flex items-center justify-center shrink-0">
                    <Fingerprint className="w-5 h-5 text-[#147A58] dark:text-emerald-300" />
                  </div>
                  <div className="text-[10.5px]">
                    <div className="font-semibold text-[var(--text-primary)]">
                      Fingerprint Sensor
                    </div>
                    <div className="font-mono-tech text-[10px] text-[var(--text-muted)]">
                      {latestSession.fp_passed === null
                        ? 'Awaiting Y/N'
                        : latestSession.fp_passed === 1
                          ? `Verified (${latestSession.fp_method})`
                          : `Failed (${latestSession.fp_method})`}
                    </div>
                  </div>
                </div>

                {latestSession.status === 'ACTIVE' && (
                  <div className="space-y-1.5">
                    {webAuthnSupported && sessionVoter?.has_webauthn && (
                      <button
                        type="button"
                        onClick={() =>
                          void runAction(async () => {
                            const { options } = await verificationApi.webauthnAuthOptions(
                              token,
                              latestSession.session_id,
                            );
                            const assertion = await startAuthentication({ optionsJSON: options });
                            const res = await verificationApi.webauthnAuthVerify(
                              token,
                              latestSession.session_id,
                              assertion,
                            );
                            setStatusMsg(
                              res.verified
                                ? 'Fingerprint PASS (WebAuthn Passkey verified).'
                                : 'Fingerprint FAIL (WebAuthn Passkey rejected).',
                            );
                          })
                        }
                        className="w-full h-7 rounded-[4px] bg-[#0F2440] hover:bg-[#16345B] text-white text-[10.5px] font-semibold inline-flex items-center justify-center gap-1.5"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        Verify WebAuthn Passkey
                      </button>
                    )}
                    <div className="flex gap-1.5">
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
                            setStatusMsg('Fingerprint PASS (SIMULATED).');
                          })
                        }
                        className="flex-1 h-7 rounded-[4px] bg-[#147A58] hover:bg-[#0F6146] text-white text-[10.5px] font-semibold"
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
                            setStatusMsg('Fingerprint FAIL (SIMULATED).');
                          })
                        }
                        className="flex-1 h-7 rounded-[4px] border border-[#B91C1C] text-[#B91C1C] hover:bg-[#FEF2F2] text-[10.5px] font-semibold dark:text-red-300 dark:border-red-700"
                      >
                        NO (Fail)
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Stream B */}
            <div className="rounded-[6px] border border-[var(--border-hairline)] p-3 flex flex-col justify-between bg-[var(--bg-recessed)]/50">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10.5px] font-bold text-[var(--text-primary)]">
                    Stream B (ML Re-ID)
                  </span>
                  <StatusTag tone="amber">Advisory</StatusTag>
                </div>

                <div className="font-mono-tech text-[11px] font-semibold text-[var(--text-primary)]">
                  Track {latestSession.track_id ?? '—'}
                </div>

                <div className="space-y-1 text-[10.5px] font-mono-tech text-[var(--text-muted)]">
                  <div>→ {sessionTrack?.last_camera_id ?? latestSession.camera_id ?? 'cam-face'}</div>
                  <div>→ STATE: {sessionTrack?.state ?? 'QUEUE'}</div>
                </div>
              </div>

              <div className="pt-2 border-t border-[var(--border-hairline)] space-y-1">
                <div className="text-[10.5px] text-[var(--text-muted)]">
                  Similarity:{' '}
                  <strong className="font-mono-tech text-[#147A58] dark:text-emerald-300">
                    {lastSightingForTrack
                      ? `${(lastSightingForTrack.similarity * 100).toFixed(1)}%`
                      : 'N/A'}
                  </strong>
                </div>
                <div className="text-[9.5px] font-mono-tech text-[#B45309] dark:text-amber-300 uppercase">
                  Cannot auto-block alone
                </div>
              </div>
            </div>
          </div>

          {/* Fusion Result Strip */}
          <div
            className={`px-3 py-2.5 rounded-[6px] border text-[11px] font-mono-tech space-y-0.5 ${
              latestSession.status === 'DENIED'
                ? 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C] dark:bg-red-950/40 dark:border-red-800 dark:text-red-300'
                : latestSession.status === 'COMPLETED'
                  ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#147A58] dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-300'
                  : 'bg-[var(--bg-recessed)] border-[var(--border-hairline)] text-[var(--text-primary)]'
            }`}
          >
            <div className="font-semibold">
              FUSION RESULT:{' '}
              {lastFusion && lastFusion.session_id === latestSession.session_id
                ? `${lastFusion.bio_outcome} · ${lastFusion.decision}`
                : latestSession.status}
            </div>
            <div>
              VOTED CHECK:{' '}
              {sessionVoter?.voted ? 'TRUE (ALREADY VOTED)' : 'FALSE (NOT VOTED)'}
            </div>
          </div>

          {sessionBooth && (
            <div className="w-full h-9 rounded-[6px] bg-[var(--accent-primary)] text-[var(--accent-primary-fg)] text-[11px] font-semibold uppercase tracking-[0.06em] flex items-center justify-center gap-2">
              <KeyRound className="w-3.5 h-3.5" />
              BOOTH {sessionBooth.booth_id.toUpperCase()} · {sessionBooth.status}
            </div>
          )}

          {latestSession.status === 'ACTIVE' && (
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={latestSession.retries_face >= 3}
                  onClick={() =>
                    void runAction(async () => {
                      await verificationApi.retryModality(token, latestSession.session_id, 'face');
                      setStatusMsg('Face scan reset for retry.');
                    })
                  }
                  className="h-8 rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] text-[10.5px] font-semibold uppercase inline-flex items-center justify-center gap-1 disabled:opacity-40"
                >
                  <RotateCcw className="w-3 h-3" />
                  Retry ({latestSession.retries_face}/3)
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
                      setStatusMsg('Manual fallback requested for Presiding approval.');
                    })
                  }
                  className="h-8 rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] text-[10.5px] font-semibold uppercase"
                >
                  Manual Override
                </button>
              </div>
              <input
                type="text"
                value={fallbackReason}
                onChange={(e) => setFallbackReason(e.target.value)}
                placeholder="Fallback verification reason"
                className="w-full h-7 px-2 text-[11px] bg-[var(--bg-recessed)] border border-[var(--border-hairline)] rounded-[4px] text-[var(--text-muted)]"
              />
            </div>
          )}
        </>
      ) : (
        <div className="p-4 rounded-[6px] border border-dashed border-[var(--border-strong)] text-center text-[12px] text-[var(--text-muted)]">
          Select a voter above and click <strong>Start Verification Session</strong>.
        </div>
      )}

      {(statusMsg || errorMsg) && (
        <div
          className={`px-3 py-2 rounded-[5px] text-[11px] flex items-center justify-between ${
            errorMsg
              ? 'bg-[#FEF2F2] text-[#B91C1C] dark:bg-red-950/40 dark:text-red-300'
              : 'bg-[#ECFDF5] text-[#147A58] dark:bg-emerald-950/40 dark:text-emerald-300'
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
            className="fixed inset-0 bg-[#0F2440]/40"
            onClick={() => setShowEnrollModal(false)}
          />
          <form
            onSubmit={(e) => void handleEnrollSubmit(e)}
            className="relative z-10 w-full max-w-md bg-[var(--bg-surface)] border border-[var(--border-strong)] rounded-[8px] shadow-xl overflow-hidden"
          >
            <div className="px-5 py-3.5 bg-[var(--bg-recessed)] border-b border-[var(--border-hairline)] flex items-center justify-between">
              <h3 className="text-[14px] font-bold uppercase tracking-[0.04em] text-[var(--text-primary)]">
                Volunteer Enrollment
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
                <label className="block font-mono-tech text-[10px] uppercase text-[var(--text-muted)]">
                  Volunteer ID
                </label>
                <input
                  type="text"
                  required
                  value={enrollVoterId}
                  onChange={(e) => setEnrollVoterId(e.target.value)}
                  placeholder="e.g., V1004"
                  className="w-full h-9 px-3 text-[12px] font-mono-tech bg-[var(--bg-canvas)] border border-[var(--border-hairline)] rounded-[5px]"
                />
              </div>
              <div className="space-y-1">
                <label className="block font-mono-tech text-[10px] uppercase text-[var(--text-muted)]">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={enrollName}
                  onChange={(e) => setEnrollName(e.target.value)}
                  placeholder="e.g., Volunteer Delta"
                  className="w-full h-9 px-3 text-[12px] bg-[var(--bg-canvas)] border border-[var(--border-hairline)] rounded-[5px]"
                />
              </div>
              <p className="text-[11px] text-[var(--text-muted)] bg-[var(--bg-recessed)] border border-[var(--border-hairline)] rounded-[5px] p-2.5">
                Only AES-256-GCM encrypted face embeddings are stored temporarily; raw frames are
                discarded after enrollment.
              </p>
            </div>
            <div className="px-5 py-3 bg-[var(--bg-recessed)] border-t border-[var(--border-hairline)] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowEnrollModal(false)}
                className="h-8 px-3 text-[11px] font-medium text-[var(--text-muted)] bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[5px]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="h-8 px-4 text-[11px] font-semibold text-[var(--accent-primary-fg)] bg-[var(--accent-primary)] rounded-[5px]"
              >
                Register Volunteer
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
