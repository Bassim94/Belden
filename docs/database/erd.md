# Entity-Relationship Diagram

High-level ERD (key relationships only — full column definitions are in
[table-catalogue.md](./table-catalogue.md)). All tables additionally carry
`created_at`, `updated_at`, `deleted_at` (soft delete) unless noted.

```mermaid
erDiagram
    ORGANIZATION ||--o{ USER : "employs/relates"
    ORGANIZATION ||--o{ PROPERTY_MANAGER : owns
    ORGANIZATION ||--o{ SERVICE_PROVIDER : approves
    ORGANIZATION ||--o{ ROLE : defines

    ROLE ||--o{ ROLE_PERMISSION : grants
    PERMISSION ||--o{ ROLE_PERMISSION : "granted via"
    USER ||--o{ USER_ROLE : holds
    ROLE ||--o{ USER_ROLE : "assigned as"

    PROPERTY_MANAGER ||--o{ BUILDING : manages
    BUILDING ||--o{ FLOOR : contains
    FLOOR ||--o{ UNIT : contains
    UNIT ||--o{ OCCUPANCY : "occupied via"
    USER ||--o{ OCCUPANCY : "resident in"
    USER ||--o{ RESIDENT_PROFILE : "has"

    SERVICE_PROVIDER ||--o{ TECHNICIAN : employs
    SERVICE_PROVIDER ||--o{ PROVIDER_CATEGORY : "certified for"
    SERVICE_CATEGORY ||--o{ PROVIDER_CATEGORY : "supported by"
    SERVICE_CATEGORY ||--o{ SERVICE_CATEGORY : "parent/subcategory"

    UNIT ||--o{ MAINTENANCE_REQUEST : "raised for"
    USER ||--o{ MAINTENANCE_REQUEST : "submitted by"
    SERVICE_CATEGORY ||--o{ MAINTENANCE_REQUEST : classifies
    SLA_POLICY ||--o{ MAINTENANCE_REQUEST : governs
    MAINTENANCE_REQUEST ||--o{ REQUEST_STATUS_HISTORY : logs
    MAINTENANCE_REQUEST ||--o{ ATTACHMENT : has
    MAINTENANCE_REQUEST ||--o{ SLA_TIMER_EVENT : "timer events"
    MAINTENANCE_REQUEST ||--o{ ESCALATION : "may raise"
    MAINTENANCE_REQUEST ||--o{ COMPLAINT : "may raise"

    MAINTENANCE_REQUEST ||--o{ QUOTATION_REQUEST : "invites via"
    QUOTATION_REQUEST ||--o{ QUOTATION : "answered by"
    SERVICE_PROVIDER ||--o{ QUOTATION : submits
    QUOTATION ||--o{ QUOTATION_APPROVAL : "routed through"
    APPROVAL_POLICY ||--o{ QUOTATION_APPROVAL : configures

    QUOTATION ||--o{ APPOINTMENT : "proposes"
    APPOINTMENT ||--o{ APPOINTMENT_HISTORY : logs
    QUOTATION ||--|| WORK_ORDER : "generates (on approval)"
    SERVICE_PROVIDER ||--o{ WORK_ORDER : fulfills
    TECHNICIAN ||--o{ WORK_ORDER : "assigned to"
    WORK_ORDER ||--o{ WORK_ORDER_MATERIAL : uses
    WORK_ORDER ||--o{ ATTACHMENT : "before/after evidence"
    WORK_ORDER ||--o{ RATING : "rated via"

    CONTRACT ||--o{ SLA_POLICY : "may define"
    CONTRACT ||--o{ APPROVAL_POLICY : "may define"
    CONTRACT ||--o{ BUILDING : covers
    CONTRACT ||--o{ SERVICE_PROVIDER : "may bind"
    WORK_ORDER ||--o{ INVOICE : bills
    QUOTATION ||--o{ INVOICE : "priced by"
    INVOICE ||--o{ PAYMENT : "settled via"

    USER ||--o{ NOTIFICATION : receives
    NOTIFICATION_TEMPLATE ||--o{ NOTIFICATION : renders

    USER ||--o{ AUDIT_LOG : performs
    ORGANIZATION ||--o{ AUDIT_LOG : scopes
```
