# 3. MVP Scope

## 3.1 In scope

- Full maintenance-request lifecycle: submission → classification → quotation → approval →
  scheduling → work order → completion → resident confirmation → invoice recording → rating.
- Four client applications: Resident mobile (Flutter), Belden admin web, Service Provider web,
  Property Manager web (all Next.js/TS).
- One backend: NestJS modular monolith, REST + Swagger, PostgreSQL via Prisma.
- RBAC + granular permissions, strict multi-tenant data isolation.
- SLA policy engine with pause/resume, warnings, and breach events.
- Contracts (metadata + commercial terms), Invoices (status tracking only, no payment gateway).
- Centralized notifications: in-app + email + push (FCM); SMS/WhatsApp behind an interface only.
- File/attachment management with private storage, signed URLs, thumbnailing.
- Dashboards/reports for Belden, Property Manager, Service Provider, with CSV/Excel export.
- Full audit logging for the listed sensitive actions.
- Arabic/English i18n with full RTL support on web and mobile.
- Docker Compose for local dev; CI pipeline (lint, test, build); automated migrations/seeds.
- Automated tests for the 23 critical workflows listed in §22 of the brief.

## 3.2 Out of scope for MVP (explicitly, per brief and reasonable inference)

- Online payment gateway integration (§15 — architecture prepared, not implemented).
- Live SMS/WhatsApp sending (interfaces only, no contracted provider).
- Microservices, service mesh, event bus beyond in-process domain events (§3 — modular monolith
  only).
- Multi-currency, multi-VAT-rate support.
- Native technician mobile app (technicians use the responsive Provider Web Portal).
- Real-time (WebSocket) live-tracking of technician location/ETA.
- Third-party virus scanning engine (interface stub only).
- SSO/SAML/OAuth enterprise login, full MFA beyond OTP.
- Elasticsearch/OpenSearch, advanced full-text search, ML-based classification of requests.
- White-label/reseller multi-organization UI (schema supports it; UI does not expose org
  switching beyond Belden super-admin's "view multiple organizations" need).
- Automated production cloud provisioning (Terraform/K8s manifests) — Docker Compose covers
  dev; staging/prod infra-as-code is a Phase 8+ follow-on.
- In-app chat/messaging between residents and technicians (status + notes only).
