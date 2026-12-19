import { z } from 'zod';

export const PROTOCOL_VERSION = 1 as const;

// --- Core Enums ---

export const TrackStateSchema = z.enum([
  'QUEUE',
  'VERIFIED',
  'INSIDE',
  'VOTED',
  'EXITED',
  'FLAGGED',
]);
export type TrackState = z.infer<typeof TrackStateSchema>;

export const CameraZoneSchema = z.enum([
  'ENTRY',
  'QUEUE',
  'PRE_VERIFICATION',
  'FACE_STATION',
  'VOTING_ENTRY',
  'EXIT',
  'UNASSIGNED',
]);
export type CameraZone = z.infer<typeof CameraZoneSchema>;

export const CameraSourceSchema = z.enum(['browser', 'usb', 'rtsp']);
export type CameraSource = z.infer<typeof CameraSourceSchema>;

export const CameraStatusSchema = z.enum(['online', 'offline', 'paused']);
export type CameraStatus = z.infer<typeof CameraStatusSchema>;

export const UserRoleSchema = z.enum(['polling_officer', 'presiding_officer']);
export type UserRole = z.infer<typeof UserRoleSchema>;

export const KioskStepSchema = z.enum([
  'LOOK_AT_CAMERA',
  'PLACE_FINGER',
  'PROCEED_TO_BOOTH',
  'THANK_YOU',
  'TRY_AGAIN',
  'WAIT_FOR_OFFICER',
  'IDLE',
]);
export type KioskStep = z.infer<typeof KioskStepSchema>;

export const AlertLevelSchema = z.enum(['INFO', 'REVIEW', 'ALERT']);
export type AlertLevel = z.infer<typeof AlertLevelSchema>;

export const AlertStatusSchema = z.enum(['OPEN', 'ACKED', 'RESOLVED', 'ESCALATED']);
export type AlertStatus = z.infer<typeof AlertStatusSchema>;

export const LivenessStatusSchema = z.enum(['pass', 'fail', 'uncertain']);
export type LivenessStatus = z.infer<typeof LivenessStatusSchema>;

export const FingerprintMethodSchema = z.enum(['simulated', 'webauthn']);
export type FingerprintMethod = z.infer<typeof FingerprintMethodSchema>;

export const BioOutcomeSchema = z.enum(['HIGH', 'BORDERLINE', 'LOW', 'CONFLICT']);
export type BioOutcome = z.infer<typeof BioOutcomeSchema>;

export const FusionDecisionSchema = z.enum([
  'CLEAR',
  'RETRY',
  'FALLBACK',
  'DENY',
  'REVIEW',
  'ALERT',
]);
export type FusionDecision = z.infer<typeof FusionDecisionSchema>;

export const BoothAssignmentStatusSchema = z.enum(['ARMED', 'CAST', 'RESET']);
export type BoothAssignmentStatus = z.infer<typeof BoothAssignmentStatusSchema>;

// --- WebSocket Common Envelope ---

export const WsEnvelopeSchema = z.object({
  v: z.literal(PROTOCOL_VERSION),
  type: z.string().min(1),
  event_id: z.string().min(1),
  seq: z.number().int().nonnegative(),
  ts: z.number().int().nonnegative(),
  payload: z.unknown(),
});
export type WsEnvelope<T = unknown> = Omit<z.infer<typeof WsEnvelopeSchema>, 'payload'> & {
  payload: T;
};

export const KioskMessagePayloadSchema = z.object({
  step: KioskStepSchema,
  message: z.string().min(1),
});
export type KioskMessagePayload = z.infer<typeof KioskMessagePayloadSchema>;

// --- Node <-> Python ML Contract ---

export const DuplicateCandidateSchema = z.object({
  voter_id: z.string().min(1),
  score: z.number().min(-1).max(1),
});

export const ReidSightingSchema = z.object({
  type: z.literal('reid_sighting'),
  event_id: z.string().min(1),
  camera_id: z.string().min(1),
  local_track_id: z.number().int().nonnegative(),
  global_track_id: z.string().min(1),
  bbox: z.tuple([z.number(), z.number(), z.number(), z.number()]),
  similarity: z.number().min(-1).max(1),
  quality: z.number().min(0).max(1),
  frame_ref: z.string().min(1),
});
export type ReidSighting = z.infer<typeof ReidSightingSchema>;

export const TrackCandidateSchema = z.object({
  track_id: z.string().min(1),
  area: z.number().nonnegative(),
});

export const FaceResultSchema = z.object({
  type: z.literal('face_result'),
  event_id: z.string().min(1),
  session_id: z.string().min(1),
  claimed_voter_id: z.string().min(1),
  face_score: z.number().min(-1).max(1),
  liveness: LivenessStatusSchema,
  quality: z.number().min(0).max(1),
  duplicate_candidates: z.array(DuplicateCandidateSchema).default([]),
  track_id: z.string().min(1).optional(),
  track_candidates: z.array(TrackCandidateSchema).default([]),
});
export type FaceResult = z.infer<typeof FaceResultSchema>;

export const EnrollResultSchema = z.object({
  type: z.literal('enroll_result'),
  event_id: z.string().min(1),
  voter_id: z.string().min(1),
  success: z.boolean(),
  embedding: z.array(z.number()).optional(),
  quality: z.number().min(0).max(1).optional(),
  error: z.string().optional(),
});
export type EnrollResult = z.infer<typeof EnrollResultSchema>;

export const WorkerHealthSchema = z.object({
  type: z.literal('worker_health'),
  worker_id: z.string().min(1),
  device: z.enum(['cpu', 'cuda']),
  fps_by_camera: z.record(z.number().nonnegative()).default({}),
  queue_depth: z.number().int().nonnegative().default(0),
});
export type WorkerHealth = z.infer<typeof WorkerHealthSchema>;

export const CameraConfigCmdSchema = z.object({
  type: z.literal('camera_config'),
  camera_id: z.string().min(1),
  zone: CameraZoneSchema,
  status: CameraStatusSchema,
  fps: z.number().int().min(1).max(30).default(4),
});
export type CameraConfigCmd = z.infer<typeof CameraConfigCmdSchema>;

export const StartFaceScanCmdSchema = z.object({
  type: z.literal('start_face_scan'),
  session_id: z.string().min(1),
  claimed_voter_id: z.string().min(1),
  camera_id: z.string().min(1),
});
export type StartFaceScanCmd = z.infer<typeof StartFaceScanCmdSchema>;

export const EnrollVoterCmdSchema = z.object({
  type: z.literal('enroll_voter'),
  voter_id: z.string().min(1),
  camera_id: z.string().min(1),
  frames_required: z.number().int().min(1).max(10).default(5),
});
export type EnrollVoterCmd = z.infer<typeof EnrollVoterCmdSchema>;

export const FaceGalleryEntrySchema = z.object({
  voter_id: z.string().min(1),
  embedding: z.array(z.number()).min(1),
});
export type FaceGalleryEntry = z.infer<typeof FaceGalleryEntrySchema>;

export const SyncFaceGalleryCmdSchema = z.object({
  type: z.literal('sync_face_gallery'),
  templates: z.array(FaceGalleryEntrySchema),
});
export type SyncFaceGalleryCmd = z.infer<typeof SyncFaceGalleryCmdSchema>;

export const ResetGalleryCmdSchema = z.object({
  type: z.literal('reset_gallery'),
});
export type ResetGalleryCmd = z.infer<typeof ResetGalleryCmdSchema>;

export const MlToNodeMessageSchema = z.discriminatedUnion('type', [
  ReidSightingSchema,
  FaceResultSchema,
  EnrollResultSchema,
  WorkerHealthSchema,
]);
export type MlToNodeMessage = z.infer<typeof MlToNodeMessageSchema>;

export const NodeToMlMessageSchema = z.discriminatedUnion('type', [
  CameraConfigCmdSchema,
  StartFaceScanCmdSchema,
  EnrollVoterCmdSchema,
  SyncFaceGalleryCmdSchema,
  ResetGalleryCmdSchema,
]);
export type NodeToMlMessage = z.infer<typeof NodeToMlMessageSchema>;

// --- Ballot Zone Internal & Booth API Schemas ---

export const IssueTokenRequestSchema = z.object({
  booth_id: z.string().min(1),
  token: z.string().min(32),
});
export type IssueTokenRequest = z.infer<typeof IssueTokenRequestSchema>;

export const RevokeTokenRequestSchema = z.object({
  booth_id: z.string().min(1),
});
export type RevokeTokenRequest = z.infer<typeof RevokeTokenRequestSchema>;

export const CastBallotRequestSchema = z.object({
  booth_id: z.string().min(1),
  token: z.string().min(32),
  choice: z.string().min(1).max(128),
});
export type CastBallotRequest = z.infer<typeof CastBallotRequestSchema>;

export const CastBatchCallbackSchema = z.object({
  batch_id: z.string().min(1),
  booth_ids: z.array(z.string().min(1)).min(1),
});
export type CastBatchCallback = z.infer<typeof CastBatchCallbackSchema>;

export const TokenExpiredCallbackSchema = z.object({
  booth_id: z.string().min(1),
});
export type TokenExpiredCallback = z.infer<typeof TokenExpiredCallbackSchema>;

export const BallotCandidateSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  party: z.string().min(1),
  symbol: z.string().min(1),
});
export type BallotCandidate = z.infer<typeof BallotCandidateSchema>;

export const DEFAULT_BALLOT_CANDIDATES: BallotCandidate[] = [
  { id: 'CAND_1', name: 'Aarav Sharma', party: 'Civic Progress Party', symbol: 'Sun' },
  { id: 'CAND_2', name: 'Meera Nair', party: 'Democratic Renewal Front', symbol: 'Leaf' },
  { id: 'CAND_3', name: 'Rohan Verma', party: 'Digital Commons Alliance', symbol: 'Bridge' },
  { id: 'NOTA', name: 'None of the Above', party: 'Independent Option', symbol: 'Blank' },
];
