# Testing Strategy

## Pyramid
- **Unit tests** (Jest, `apps/api/src/**/*.spec.ts`): domain services in isolation — status
  transition validator, SLA timer calculator, approval-policy resolver, request-number
  generator — mocked Prisma via a repository interface.
- **Integration tests** (Jest + a real Postgres test container / `docker compose -f
  docker-compose.test.yml`): module-level, hitting the real DB through Prisma, verifying
  tenant-scoping and transactional behavior.
- **E2E tests** (Jest + Supertest against a running API, or Playwright for web flows): the 23
  critical workflows enumerated in the brief §22, mapped 1:1 below.
- **Mobile widget/integration tests** (Flutter `flutter_test` + `integration_test`): resident
  auth, request creation, attachment upload, status tracking, quotation approval, completion
  confirmation, rating.

## Brief §22 workflow → test mapping

| # | Workflow | Test type | Location (planned) |
|---|---|---|---|
| 1 | Resident authentication | E2E (API) + Flutter widget | `apps/api/test/auth.e2e-spec.ts` |
| 2 | Resident submits a maintenance request | E2E | `requests.e2e-spec.ts` |
| 3 | Resident uploads an attachment | E2E | `attachments.e2e-spec.ts` |
| 4 | Belden reviews the request | E2E | `requests.e2e-spec.ts` |
| 5 | Belden requests quotations | E2E | `quotations.e2e-spec.ts` |
| 6 | Multiple providers submit quotations | E2E | `quotations.e2e-spec.ts` |
| 7 | Quotation revisions are maintained | Integration | `quotations.service.spec.ts` |
| 8 | Authorized user approves a quotation | E2E | `quotations.e2e-spec.ts` |
| 9 | Unauthorized user cannot approve a quotation | E2E (negative) | `quotations.e2e-spec.ts` |
| 10 | Work order is created | E2E | `work-orders.e2e-spec.ts` |
| 11 | Appointment is scheduled | E2E | `scheduling.e2e-spec.ts` |
| 12 | Technician is assigned | E2E | `work-orders.e2e-spec.ts` |
| 13 | Technician checks in | E2E | `work-orders.e2e-spec.ts` |
| 14 | Technician completes the work | E2E | `work-orders.e2e-spec.ts` |
| 15 | Resident confirms completion | E2E | `work-orders.e2e-spec.ts` |
| 16 | Resident requests rework | E2E | `work-orders.e2e-spec.ts` |
| 17 | Request is closed | E2E | `requests.e2e-spec.ts` |
| 18 | SLA warning is generated | Integration | `sla.service.spec.ts` |
| 19 | SLA breach is generated | Integration | `sla.service.spec.ts` |
| 20 | User cannot access another tenant's data | E2E (negative) | `tenant-isolation.e2e-spec.ts` |
| 21 | Provider cannot access another provider's quotation | E2E (negative) | `tenant-isolation.e2e-spec.ts` |
| 22 | PM cannot access another PM's building | E2E (negative) | `tenant-isolation.e2e-spec.ts` |
| 23 | Audit logs are generated | Integration | `audit.service.spec.ts` |

## Tooling
- Jest for unit/integration/e2e on the API.
- Playwright for cross-browser web E2E on the 3 Next.js apps (Chromium/Firefox/WebKit smoke).
- Flutter's built-in test framework for mobile.
- ESLint + Prettier + `tsc --noEmit` as a pre-commit/CI gate (not a test per se, but a quality
  gate run alongside tests).

## CI gates
Every PR runs: install → lint → typecheck → unit tests → integration tests (against an
ephemeral Postgres/Redis via `docker compose -f docker-compose.ci.yml`) → build all apps. E2E
and Flutter tests run on merge to the default branch (slower, not blocking every PR) in the
MVP CI setup; can be promoted to PR-blocking once suite runtime is measured.

## Coverage target
80% line coverage on `apps/api/src/modules/**` domain services as a guideline, not a hard gate
for MVP — code review judgement takes priority over chasing a number.
