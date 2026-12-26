# Belden Platform

Digital property-maintenance platform connecting residents, property managers, Belden
operations, and approved maintenance companies/technicians.

Full Phase 0 analysis (business understanding, scope, architecture, ERD, role/permission
matrix, status-transition matrix, API catalogue, sprint plan, risk register) lives in
[`docs/`](./docs/architecture/00-overview.md) — read that before touching the code.

## Vision

Belden is the single digital system of record for property maintenance in Saudi Arabia: a
resident reports a problem — by app or by WhatsApp — and Belden operations, the property
manager, the maintenance provider and the technician all work from the same ticket, the same
quotation, the same schedule and the same audit trail, from first message to resident sign-off.

## Goals

- Residents can raise a maintenance request in under a minute, from the resident app or by
  messaging WhatsApp directly — no account setup, no phone call.
- Every request carries one auditable status history — submission, classification, quotation,
  approval, scheduling, dispatch, completion — enforced by a single status-transition matrix,
  never bypassed.
- Routine, clearly-classified requests reach a scheduled technician visit automatically, at a
  pre-agreed rate, with no manual ops click — while anything ambiguous or above policy still
  gets a human decision.
- Property managers and Belden ops approve spend through policy-driven bands (auto-approve
  below a threshold, escalate above it) instead of ad hoc sign-off.
- Every module (requests, quotations, scheduling, work orders) is tenant-scoped, role-guarded
  and independently testable, so the platform can keep growing without re-litigating the data
  model.

## Progress

<!-- PROGRESS:TABLE:START -->
| Task | Status | Priority | Requirements done |
|---|---|---|---|
| [Phase 0 — Business Analysis & Architecture](./docs/architecture/00-overview.md) | 🟢 Done | High | 6 / 6 |
| [Phase 1 — Monorepo & API Foundation](./docs/operations/sprint-plan.md#phase-1--foundation-sprint-1) | 🟢 Done | High | 5 / 5 |
| [Phase 2 — Auth, Users & Core Setup](./docs/operations/sprint-plan.md#phase-2--auth--core-setup-sprint-2) | 🟢 Done | High | 4 / 4 |
| [Phase 3 — Maintenance Requests & WhatsApp Intake](./docs/integrations/whatsapp-intake.md) | 🟢 Done | High | 6 / 6 |
| [Phase 4 — Quotations & Approvals](./docs/operations/sprint-plan.md#phase-4--quotations--approvals-sprint-5) | 🟢 Done | High | 5 / 5 |
| [Phase 5 — Scheduling & Work Orders](./docs/operations/sprint-plan.md#phase-5--scheduling--work-orders-sprint-6-7) | 🟢 Done | High | 4 / 4 |
| [WhatsApp Clear-Request Auto-Dispatch](./docs/integrations/whatsapp-intake.md) | 🟢 Done | Medium | 5 / 5 |
| [Phase 6 — SLA & Notifications](./docs/operations/sprint-plan.md#phase-6--sla--notifications-sprint-8) | 🟢 Done | Medium | 2 / 2 |
| [Phase 7 — Contracts, Invoices, Reports](./docs/operations/sprint-plan.md#phase-7--contracts-invoices-reports-sprint-9) | 🟢 Done | Medium | 3 / 3 |
| [Phase 8 — Pilot Readiness](./docs/operations/sprint-plan.md#phase-8--pilot-readiness-sprint-10) | 🟣 To Do | High | 0 / 5 |
<!-- PROGRESS:TABLE:END -->
Status lives in `progress.json`. The table above is generated from it — do not edit it by hand; run `node scripts/generate-progress-readme.mjs` after changing `progress.json`.
Status lives in `progress.json`. The table above is generated from it — do not edit it by hand; run `node scripts/generate-progress-readme.mjs` after changing `progress.json`.

## Monorepo layout

```
apps/            api (NestJS), admin-web / provider-web / property-manager-web (Next.js),
                 resident-mobile (Flutter)
packages/        shared-types, validation, ui-web, api-client, localization, configuration
infrastructure/  docker, ci-cd, monitoring
docs/            architecture, api, database, workflows, operations
```

## Prerequisites

- Node.js ≥ 20, npm ≥ 10
- Docker + Docker Compose
- Flutter SDK (for `apps/resident-mobile` only)

## Local development

```bash
# 1. Install all workspace dependencies
npm install

# 2. Start Postgres, Redis, MinIO
docker compose -f infrastructure/docker/docker-compose.yml up -d postgres redis minio

# 3. Configure the API
cp apps/api/.env.example apps/api/.env

# 4. Generate Prisma client, run migrations, seed
npm run prisma:generate
npm run prisma:migrate --workspace apps/api
npm run seed

# 5. Run the API
npm run dev:api
# → http://localhost:3000/api/docs (Swagger)
# → http://localhost:3000/api/v1/health

# 6. Run a web app (in another terminal)
npm run dev:admin-web
```

## Testing

```bash
npm run test --workspace apps/api
```

## Current status

- ✅ Phase 0 — Analysis & Architecture (see `docs/`)
- ✅ Phase 1 — Foundation (monorepo, Docker Compose, NestJS bootstrap, Prisma schema/migrations/seed, CI)
- 🚧 Phase 2 — Auth, Users, Roles/Permissions, Organizations (first vertical slice implemented as the reference pattern for remaining modules)
- ⬜ Phases 3-8 — see `docs/operations/sprint-plan.md`

## License

Proprietary — internal Belden project.
