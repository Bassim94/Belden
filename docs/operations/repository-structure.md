# Repository Structure

The suggested structure from the brief is adopted with minor, justified adjustments (npm
workspaces instead of an unspecified monorepo tool, and a `prisma/` location under `apps/api`
since Prisma is app-owned in a modular monolith, not a separate package).

```text
Training/                            # repo root (monorepo root)
├── apps/
│   ├── api/                         # NestJS modular-monolith backend
│   │   ├── src/
│   │   │   ├── modules/             # one folder per domain module (auth, users, requests, ...)
│   │   │   ├── common/              # guards, interceptors, filters, decorators
│   │   │   ├── config/              # typed config loader (env validation)
│   │   │   ├── workers/             # BullMQ processors
│   │   │   └── main.ts
│   │   ├── prisma/
│   │   │   ├── schema.prisma
│   │   │   ├── migrations/
│   │   │   └── seed.ts
│   │   └── test/                    # e2e tests
│   ├── admin-web/                   # Belden internal web app (Next.js)
│   ├── provider-web/                # Service Provider portal (Next.js)
│   ├── property-manager-web/        # Property Manager portal (Next.js)
│   └── resident-mobile/             # Flutter app
├── packages/
│   ├── shared-types/                # Enums, DTO-shape types, status-transition matrix
│   ├── validation/                  # Shared class-validator schemas / zod schemas
│   ├── ui-web/                      # Shared React component library (Tailwind-based)
│   ├── api-client/                  # Typed fetch client generated from OpenAPI
│   ├── localization/                # ar/en dictionaries, RTL helpers
│   └── configuration/               # Shared eslint/tsconfig/prettier base configs
├── infrastructure/
│   ├── docker/                      # Dockerfiles + docker-compose.yml
│   ├── ci-cd/                       # Reusable CI workflow fragments
│   └── monitoring/                  # Log/metric config placeholders
├── docs/
│   ├── architecture/
│   ├── api/
│   ├── database/
│   ├── workflows/
│   └── operations/
├── .github/workflows/               # CI pipelines
├── package.json                     # npm workspaces root
└── README.md
```

## Why npm workspaces (not Nx/Turborepo) for MVP
The brief says "do not over-engineer." npm workspaces + per-app `package.json` scripts is
sufficient for 4 TS apps + shared packages at MVP scale, with zero extra tooling to learn. If
build-graph caching becomes a real pain point post-pilot, Turborepo can be layered in without
restructuring folders.
