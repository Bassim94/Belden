# Role & Permission Matrix

Role codes: **SSA**=Belden Super Admin, **ADM**=Belden Administrator, **OPS**=Belden Ops Agent,
**FIN**=Belden Finance, **CTM**=Belden Contract Manager, **PMA**=Property Manager Admin,
**PMU**=Property Manager User, **BOW**=Building Owner, **PVA**=Provider Admin,
**PVC**=Provider Coordinator, **TEC**=Technician, **RES**=Resident, **AUD**=Auditor.

All grants are additionally scoped by tenant context (a PMA only ever sees their own PM's
buildings; a PVA/PVC/TEC only ever see their own provider's data; a RES only sees their own
occupancies/requests) — this matrix shows the **permission key**, not the row-level scope,
which is enforced separately by the `TenantContextGuard` (see security model).

| Permission | SSA | ADM | OPS | FIN | CTM | PMA | PMU | BOW | PVA | PVC | TEC | RES | AUD |
|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|
| request.create | ✅ | ✅ | ✅ | | | | | | | | | ✅ | |
| request.read | ✅ | ✅ | ✅ | | | ✅ | ✅ | ✅ | ✅ | ✅ | ✅¹ | ✅¹ | ✅ |
| request.update | ✅ | ✅ | ✅ | | | | | | | | | ✅¹ | |
| request.assign | ✅ | ✅ | ✅ | | | | | | | | | | |
| request.close | ✅ | ✅ | ✅ | | | | | | | | | | |
| request.cancel | ✅ | ✅ | ✅ | | | | | | | | | ✅¹ | |
| quotation.request | ✅ | ✅ | ✅ | | | | | | | | | | |
| quotation.submit | | | | | | | | | ✅ | ✅ | | | |
| quotation.review | ✅ | ✅ | ✅ | | | ✅ | ✅ | ✅ | | | | | |
| quotation.approve | ✅ | ✅ | ✅² | | | ✅² | ✅² | ✅² | | | | | |
| schedule.propose | ✅ | ✅ | ✅ | | | | | | ✅ | ✅ | | | |
| schedule.confirm | ✅ | ✅ | ✅ | | | ✅³ | ✅³ | | | | | ✅ | |
| workorder.assign | ✅ | ✅ | ✅ | | | | | | ✅ | ✅ | | | |
| workorder.update | | | | | | | | | ✅ | ✅ | ✅ | | |
| workorder.complete | | | | | | | | | ✅ | ✅ | ✅ | | |
| contract.manage | ✅ | ✅ | | | ✅ | | | | | | | | |
| contract.view | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | | | | ✅ |
| invoice.submit | | | | | | | | | ✅ | ✅ | | | |
| invoice.approve | ✅ | ✅ | | ✅ | | | | | | | | | |
| invoice.view | ✅ | ✅ | | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | | | | ✅ |
| user.manage | ✅ | ✅ | | | | ✅⁴ | | | ✅⁴ | | | | |
| role.manage | ✅ | ✅⁵ | | | | | | | | | | | |
| org.manage | ✅ | | | | | | | | | | | | |
| provider.manage | ✅ | ✅ | | | ✅ | | | | | | | | |
| technician.manage | ✅ | ✅⁶ | | | | | | | ✅ | | | | |
| building.manage | ✅ | ✅ | | | | ✅ | | | | | | | |
| unit.manage | ✅ | ✅ | | | | ✅ | | | | | | | |
| sla.manage | ✅ | ✅ | | | | | | | | | | | |
| config.manage | ✅ | ✅ | | | | | | | | | | | |
| report.view | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | | | ✅ |
| report.export | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | | | ✅ | | | | ✅ |
| audit.view | ✅ | ✅ | | | | | | | | | | | ✅ |
| complaint.manage | ✅ | ✅ | ✅ | | | ✅⁷ | | | | | | ✅⁸ | |
| rating.submit | | | | | | | | | | | | ✅ | |

Footnotes:
1. Scoped to the resident's own requests only.
2. Approval is additionally gated by `ApprovalPolicy` amount bands — holding the permission
   allows approving *within the caller's configured limit*; above it, the request routes to the
   next approver regardless of permission.
3. PM confirmation is only required when the governing contract/category flags it.
4. `user.manage` for PMA/PVA is scoped to creating/editing users within their own
   PM/provider organization, not Belden staff.
5. ADM can manage custom (non-system) roles only; system role templates are SSA-only.
6. ADM has view/suspend rights over technicians; day-to-day CRUD is PVA's.
7. PMA can manage complaints raised about their own buildings.
8. RES can raise (create) a complaint but not manage/resolve it.

## Permission key reference

Grouped list of all permission keys used above (matches `permission.key` seed data):
`request.create/read/update/assign/close/cancel`, `quotation.request/submit/review/approve`,
`schedule.propose/confirm`, `workorder.assign/update/complete`, `contract.manage/view`,
`invoice.submit/approve/view`, `user.manage`, `role.manage`, `org.manage`,
`provider.manage`, `technician.manage`, `building.manage`, `unit.manage`, `sla.manage`,
`config.manage`, `report.view`, `report.export`, `audit.view`, `complaint.manage`,
`rating.submit`.
