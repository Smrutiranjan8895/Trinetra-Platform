import { z } from 'zod';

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

export const PROTOCOL_VERSION = 1 as const;
