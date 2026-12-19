import type {
  AlertLevel,
  AlertStatus,
  BoothAssignmentStatus,
  CameraSource,
  CameraStatus,
  CameraZone,
  FingerprintMethod,
  LivenessStatus,
  TrackState,
  UserRole,
} from '@trinetra/shared';
import type {
  AuthenticationResponseJSON,
  PublicKeyCredentialCreationOptionsJSON,
  PublicKeyCredentialRequestOptionsJSON,
  RegistrationResponseJSON,
} from '@simplewebauthn/browser';
import { VZ_API_URL } from './env';

export interface LoginResponse {
  token: string;
  user_id: string;
  role: UserRole;
}

export interface VoterSummary {
  voter_id: string;
  full_name: string;
  voted: number;
  version: number;
  has_face_template?: boolean;
  has_webauthn?: boolean;
}

export interface TrackSummary {
  track_id: string;
  state: TrackState;
  last_camera_id: string | null;
  last_seen_ms: number | null;
  version: number;
}

export interface SessionSummary {
  session_id: string;
  voter_id: string;
  track_id: string | null;
  camera_id: string | null;
  face_score: number | null;
  liveness: string | null;
  duplicate_score: number | null;
  fp_passed: number | null;
  fp_method: string | null;
  retries_face: number;
  retries_fp: number;
  status: 'ACTIVE' | 'AWAITING_FALLBACK' | 'APPROVED' | 'DENIED' | 'COMPLETED';
  fallback_reason: string | null;
  requested_by: string | null;
  approved_by: string | null;
  created_ms: number;
  updated_ms: number;
}

export interface AlertSummary {
  alert_id: string;
  level: AlertLevel;
  kind: string;
  track_id: string | null;
  status: AlertStatus;
  resolved_by: string | null;
  created_ms: number;
  evidence: Array<{
    alert_id: string;
    frame_ref: string | null;
    score: number | null;
    camera_id: string | null;
  }>;
}

export interface CameraSummary {
  camera_id: string;
  source: CameraSource;
  zone: CameraZone;
  status: CameraStatus;
}

export interface PendingPairingSummary {
  code: string;
  label: string;
  source: CameraSource;
  createdAtMs: number;
}

export interface BoothAssignmentSummary {
  booth_id: string;
  voter_id: string;
  status: BoothAssignmentStatus;
}

export interface AuditEntry {
  seq: number;
  actor: string;
  action: string;
  detail: string | null;
  ts_ms: number;
}

export interface HealthSummary {
  status: string;
  zone: string;
  worker_online: boolean;
  latest_seq: number;
}

async function vzFetch<T>(path: string, token: string | null, init?: RequestInit): Promise<T> {
  const headers: Record<string, string> = {
    ...(init?.headers as Record<string, string> | undefined),
  };
  if (init?.body && !headers['content-type']) {
    headers['content-type'] = 'application/json';
  }
  if (token) {
    headers.authorization = `Bearer ${token}`;
  }
  const res = await fetch(`${VZ_API_URL}${path}`, { ...init, headers });
  const text = await res.text();
  const data = text ? (JSON.parse(text) as T & { error?: string }) : ({} as T & { error?: string });
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const verificationApi = {
  health: () => vzFetch<HealthSummary>('/health', null),

  login: (user_id: string, password: string) =>
    vzFetch<LoginResponse>('/auth/login', null, {
      method: 'POST',
      body: JSON.stringify({ user_id, password }),
    }),

  listVoters: (token: string) => vzFetch<{ voters: VoterSummary[] }>('/voters', token),

  enrollVoter: (token: string, body: { voter_id: string; full_name: string; camera_id?: string }) =>
    vzFetch<{ ok: boolean; voter_id: string; sent_to_worker: boolean }>('/voters/enroll', token, {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  listTracks: (token: string) => vzFetch<{ tracks: TrackSummary[] }>('/tracks', token),

  resolveTrack: (token: string, trackId: string, action: 'clear' | 'deny') =>
    vzFetch<{ ok: boolean; track: TrackSummary }>(`/tracks/${trackId}/resolve`, token, {
      method: 'POST',
      body: JSON.stringify({ action }),
    }),

  listSessions: (token: string) => vzFetch<{ sessions: SessionSummary[] }>('/sessions', token),

  listBooths: (token: string) => vzFetch<{ booths: BoothAssignmentSummary[] }>('/booths', token),

  startSession: (token: string, body: { voter_id: string; track_id: string; camera_id: string }) =>
    vzFetch<{ session: SessionSummary }>('/sessions', token, {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  triggerFaceScan: (token: string, sessionId: string) =>
    vzFetch<{ ok: boolean; sent_to_worker: boolean }>(`/sessions/${sessionId}/face-scan`, token, {
      method: 'POST',
    }),

  submitFingerprint: (
    token: string,
    sessionId: string,
    passed: boolean,
    method: FingerprintMethod = 'simulated',
  ) =>
    vzFetch<{ session: SessionSummary }>(`/sessions/${sessionId}/fingerprint`, token, {
      method: 'POST',
      body: JSON.stringify({ passed, method }),
    }),

  webauthnRegisterOptions: (token: string, voterId: string) =>
    vzFetch<{ options: PublicKeyCredentialCreationOptionsJSON }>(
      '/webauthn/register/options',
      token,
      {
        method: 'POST',
        body: JSON.stringify({ voter_id: voterId }),
      },
    ),

  webauthnRegisterVerify: (
    token: string,
    voterId: string,
    response: RegistrationResponseJSON,
  ) =>
    vzFetch<{ verified: boolean; cred_id: string | null }>('/webauthn/register/verify', token, {
      method: 'POST',
      body: JSON.stringify({ voter_id: voterId, response }),
    }),

  webauthnAuthOptions: (token: string, sessionId: string) =>
    vzFetch<{ options: PublicKeyCredentialRequestOptionsJSON }>('/webauthn/auth/options', token, {
      method: 'POST',
      body: JSON.stringify({ session_id: sessionId }),
    }),

  webauthnAuthVerify: (
    token: string,
    sessionId: string,
    response: AuthenticationResponseJSON,
  ) =>
    vzFetch<{ verified: boolean; session: SessionSummary }>('/webauthn/auth/verify', token, {
      method: 'POST',
      body: JSON.stringify({ session_id: sessionId, response }),
    }),

  retryModality: (token: string, sessionId: string, modality: 'face' | 'fingerprint') =>
    vzFetch<{ session: SessionSummary }>(`/sessions/${sessionId}/retry`, token, {
      method: 'POST',
      body: JSON.stringify({ modality }),
    }),

  requestFallback: (token: string, sessionId: string, reason: string) =>
    vzFetch<{ session: SessionSummary }>(`/sessions/${sessionId}/fallback/request`, token, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),

  approveFallback: (token: string, sessionId: string, approved: boolean) =>
    vzFetch<{ session: SessionSummary }>(`/sessions/${sessionId}/fallback/approve`, token, {
      method: 'POST',
      body: JSON.stringify({ approved }),
    }),

  resetBoothToken: (token: string, sessionId: string) =>
    vzFetch<{ ok: boolean; booth_id: string }>(`/sessions/${sessionId}/reset-token`, token, {
      method: 'POST',
    }),

  listCameras: (token: string) =>
    vzFetch<{ cameras: CameraSummary[]; pending_pairings: PendingPairingSummary[] }>(
      '/cameras',
      token,
    ),

  approvePairing: (token: string, code: string, camera_id: string, zone: CameraZone) =>
    vzFetch<{ camera: CameraSummary }>(`/cameras/pair/${code}/approve`, token, {
      method: 'POST',
      body: JSON.stringify({ camera_id, zone }),
    }),

  updateCamera: (
    token: string,
    cameraId: string,
    body: { source?: CameraSource; zone?: CameraZone; status?: CameraStatus },
  ) =>
    vzFetch<{ camera: CameraSummary }>(`/cameras/${cameraId}`, token, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),

  listAlerts: (token: string) => vzFetch<{ alerts: AlertSummary[] }>('/alerts', token),

  actOnAlert: (token: string, alertId: string, action: 'ack' | 'resolve' | 'escalate') =>
    vzFetch<{ alert: AlertSummary }>(`/alerts/${alertId}/${action}`, token, {
      method: 'POST',
    }),

  listAudit: (token: string) => vzFetch<{ audit: AuditEntry[] }>('/audit', token),

  exportAuditCsvUrl: () => `${VZ_API_URL}/audit?format=csv`,

  mjpegUrl: (cameraId: string, token: string) =>
    `${VZ_API_URL}/video/${encodeURIComponent(cameraId)}?token=${encodeURIComponent(token)}`,

  endOfDayWipe: (token: string, password: string) =>
    vzFetch<{ ok: boolean; message: string }>('/admin/end-of-day', token, {
      method: 'POST',
      body: JSON.stringify({ password }),
    }),

  // Dev / Demo Simulator helpers
  simulateReid: (
    token: string,
    body: {
      camera_id: string;
      global_track_id: string;
      similarity?: number;
      quality?: number;
    },
  ) =>
    vzFetch<{ ok: boolean }>('/dev/simulate/reid', token, {
      method: 'POST',
      body: JSON.stringify({
        type: 'reid_sighting',
        event_id: crypto.randomUUID(),
        camera_id: body.camera_id,
        local_track_id: 1,
        global_track_id: body.global_track_id,
        bbox: [40, 30, 120, 260],
        similarity: body.similarity ?? 0.88,
        quality: body.quality ?? 0.86,
        frame_ref: `sim_${Date.now()}`,
      }),
    }),

  simulateFace: (
    token: string,
    body: {
      session_id: string;
      claimed_voter_id: string;
      face_score: number;
      liveness: LivenessStatus;
      duplicate_candidates?: Array<{ voter_id: string; score: number }>;
    },
  ) =>
    vzFetch<{ ok: boolean; session: SessionSummary | null }>('/dev/simulate/face', token, {
      method: 'POST',
      body: JSON.stringify({
        type: 'face_result',
        event_id: crypto.randomUUID(),
        session_id: body.session_id,
        claimed_voter_id: body.claimed_voter_id,
        face_score: body.face_score,
        liveness: body.liveness,
        quality: 0.9,
        duplicate_candidates: body.duplicate_candidates ?? [],
      }),
    }),
};
