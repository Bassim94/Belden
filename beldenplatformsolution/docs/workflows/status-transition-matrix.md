# Maintenance Request Status Transition Matrix

The backend is the sole enforcer of this matrix (`RequestStatusTransitionService`). Every
attempted transition not listed below is rejected with `409 Conflict` regardless of what the
frontend allows the user to click. Every transition — valid or attempted-invalid — writes to
`request_status_history`; invalid attempts are additionally captured in the audit log as
`request.transition_denied`.

## State diagram

```mermaid
stateDiagram-v2
    [*] --> Draft
    Draft --> Submitted
    Draft --> Cancelled
    Submitted --> UnderReview
    Submitted --> Cancelled
    UnderReview --> MoreInfoRequired
    UnderReview --> QuotationRequired
    UnderReview --> Rejected
    UnderReview --> Escalated
    MoreInfoRequired --> UnderReview
    MoreInfoRequired --> Cancelled
    QuotationRequired --> QuotationRequested
    QuotationRequested --> QuotationReceived
    QuotationRequested --> Escalated
    QuotationReceived --> AwaitingApproval
    QuotationReceived --> QuotationRequested
    AwaitingApproval --> Approved
    AwaitingApproval --> Rejected
    AwaitingApproval --> Escalated
    Approved --> ProviderAssigned
    ProviderAssigned --> VisitProposed
    ProviderAssigned --> Escalated
    VisitProposed --> VisitScheduled
    VisitProposed --> Escalated
    VisitScheduled --> TechnicianAssigned
    VisitScheduled --> Escalated
    TechnicianAssigned --> TechnicianDispatched
    TechnicianDispatched --> WorkInProgress
    TechnicianDispatched --> Escalated
    WorkInProgress --> PendingMaterial
    WorkInProgress --> PendingExternalApproval
    WorkInProgress --> Completed
    WorkInProgress --> Escalated
    PendingMaterial --> WorkInProgress
    PendingMaterial --> Escalated
    PendingExternalApproval --> WorkInProgress
    PendingExternalApproval --> Escalated
    Completed --> PendingCustomerConfirmation
    PendingCustomerConfirmation --> Closed
    PendingCustomerConfirmation --> ReworkRequired
    ReworkRequired --> TechnicianAssigned
    ReworkRequired --> Escalated
    Escalated --> UnderReview
    Escalated --> AwaitingApproval
    Escalated --> WorkInProgress
    Escalated --> Cancelled
    Closed --> [*]
    Cancelled --> [*]
    Rejected --> [*]
```

## Transition table

| From | Allowed To | Trigger / Actor | Notes |
|---|---|---|---|
| Draft | Submitted | Resident submits | Draft is client-side only until this point |
| Draft | Cancelled | Resident discards | |
| Submitted | Under Review | Ops opens for triage | Starts "time to initial review" SLA |
| Submitted | Cancelled | Resident/Ops | Before triage starts |
| Under Review | More Information Required | Ops | Pauses resolution SLA (reason=RESIDENT_INFO) |
| Under Review | Quotation Required | Ops classifies | Starts "time to request quotation" SLA |
| Under Review | Rejected | Ops (out of scope/duplicate) | Terminal, requires `rejection_reason` |
| Under Review | Escalated | Ops/Auto (SLA breach) | |
| More Information Required | Under Review | Resident supplies info | Resumes SLA |
| More Information Required | Cancelled | Resident/Ops (no response, timeout) | |
| Quotation Required | Quotation Requested | Ops sends invitations | `quotation.request` permission |
| Quotation Requested | Quotation Received | ≥1 provider submits | |
| Quotation Requested | Escalated | Auto (no responses before SLA) | |
| Quotation Received | Awaiting Approval | Ops/PM routes to approver | Per `ApprovalPolicy` |
| Quotation Received | Quotation Requested | Ops requests revision from more providers | |
| Awaiting Approval | Approved | Approver approves | Requires `quotation.approve` + within band |
| Awaiting Approval | Rejected | Approver rejects all quotations | Terminal, requires `rejection_reason` |
| Awaiting Approval | Escalated | Auto (approval SLA breach) | |
| Approved | Provider Assigned | System (auto on approval) | Work Order created here |
| Provider Assigned | Visit Proposed | Provider proposes slot | |
| Provider Assigned | Escalated | Auto (no proposal before SLA) | |
| Visit Proposed | Visit Scheduled | Resident (+PM if required) confirms | |
| Visit Proposed | Escalated | Auto (no confirmation before SLA) | |
| Visit Scheduled | Technician Assigned | Provider assigns technician | Conflict-checked |
| Visit Scheduled | Escalated | Auto (no assignment before visit date) | |
| Technician Assigned | Technician Dispatched | Provider/technician marks en route | |
| Technician Dispatched | Work In Progress | Technician checks in | Starts arrival→resolution measurement |
| Technician Dispatched | Escalated | Auto (missed appointment) | |
| Work In Progress | Pending Material | Technician | Pauses SLA (reason=MATERIAL_APPROVAL) |
| Work In Progress | Pending External Approval | Technician/Ops | Pauses SLA (reason=EXTERNAL_APPROVAL or BUILDING_ACCESS) |
| Work In Progress | Completed | Technician marks done | Requires diagnosis + ≥1 after-photo |
| Work In Progress | Escalated | Ops/Auto | |
| Pending Material | Work In Progress | Material arrives | Resumes SLA |
| Pending External Approval | Work In Progress | Approval obtained | Resumes SLA |
| Completed | Pending Customer Confirmation | System (auto) | Starts confirmation window |
| Pending Customer Confirmation | Closed | Resident confirms, or auto-timeout | |
| Pending Customer Confirmation | Rework Required | Resident rejects completion | Requires `rework_reason` |
| Rework Required | Technician Assigned | Provider re-dispatches | Loops back into execution |
| Rework Required | Escalated | Ops (repeated rework) | |
| Escalated | Under Review / Awaiting Approval / Work In Progress | Ops resolves escalation | Returns to the status it was escalated from |
| Escalated | Cancelled | Ops (unrecoverable) | |
| *(any non-terminal)* | Cancelled | Ops (with reason) | Belden-initiated cancellation is always allowed for exception handling, logged and audited |

**Terminal states**: `Closed`, `Cancelled`, `Rejected` — no outbound transitions.

## Implementation note
The matrix is defined once as a `Record<Status, Status[]>` in
`packages/shared-types/src/request-status.ts` and imported by both the NestJS validator
(`RequestStatusTransitionService.assertValid()`) and the web/mobile UIs (to grey out invalid
actions) — the backend re-validates unconditionally; the shared constant only avoids drift.
