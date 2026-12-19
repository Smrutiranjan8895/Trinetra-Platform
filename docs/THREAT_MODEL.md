# Trinetra Threat Model & Security Architecture (PRD §13.2)

## 1. Scope & Trust Boundaries

Trinetra separates every polling station into two strict storage and network zones:

1. **Verification Zone (`server/` — `verification.db`)**: Stores voter identity records, encrypted face templates (`face_template_enc`), WebAuthn credential public keys (`webauthn_credentials`), Re-ID person track embeddings (`embedding_mean_enc`), alerts, and append-only audit logs.
2. **Ballot Zone (`ballot-service/` — `ballot.db`)**: Stores single-use opaque voting tokens, shuffled anonymous ballot records, and cast batches. Never receives `voter_id`, names, face vectors, WebAuthn credentials, or Re-ID tracks.
3. **ML Inference Worker (`Trinetra-ML`)**: Ephemeral stateless processor receiving camera JPEG frames over authenticated WebSocket (`/ws/worker`), keeping only encrypted/in-memory rolling gallery vectors, cleared on end-of-day reset.

Enforced statically via ESLint zone import rules (`eslint.config.mjs`) and at runtime via distinct SQLite databases / Docker volumes (`vz_data` vs. `bz_data`), distinct AES-256-GCM keys (`VZ_KEY` != `BZ_KEY`), and Caddy blocking `/internal/*` on the public Ballot Zone route.

---

## 2. Threat Matrix & Implemented Mitigations

| ID | Threat / Attack Vector | Risk | Mitigation in Prototype | Residual Risk & Production Gap |
|----|------------------------|------|-------------------------|--------------------------------|
| **T1** | **Ballot Secrecy Compromise / Vote Coercion** (correlating voter identity or exit timestamp with ballot choice) | Critical | • Ballot Zone receives only random UUID single-use `token` (never `voter_id` or `track_id`).<br>• Cast ballots enter a randomized pool (`cast_batches`) and notify `:4000` only after shuffling batch flush.<br>• `/booth` UI clears screen and resets after vote. | Statistical timing correlation if voter turnout in a micro-window is 1; mitigated by minimum batch size in production deployments. |
| **T2** | **Duplicate Voting / Re-Entry After Voting** | High | • `voters.voted` atomic compare-and-set (`UPDATE voters SET voted = 1 WHERE voter_id = ? AND voted = 0`).<br>• Face 1:N duplicate gallery scan against all enrolled templates (`T_DUP = 0.55`).<br>• Exited Re-ID tracks stay in ML gallery until end-of-day so returning silhouettes raise `ALERT: DUPLICATE_REID`. | Disguise / outfit change defeats appearance Re-ID alone; countered because Stream A (biometrics) remains mandatory and `voted` flag blocks token issuance. |
| **T3** | **Presentation Attack / Photo & Screen Spoofing at Face Station** | High | • Stream A checks `MiniFASNet` passive anti-spoof + temporal micro-motion/blink delta across multi-frame capture (`LivenessStatus`: `pass`/`fail`/`uncertain`).<br>• Spoof detection forces `AWAITING_FALLBACK` or `DENIED` + `ALERT` creation. | Prototype uses webcam optical RGB only; production kiosk requires IR depth / structured-light camera hardware. |
| **T4** | **Impersonation via Re-ID Swap or Tailgating Between Face Station & Booth** | High | • Re-ID watches `VOTING_ENTRY` for unverified (`QUEUE`) or `FLAGGED` tracks approaching booths (`CHECKPOINT_BYPASS` alert).<br>• Face-station bounding-box proximity links `track_id` to verified `voter_id`.<br>• `/booth` requires active `ARMED` token before unlocking ballot UI. | Re-ID is strictly **advisory** (Stream B cannot silently block a legitimate voter); Presiding Officer inspects frame snapshot evidence in `/presiding`. |
| **T5** | **Rogue Officer / Unauthorized Fallback Override** | High | • RBAC separates `polling_officer` and `presiding_officer` JWT roles.<br>• Polling officer can request manual fallback with written justification (`fallback_reason`), **cannot** self-approve (`requireRole(['presiding_officer'])`).<br>• Two-person custody recorded in append-only `audit_log` (SQLite triggers abort `UPDATE`/`DELETE`). | Prototype stores local SQLite audit log; production should anchor audit hash chains to an external WORM ledger / hardware HSM. |
| **T6** | **WebAuthn Passkey Replay or Cross-Origin Phishing** | Medium | • `@simplewebauthn/server` generates single-use cryptographic challenges with 5-minute TTL (`challenges` map pruned on use & expiry).<br>• Verifies `expectedOrigin`, `expectedRPID`, `requireUserVerification: true`, and monotonically increments `counter` in `webauthn_credentials`. | When client runs without platform authenticator or over plain HTTP LAN IP, UI falls back to `SIMULATED` officer attestation (explicitly tagged `method: 'simulated'` in DB & audit log). |
| **T7** | **Database Theft / Biometric Data Retention (DPDP Act 2023 Compliance)** | High | • Face and track templates encrypted at rest with AES-256-GCM (`VZ_KEY`, random 96-bit IV + auth tag).<br>• `POST /admin/end-of-day` wipes `face_template_enc`, `webauthn_credentials`, `tracks`, `sessions`, `alerts`, runs `VACUUM;`, and resets `Trinetra-ML` memory (`reset_day`). | `ballot.db` preserves cast totals while remaining structurally unlinkable to wiped identities. Production keys should reside in KMS/HSM instead of `.env`. |
| **T8** | **Tampered ML Worker / Camera Spoof Injection** | Medium | • `/ws/worker` authenticates shared `ML_WORKER_SECRET` (timing-safe comparison).<br>• `/ws/camera` requires officer-approved pairing code before a browser/phone camera enters `cameras` registry.<br>• Strict Zod & JSON Schema validation on all WS/HTTP messages. | Demo MJPEG preview stream uses query-param JWT over TLS; production RTSP cameras should live on a segmented VLAN. |

---

## 3. Data Lifecycle & Privacy Checklist (DPDP Act 2023 Alignment)

1. **Purpose Limitation & Informed Consent:** Enrollment UI (`/officer`) triggers explicit volunteer enrollment for face templates and WebAuthn passkeys only for session verification.
2. **Storage Minimization:** Raw camera video is processed in-memory by `Trinetra-ML` (bounded frame queue `max_queue_depth = 2`) and never persisted to disk as continuous video; only single-frame evidence snapshots attach to anomaly alerts.
3. **End-of-Day Erasure:** Presiding Officer password-confirmed `POST /admin/end-of-day` atomically purges all biometric templates, passkey credentials, Re-ID track vectors, and alert snapshots across both the Verification Server database and the active ML Worker memory.
