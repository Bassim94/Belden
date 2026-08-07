# 7. System Architecture

## 7.1 System Context Diagram

```mermaid
C4Context
title Belden Platform — System Context

Person(resident, "Resident/Tenant", "Reports and tracks maintenance requests")
Person(beldenOps, "Belden Ops/Admin/Finance", "Triage, approve, monitor, configure")
Person(pmUser, "Property Manager / Owner", "Approves spend, monitors buildings")
Person(providerUser, "Service Provider / Technician", "Quotes and executes work")

System(belden, "Belden Platform", "Modular monolith: NestJS API + 4 client apps")

System_Ext(fcm, "Firebase Cloud Messaging", "Mobile push")
System_Ext(email, "Email Provider (SMTP/API)", "Transactional email")
System_Ext(sms, "SMS/WhatsApp Gateway (future)", "Stubbed interface only")
System_Ext(s3, "S3-compatible Object Storage", "Images, videos, docs")

Rel(resident, belden, "Uses", "Flutter app / HTTPS")
Rel(beldenOps, belden, "Uses", "Next.js admin-web / HTTPS")
Rel(pmUser, belden, "Uses", "Next.js property-manager-web / HTTPS")
Rel(providerUser, belden, "Uses", "Next.js provider-web / HTTPS")

Rel(belden, fcm, "Sends push notifications")
Rel(belden, email, "Sends emails")
Rel(belden, sms, "Reserved interface, no live calls in MVP")
Rel(belden, s3, "Stores/retrieves files via signed URLs")
```

## 7.2 High-Level Architecture

```mermaid
flowchart TB
    subgraph Clients
        MOB["Resident Mobile\n(Flutter)"]
        ADM["Belden Admin Web\n(Next.js)"]
        PRV["Provider Web Portal\n(Next.js)"]
        PMW["Property Manager Web\n(Next.js)"]
    end

    subgraph EdgeLayer["Edge"]
        LB["Reverse Proxy / LB\n(TLS termination, rate limiting)"]
    end

    subgraph API["NestJS API — Modular Monolith (apps/api)"]
        GW["REST Controllers\n/api/v1/*"]
        MW["Guards: Auth, RBAC, Tenant-Scope\nInterceptors: Logging, Audit"]
        MODULES["Domain Modules\n(Auth, Users, Requests, Quotations,\nWork Orders, SLA, Contracts,\nInvoices, Notifications, Reports, ...)"]
        EVT["In-process Domain Event Bus"]
    end

    subgraph Workers["Background Workers (BullMQ)"]
        NOTW["Notification Worker"]
        SLAW["SLA Timer / Escalation Worker"]
        RPTW["Report/Export Worker"]
    end

    subgraph Data["Data Layer"]
        PG[("PostgreSQL\n(Prisma)")]
        RD[("Redis\n(cache, queues, OTP)")]
        S3[("S3-compatible Storage\n(MinIO / AWS S3)")]
    end

    MOB --> LB
    ADM --> LB
    PRV --> LB
    PMW --> LB
    LB --> GW
    GW --> MW --> MODULES
    MODULES --> EVT
    EVT --> NOTW
    EVT --> SLAW
    MODULES <--> PG
    MODULES <--> RD
    MODULES <--> S3
    NOTW --> RD
    SLAW --> RD
    SLAW --> PG
    RPTW --> PG
    NOTW -.->|FCM/Email/SMS adapters| ExtSvc["External Notification Services"]
```

## 7.3 Component Diagram — API Module Boundaries

```mermaid
flowchart LR
    subgraph Core["Core/Platform"]
        Auth[Auth]
        Users[Users/Roles/Permissions]
        Orgs[Organizations]
        Audit[Audit Logs]
        Config[System Configuration]
        Files[Attachments/Storage]
        Notif[Notifications]
    end

    subgraph Directory["Directory"]
        PM[Property Managers]
        Bld[Buildings/Floors/Units]
        Res[Residents/Occupancies]
        Prov[Service Providers]
        Tech[Technicians]
        Cat[Service Categories]
    end

    subgraph Ops["Maintenance Operations"]
        Req[Maintenance Requests]
        Hist[Status History]
        QReq[Quotation Requests]
        Quo[Quotations]
        Appr[Quotation Approvals]
        Sched[Scheduling]
        WO[Work Orders]
        SLA[SLA Policies/Escalations]
        Comp[Complaints]
        Rate[Ratings]
    end

    subgraph Commercial["Commercial"]
        Ctr[Contracts]
        Inv[Invoices]
        Pay[Payments]
    end

    subgraph Insight["Insight"]
        Rpt[Reports/Dashboards]
    end

    Req --> Hist
    Req --> QReq --> Quo --> Appr
    Appr --> Sched --> WO
    Req --> SLA
    WO --> Inv --> Pay
    Ctr --> Appr
    Ctr --> SLA
    Req -.domain events.-> Notif
    Quo -.domain events.-> Notif
    WO -.domain events.-> Notif
    SLA -.domain events.-> Notif
    Req --> Audit
    Quo --> Audit
    WO --> Audit

    Core --- Directory
    Directory --- Ops
    Ops --- Commercial
    Ops --- Insight
```

## 7.4 Key architectural decisions

1. **Modular monolith, not microservices** (per brief). Each domain module lives under
   `apps/api/src/modules/<name>` with its own controllers/services/DTOs, and modules talk to
   each other through injected services or domain events — never by reaching into another
   module's Prisma models directly. This keeps a future service extraction mechanical.
2. **Prisma** is chosen over TypeORM for the MVP: stronger migration ergonomics, generated
   types feed directly into `packages/shared-types`, and the schema-first model matches the
   brief's emphasis on a clear table catalogue.
3. **Tenant isolation** is enforced with a request-scoped `TenantContext` (org id + accessible
   scope resolved from the authenticated user's memberships) injected into every repository
   call — controllers never accept a raw `organizationId` from the client for authorization
   decisions; if present in a DTO it is validated against the resolved context, not trusted.
4. **Domain events** are in-process (Node `EventEmitter2` via `@nestjs/event-emitter`), not a
   message broker, matching "do not over-engineer" guidance. BullMQ/Redis is used only for
   background jobs that must survive process restarts (notification delivery, SLA timer ticks,
   scheduled report generation) — not as a general event bus.
5. **Three separate Next.js apps** for admin/provider/property-manager, sharing
   `packages/ui-web` (components), `packages/api-client` (typed fetch client generated from
   OpenAPI), and `packages/localization` (i18n dictionaries) — separation limits blast radius
   if one external-facing portal is compromised.
6. **Flutter** resident app talks to the same REST API; no separate mobile-specific backend.
