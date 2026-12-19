# Trinetra Platform

Multi-biometric and Re-ID-assisted simulated polling-station prototype — React Civic Frontend (`client/`), Verification Zone Server (`server/`), and isolated Ballot Zone Service (`ballot-service/`).

## Architecture & Workspace Layout

- `shared/` — Zod schemas and JSON Schema contracts (`protocol-schema.json`) shared across Node, React, and sibling repo `Trinetra-ML`
- `server/` — Verification Zone (`:4000`, `verification.db`): XState v5 track state machine, Stream A + B decision engine, WebAuthn FIDO2 server (`@simplewebauthn/server`), AES-256-GCM biometric encryption, JWT RBAC, WebSocket hub
- `ballot-service/` — Isolated Ballot Zone (`:4001`, `ballot.db`): single-use anonymous voting tokens, randomized ballot pool, delayed shuffled `cast-batch` callback, zero PII storage
- `client/` — Light-first civic React + Vite + Tailwind v4 UI:
  - `/login` — Role-authenticated entry (`polling_officer` / `presiding_officer`)
  - `/officer` — 3-column Verification Console (Face scan + WebAuthn/Simulated Fingerprint + Live Track State Pipeline + Multi-Camera Re-ID Wall + Security Feed)
  - `/presiding` — Command Center (4-KPI row, Co-Approval queue, Camera Registry, Session & End-of-Day Privacy Wipe, Append-only Audit CSV export)
  - `/kiosk` & `/booth` — Voter guidance kiosk and isolated booth terminal unlocked strictly by token
  - `/camera` — Phone/laptop multi-angle browser camera streamer with pairing workflow
- `deploy/` — Production Dockerfiles (`Dockerfile.server`, `Dockerfile.ballot`), Oracle Cloud `docker-compose.yml`, `Caddyfile`, and `cloudflared-dev.ps1`
- `docs/THREAT_MODEL.md` — Detailed security boundaries, threat matrix, and DPDP Act 2023 compliance notes
- `tests/` — Vitest unit, integration, state-machine, isolation, E2E, and WebAuthn tests

## Local Development

```bash
cp .env.example .env
npm install
npm run seed
npm run dev
```

Default seeded accounts (dev only):
- Polling Officer: `officer-1` / `ChangeMeOfficer1!`
- Presiding Officer: `presiding-1` / `ChangeMePresiding1!`

## Verification Commands

```bash
npm run build
npm run typecheck
npm run lint
npm test
```

## Cloud Deployment

- **Frontend (`client/`):** Deploy to Vercel using `client/vercel.json` and set `VITE_VZ_API_URL`, `VITE_VZ_WS_URL`, `VITE_BZ_API_URL`, `VITE_BZ_WS_URL`.
- **Backends (`server/` + `ballot-service/`):** Run `docker compose -f deploy/docker-compose.yml up -d --build` on an Oracle Cloud Always Free VM behind `deploy/Caddyfile` (HTTPS/WSS, blocking external `/internal/*` access, isolated `vz_data` and `bz_data` volumes).
- **Local Phone Camera / WebAuthn HTTPS Demo:** Run `deploy/cloudflared-dev.ps1` to open `https://*.trycloudflare.com` tunnels.
