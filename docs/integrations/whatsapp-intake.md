# WhatsApp Intake

Residents can raise a maintenance ticket by sending a WhatsApp message to the Belden number,
in addition to the mobile app and admin-web. This document covers how the pipeline works today
and what's needed to connect it to a real Meta WhatsApp Business Cloud API account.

See also: [docs/diagrams/whatsapp-ticket-lifecycle](../diagrams/whatsapp-ticket-lifecycle/whatsapp-ticket-lifecycle.svg)
for an animated diagram of the whole flow, and
[apps/api/src/modules/whatsapp-intake](../../apps/api/src/modules/whatsapp-intake) for the code.

## How it works

1. **Webhook** (`GET/POST /integrations/whatsapp/webhook`, `whatsapp-intake.controller.ts`) —
   unauthenticated by design (Meta calls this, not a logged-in user).
   - `GET` handles Meta's verification handshake (`hub.mode`/`hub.verify_token`/`hub.challenge`).
   - `POST` receives message payloads, verified via the `X-Hub-Signature-256` HMAC header over
     the *raw* request body (`main.ts` enables Nest's `rawBody: true` for exactly this).
2. **Sender resolution** (`whatsapp-intake.service.ts`) — the inbound phone number is normalized
   (`@belden/validation`'s `normalizeSaudiMobile`) and matched against an existing `User.phone`
   **with an active `Occupancy`**. A message from any other number is safely ignored (logged via
   `AuditService` as `whatsapp.unrecognized_sender`, HTTP 201 returned regardless) — the pipeline
   never creates cross-tenant data from an unverified sender.
3. **Classification** (`classification-rules.ts`) — simple keyword matching, chosen over an
   LLM-based classifier per the product decision: deterministic, free, and every match is
   explainable (recorded in the ticket's `internalNotes`). Falls back to the `GENERAL` category
   when nothing matches. Priority defaults to `MEDIUM`, bumped to `HIGH`/`URGENT` on matching
   keywords (e.g. "no power", "urgent", "عاجل").
4. **Ticket creation** — routes into the same `RequestsService.createRequestRecord()` used by
   the authenticated HTTP path, so a WhatsApp-sourced ticket is indistinguishable from any other
   once created (same status engine, same visibility rules, same attachments endpoint).

## Going live with real Meta credentials

The pipeline is fully wired but runs in "dev mode" until real credentials are set:

- `WHATSAPP_VERIFY_TOKEN` — a string you choose; enter the same value in the Meta App Dashboard's
  webhook subscription. Unset: the `GET` handshake always fails (safe default — no demo token).
- `WHATSAPP_APP_SECRET` — the WhatsApp Business App's secret, used to verify the signature
  header. **Unset: signature verification is skipped with a logged warning rather than failing
  boot**, so the pipeline can be exercised locally without a real Meta app. Set it before
  exposing the webhook publicly.

Once both are set in the environment (see `apps/api/.env.example`), point Meta's webhook
subscription at `https://<your-api-host>/api/v1/integrations/whatsapp/webhook` and subscribe to
the `messages` field. No code changes needed.

## Limitations (by design, for this phase)

- Only inbound **text** messages are classified into tickets; media messages (a resident sending
  a photo via WhatsApp itself, rather than through the admin-web/API upload endpoint) are not
  yet parsed out as attachments.
- One ticket is created per inbound text message — there's no "continue this ticket" follow-up
  message handling yet (a second message creates a second ticket).
- Classification can misfire (e.g. a message with no matching keyword always falls back to
  `GENERAL`/`MEDIUM`); staff re-triage via `PATCH /requests/:id` or `/status` as normal.
