# Trinetra Platform

Multi-biometric and Re-ID-assisted simulated polling-station prototype — Frontend, Verification Zone Server, and isolated Ballot Zone Service.

## Workspace Layout

- `shared/` — Zod schemas and JSON Schema contracts shared across Node, React, and `Trinetra-ML`
- `server/` — Verification Zone (`:4000`, `verification.db`): XState v5 state machine, fusion engine, JWT RBAC, WebSocket hub
- `ballot-service/` — Ballot Zone (`:4001`, `ballot.db`): isolated single-use token store, shuffled ballot pool, randomized `cast-batch` reporter
- `client/` — React + Vite + Tailwind UI (`/officer`, `/presiding`, `/kiosk`, `/camera`)
- `scripts/` — Seed data and developer tooling
- `tests/` — Unit, property, integration, privacy, and E2E tests

## Quick Start (Phase 0)

```bash
cp .env.example .env
npm install
npm run typecheck
npm run lint
npm test
```
