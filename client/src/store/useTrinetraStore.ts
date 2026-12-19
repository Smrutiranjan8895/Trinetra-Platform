import { create } from 'zustand';
import type { TrackState, UserRole, WsEnvelope } from '@trinetra/shared';
import {
  verificationApi,
  type AlertSummary,
  type AuditEntry,
  type BoothAssignmentSummary,
  type CameraSummary,
  type PendingPairingSummary,
  type SessionSummary,
  type TrackSummary,
  type VoterSummary,
} from '../lib/verificationApi';
import { VZ_WS_URL } from '../lib/env';

export interface FusionSnapshot {
  session_id: string;
  voter_id: string;
  track_id: string | null;
  bio_outcome: string;
  decision: string;
  reason: string;
  face_score: number | null;
  liveness: string | null;
  fp_passed: boolean;
  fp_method: string | null;
}

interface TrinetraState {
  token: string | null;
  userId: string | null;
  role: UserRole | null;
  wsConnected: boolean;
  workerOnline: boolean;
  lastSeq: number;
  voters: VoterSummary[];
  tracks: TrackSummary[];
  sessions: SessionSummary[];
  booths: BoothAssignmentSummary[];
  alerts: AlertSummary[];
  cameras: CameraSummary[];
  pendingPairings: PendingPairingSummary[];
  audit: AuditEntry[];
  lastFusion: FusionSnapshot | null;
  stateFilter: TrackState | null;
  deskTrackId: string;
  deskVoterId: string;
  recentSightings: Array<{
    camera_id: string;
    global_track_id: string;
    zone: string;
    similarity: number;
    server_ts_ms: number;
  }>;

  setAuth: (token: string, userId: string, role: UserRole) => void;
  setStateFilter: (state: TrackState | null) => void;
  loadTrackIntoDesk: (trackId: string, voterId?: string) => void;
  setDeskSelection: (voterId: string, trackId: string) => void;
  logout: () => void;
  refreshAll: () => Promise<void>;
  connectAdminWs: () => () => void;
}

const STORAGE_KEY = 'trinetra_auth';

function loadSavedAuth(): { token: string | null; userId: string | null; role: UserRole | null } {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return { token: null, userId: null, role: null };
    return JSON.parse(raw) as { token: string | null; userId: string | null; role: UserRole | null };
  } catch {
    return { token: null, userId: null, role: null };
  }
}

const saved = loadSavedAuth();

export const useTrinetraStore = create<TrinetraState>((set, get) => ({
  token: saved.token,
  userId: saved.userId,
  role: saved.role,
  wsConnected: false,
  workerOnline: false,
  lastSeq: 0,
  voters: [],
  tracks: [],
  sessions: [],
  booths: [],
  alerts: [],
  cameras: [],
  pendingPairings: [],
  audit: [],
  lastFusion: null,
  stateFilter: null,
  deskTrackId: 'P1',
  deskVoterId: 'V1001',
  recentSightings: [],

  setAuth: (token, userId, role) => {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ token, userId, role }));
    set({ token, userId, role });
  },

  setStateFilter: (stateFilter) => set({ stateFilter }),

  loadTrackIntoDesk: (trackId, voterId) =>
    set((s) => ({
      deskTrackId: trackId,
      deskVoterId: voterId && voterId !== '—' ? voterId : s.deskVoterId,
    })),

  setDeskSelection: (deskVoterId, deskTrackId) => set({ deskVoterId, deskTrackId }),

  logout: () => {
    sessionStorage.removeItem(STORAGE_KEY);
    set({
      token: null,
      userId: null,
      role: null,
      wsConnected: false,
      voters: [],
      tracks: [],
      sessions: [],
      booths: [],
      alerts: [],
      cameras: [],
      pendingPairings: [],
      audit: [],
      lastFusion: null,
    });
  },

  refreshAll: async () => {
    const { token, role } = get();
    if (!token) return;
    const [health, votersRes, tracksRes, sessionsRes, boothsRes, alertsRes, camerasRes] =
      await Promise.all([
        verificationApi.health(),
        verificationApi.listVoters(token),
        verificationApi.listTracks(token),
        verificationApi.listSessions(token),
        verificationApi.listBooths(token),
        verificationApi.listAlerts(token),
        verificationApi.listCameras(token),
      ]);

    let auditRows: AuditEntry[] = [];
    if (role === 'presiding_officer') {
      const auditRes = await verificationApi.listAudit(token);
      auditRows = auditRes.audit;
    }

    set({
      workerOnline: health.worker_online,
      lastSeq: Math.max(get().lastSeq, health.latest_seq),
      voters: votersRes.voters,
      tracks: tracksRes.tracks,
      sessions: sessionsRes.sessions,
      booths: boothsRes.booths,
      alerts: alertsRes.alerts,
      cameras: camerasRes.cameras,
      pendingPairings: camerasRes.pending_pairings,
      audit: auditRows,
    });
  },

  connectAdminWs: () => {
    let closed = false;
    let ws: WebSocket | null = null;
    let retryTimer: number | null = null;

    const open = () => {
      const { token, lastSeq } = get();
      if (!token || closed) return;

      ws = new WebSocket(`${VZ_WS_URL}/ws/admin?token=${encodeURIComponent(token)}`);
      ws.onopen = () => {
        set({ wsConnected: true });
        ws?.send(JSON.stringify({ type: 'subscribe', after_seq: lastSeq }));
      };

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data as string) as WsEnvelope;
          if (typeof msg.seq === 'number' && msg.seq > get().lastSeq) {
            set({ lastSeq: msg.seq });
          }
          if (msg.type === 'fusion_result') {
            set({ lastFusion: msg.payload as FusionSnapshot });
          } else if (msg.type === 'worker_status') {
            const p = msg.payload as { online: boolean };
            set({ workerOnline: p.online });
          } else if (msg.type === 'sighting') {
            const s = msg.payload as {
              camera_id: string;
              global_track_id: string;
              zone: string;
              similarity: number;
              server_ts_ms: number;
            };
            set((prev) => ({
              recentSightings: [s, ...prev.recentSightings].slice(0, 20),
            }));
          }

          if (
            msg.type === 'state_changed' ||
            msg.type === 'alert_created' ||
            msg.type === 'alert_updated' ||
            msg.type === 'camera_status' ||
            msg.type === 'camera_pair_requested' ||
            msg.type === 'fusion_result' ||
            msg.type === 'voter_enrolled'
          ) {
            void get().refreshAll();
          }
        } catch {
          // Ignore malformed envelopes
        }
      };

      ws.onclose = () => {
        set({ wsConnected: false });
        if (!closed) {
          retryTimer = window.setTimeout(open, 2000);
        }
      };
    };

    open();

    return () => {
      closed = true;
      if (retryTimer !== null) window.clearTimeout(retryTimer);
      ws?.close();
    };
  },
}));
