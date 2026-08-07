# 10. Open Decisions Requiring Business Confirmation

These are proceeding under the stated assumption (see [02-assumptions.md](./02-assumptions.md))
so development is not blocked, but should be confirmed with the Belden business owner before
pilot launch:

1. **Approval thresholds** — actual SAR amount bands per approver role (ops vs PM vs owner) and
   whether they vary by contract. *Assumed*: fully configurable per contract via
   `ApprovalPolicy`, default band values are placeholders (10,000 / 50,000 SAR) in seed data.
2. **VAT rate and rounding rule** — confirm 15% is correct for all pilot buildings and how VAT
   rounds (per-line vs on subtotal). *Assumed*: 15%, rounded on subtotal, configurable.
3. **OTP delivery channel for MVP pilot** — is a real SMS provider being contracted before
   pilot, or is email-OTP acceptable for the pilot cohort? *Assumed*: email-OTP is sufficient
   for MVP pilot; SMS adapter is stubbed.
4. **Resident quotation visibility** — brief says residents view/approve quotations "when
   authorized" (§2A) — confirm which categories/contracts grant residents approval rights vs.
   view-only vs. no visibility. *Assumed*: a per-category/contract flag
   `residentApprovalRequired`, default false (Belden/PM approve; resident is informed only).
5. **Auto-confirmation timeout** — how many days after "Awaiting Customer Confirmation" before
   the system auto-confirms completion if the resident doesn't respond? *Assumed*: 5 calendar
   days, configurable.
6. **SLA warning threshold** — confirm the % of elapsed deadline that should trigger a warning.
   *Assumed*: 80%.
7. **Building Owner vs Property Manager permission overlap** — confirm whether Building Owner is
   strictly read-only or can also approve quotations. *Assumed*: read-only + can approve
   quotations above the PM's own approval ceiling (owner sits above PM in the approval chain).
8. **Data residency** — confirm target cloud region for Postgres/S3 (affects infra choice,
   not MVP code). *Assumed*: not addressed in MVP; environment-agnostic Docker Compose today.
9. **Multi-organization scope for Belden Super Admin** — confirm whether the pilot truly needs
   more than one operating Organization, or if "multiple organizations" in §5/§6 refers only to
   the many Property-Manager/Provider organizations already modeled (assumed the latter).
10. **Rating scale and visibility** — confirm 1-5 stars + free text is sufficient, and whether
    ratings are visible to the rated provider in raw form or only aggregated.
    *Assumed*: 1-5 stars + comment, provider sees aggregated score + their own raw ratings.
