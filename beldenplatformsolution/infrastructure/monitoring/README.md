# Monitoring & Logging (placeholder)

MVP scope keeps this lightweight and self-hosted-friendly:

- **Logs**: `apps/api` emits structured JSON logs via `nestjs-pino`; in dev they pretty-print,
  in staging/production they are shipped to whatever the deployment target's log aggregator is
  (e.g. CloudWatch, Loki) — no code change required, only the `LOG_PRETTY` env flag.
- **Health checks**: `/api/v1/health`, `/api/v1/health/db`, `/api/v1/health/redis` are wired for
  container-orchestrator liveness/readiness probes (see `apps/api/src/modules/health`).
- **Metrics**: out of scope for MVP coding phase; recommended follow-on is a
  `/metrics` Prometheus endpoint via `@willsoto/nestjs-prometheus` once pilot traffic exists.
- **Error tracking**: recommended follow-on is Sentry (or equivalent) wired into the global
  exception filter — not included in MVP to avoid an external dependency with no contract yet.

This directory is the intended home for actual dashboards/alert configs once a target
observability stack is chosen (Phase 8 activity, see docs/architecture/09-risk-register.md).
