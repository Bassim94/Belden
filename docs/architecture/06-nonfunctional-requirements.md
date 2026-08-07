# 6. Non-Functional Requirements (NFR)

| ID | Category | Requirement |
|----|----------|-------------|
| NFR-01 | Performance | P95 API response time < 400ms for read endpoints, < 800ms for write endpoints under nominal pilot load (≤200 concurrent users). |
| NFR-02 | Scalability | Modular monolith must allow extracting a module to its own service later without a data-model rewrite (clear module boundaries, no cross-module direct table access — only via service interfaces). |
| NFR-03 | Availability | Target 99.5% during pilot; health checks (`/health`, `/health/db`, `/health/redis`) for orchestrator readiness/liveness probes. |
| NFR-04 | Security | OWASP ASVS L2-aligned controls: see [08-security-model.md](./08-security-model.md). |
| NFR-05 | Multi-tenancy | Zero cross-tenant data leakage — enforced at the query layer (Prisma middleware / repository-level org scoping), verified by automated tests (brief §22 items 20-22). |
| NFR-06 | Internationalization | Full Arabic/English parity; RTL mirrors layout, not just text direction, on every screen. |
| NFR-07 | Accessibility | Web components meet WCAG 2.1 AA basics: labeled inputs, focus order, color contrast, keyboard navigation. |
| NFR-08 | Observability | Structured JSON logs (request id, user id, org id, latency); correlation id propagated across API → workers. |
| NFR-09 | Data integrity | All multi-step writes (e.g., approve quotation → create work order) run inside a DB transaction. |
| NFR-10 | Auditability | Audit logs are append-only (no UPDATE/DELETE grants at the DB role level for the audit table in production). |
| NFR-11 | Maintainability | TypeScript strict mode, ESLint+Prettier enforced pre-commit and in CI; no module file mixes unrelated responsibilities (brief §21). |
| NFR-12 | Portability | Local dev fully reproducible via `docker compose up`; no developer-machine-specific setup steps. |
| NFR-13 | Backup/Restore | Nightly automated PostgreSQL backups (documented procedure) with a tested restore runbook before pilot go-live. |
| NFR-14 | Data retention | Soft-deletion (`deleted_at`) on user-facing entities; audit/history tables are never physically deleted. |
| NFR-15 | API stability | All endpoints versioned under `/api/v1`; breaking changes require a new version path, not a silent contract change. |
