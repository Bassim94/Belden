# 1. Business Understanding

## What Belden is

Belden is a B2B2C property-maintenance orchestration platform. Belden itself does not perform
maintenance work — it sits between four counterparties and coordinates the maintenance lifecycle
end to end:

- **Residents/tenants** who report problems in their units.
- **Property managers / building owners** who are financially and operationally responsible for
  buildings and must approve spend above certain thresholds.
- **Belden operations staff** who triage, classify, route, and supervise every request, and who
  own SLA and quality outcomes.
- **Approved maintenance companies (service providers)** and their **technicians**, who quote,
  schedule, and execute the physical work.

## Why it exists (value proposition)

- **For residents**: a single, simple channel to report issues and track them to resolution,
  regardless of who ultimately fixes it.
- **For property managers/owners**: visibility and control over maintenance spend, SLA
  compliance, and provider quality across a portfolio of buildings, without operating a
  dispatch desk themselves.
- **For Belden**: a fee-generating intermediary role (commission, fixed fee, or transaction fee
  per contract) built on being the system of record for the entire maintenance value chain.
- **For service providers**: a demand channel (quotation invitations) with a standardized way to
  quote, get approved, get scheduled, and get paid.

## Core business process (as given)

Submit → Classify → Route to providers → Quote → Compare/Approve → Schedule → Assign
technician → Execute → Evidence → Resident confirms → Invoice/Payment → Rate → Belden monitors
SLA/cost/quality/provider performance.

This is fundamentally a **multi-party marketplace + workflow engine + SLA governance system**,
not a simple ticketing tool. The data model and permission model must reflect that every actor
sees a different, restricted slice of the same underlying request.

## Key business entities (conceptual, before DB normalization)

Organization (tenant) → Property Manager → Building → Floor → Unit → Resident/Occupancy;
Service Provider → Technician; Maintenance Request → Quotation(s) → Approval → Work Order →
Invoice; Contract (governs commercial terms between Belden/PM/Provider); SLA Policy (governs
timers per category/priority/contract).

## Revenue/commercial mechanics implied by the brief

Contracts carry **commission percentage**, **fixed monthly fee**, and **transaction fee** —
Belden's own monetization model is contract-driven, not hardcoded. This must be configurable
per contract, not global.
