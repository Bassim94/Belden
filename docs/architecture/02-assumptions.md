# 2. Assumptions

Where the brief is silent or ambiguous, the following assumptions are made so development can
proceed. Each is flagged with confidence and, where it materially affects architecture, is also
listed in [10-open-decisions.md](./10-open-decisions.md) for business confirmation.

1. **Tenancy model**: "Organization" is the top-level tenant. A Belden-operated single
   Organization owns all Property Managers, Buildings, Service Providers in the MVP (Belden is
   the platform operator, not a reseller of white-labeled instances). Multi-org support is
   built into the schema (org_id on every row) so a future white-label/reseller model is
   possible without a rewrite, but the MVP ships with one operating organization.
2. **Auth**: Resident mobile app supports mobile+OTP as the primary path and email/password as
   a secondary path. Web portals (Belden, Provider, PM) use email/password + optional OTP
   step-up for sensitive actions (e.g., approving a large quotation). Full MFA/SSO is
   out of scope for MVP.
3. **OTP delivery**: SMS/WhatsApp providers are not contracted yet, so OTP delivery is built
   behind a `NotificationChannel` interface with a console/log-based dev implementation and a
   stubbed SMS adapter, matching §16 ("prepared for later integration").
4. **Currency**: Single currency (SAR) for MVP; monetary fields are stored as integer minor
   units (halalas) to avoid float rounding errors. Multi-currency is out of scope.
5. **VAT**: Single VAT rate (15%, KSA standard) configurable at the system-configuration level,
   not hardcoded, since the brief lists VAT percentage per quotation/invoice line.
6. **Locale**: Arabic and English only; Arabic is RTL. No other locales in MVP.
7. **Payment gateway**: Explicitly out of scope per §15; invoices track payment status only,
   updated manually by Belden Finance users. The `Payment` entity is modeled now so a gateway
   can be plugged in later without schema changes.
8. **Geolocation / maps**: Not mentioned in the brief; assumed out of scope for MVP (no
   map-based technician tracking). Addresses are stored as structured fields, not geocoded.
9. **File virus scanning**: No AV engine is contracted. An `AttachmentScanStatus` field and a
   scan-adapter interface are built (§18 "virus-scanning integration interface"), defaulting to
   a pass-through no-op scanner in dev/staging.
10. **Technician mobile access**: The brief only requires a Flutter app for **residents**;
    technicians and service-provider coordinators use the Provider Web Portal (responsive) for
    MVP. A dedicated technician mobile app is a fast-follow, not MVP.
11. **Real-time updates**: Not explicitly required. MVP uses polling/refresh + push notifications
    (FCM) rather than WebSockets, to keep the modular monolith simple. Can add a realtime
    gateway later if needed.
12. **One resident, many units / one unit, many residents**: Modeled via an `Occupancy` join
    entity with a role (`PRIMARY`, `SECONDARY`) and validity window, not a direct FK, per §5.
13. **Approval thresholds**: Configurable per contract/organization via an `ApprovalPolicy`
    (amount bands → approver role), not hardcoded amounts, per §10.
14. **SLA pause reasons**: A fixed enum in MVP (Resident Info, Customer Approval, Building
    Access, Material Approval, External Authority Approval) as listed in §13, extensible later.
15. **"Provider Web Portal" and "Property Manager Web Portal"** are separate Next.js apps (own
    auth boundary, own deployment) rather than role-gated views inside the Belden admin app,
    because their user populations are external to Belden and must never share a codebase/DB
    session with internal tooling — this reduces IDOR/blast-radius risk (§19).
16. **Escalations** are modeled as a first-class entity linked 1:N to a request (a request can
    be escalated more than once), not just a status flag.
17. **Notification templates**: Stored in DB (not hardcoded strings) keyed by
    `(eventType, locale)` so Belden ops can edit copy without a deploy.
18. **Environment count**: dev, test (CI), staging, production, per §3 — infra scaffolding
    supports 4 environments via `.env.<env>` + Docker Compose profiles; actual staging/prod
    cloud provisioning (Terraform/K8s manifests) is out of scope for the MVP coding phase and
    is flagged as a Phase 8 activity.
19. **Search**: Standard PostgreSQL indexing/ILIKE for MVP; no Elasticsearch/OpenSearch cluster.
20. **File storage**: An S3-compatible target (MinIO locally, AWS S3/DO Spaces in cloud) behind
    a storage-adapter interface, so switching provider is a config change.

## Confidence key
High-confidence assumptions (1, 3, 6, 7, 8, 11, 19, 20) are safe defaults with low reversal
cost. Medium-confidence items (2, 4, 5, 10, 13, 15) affect UX/commercials and should be
confirmed with the business before pilot — see Open Decisions.
