# Belden Platform

Digital property-maintenance platform connecting residents, property managers, Belden
operations, and approved maintenance companies/technicians.

Full Phase 0 analysis (business understanding, scope, architecture, ERD, role/permission
matrix, status-transition matrix, API catalogue, sprint plan, risk register) lives in
[`docs/`](./docs/architecture/00-overview.md) — read that before touching the code.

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
