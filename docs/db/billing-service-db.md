# Billing Service DB — `isp_billing`

| Item | Value |
|------|--------|
| Service | `billing-service` (Express + Prisma + cron) |
| Port | `3002` |
| Database | `isp_billing` (MySQL) |
| Schema | `billing-service/prisma/schema.prisma` |

Source of truth for **invoices, payments, credit, reminders, gateway events, and service activate/suspend actions**. Customer profile/package truth stays in `isp_customer`; dealer org stays in `isp_admin`. Almost every money row carries `customer_id` (and often `dealer_id` / `branch_id`) as **logical IDs** copied from snapshots — **no foreign keys** to the other databases.

---

## How data flows

1. Customer-service / admin-service call billing over HTTP with `x-service-secret`.
2. Seed / sync upserts `billing_profiles` from customer snapshots (username, city, dealer, package context).
3. Cron (or admin/customer actions) creates `invoices` + `invoice_items` for a billing period.
4. Pay Bill creates `payments` (+ `payment_transactions` for gateway events); success updates invoice balances and may write `credit_ledger` / `transactions`.
5. Overdue path: reminders → `service_actions` (suspend/activate) → customer-service applies status.
6. Demo gateway uses HMAC (`DEMO_GATEWAY_SECRET`); real JazzCash/Easypaisa can swap via `payment_gateway_configs`.

---

## Tables (17)

### Core billing

| Table | Purpose |
|-------|---------|
| `billing_profiles` | Per-customer billing mirror (1:1 with customer id) |
| `invoices` | Monthly / period invoices with totals and status |
| `invoice_items` | Line items (package, addon, discount, installation, tax, credit, …) |
| `payments` | Payment attempts / collections against an invoice |
| `payment_transactions` | Provider webhook / event log per payment |
| `transactions` | Payment-linked ledger rows (`BillingTransaction`) |
| `advance_payments` | Multi-month prepaid linked to one payment |
| `credit_ledger` | Customer credit balance movements |
| `payment_reminders` | Scheduled due/overdue reminders |
| `notification_logs` | Email/SMS/demo notification attempts |
| `service_actions` | Activate / suspend jobs for customer-service |
| `monthly_summaries` | Aggregated dealer/period KPIs |
| `payment_gateway_configs` | Gateway on/off + merchant settings |
| `billing_settings` | Key/value billing config |
| `billing_audit_logs` | Actor + entity audit trail |
| `idempotency_records` | Idempotent API response cache |

---

## Enums

| Enum | Values |
|------|--------|
| `BillingProfileStatus` | `active`, `disabled` |
| `InvoiceStatus` | `draft`, `issued`, `partial`, `paid`, `overdue`, `void` |
| `InvoiceItemType` | `package`, `addon`, `discount`, `installation`, `adjustment`, `tax`, `credit` |
| `PaymentMethod` | `demo_card`, `jazzcash`, `easypaisa`, `bank_transfer`, `cash`, `cheque`, `credit` |
| `PaymentStatus` | `initiated`, `pending`, `succeeded`, `failed`, `cancelled`, `refunded` |
| `ActorType` | `customer`, `staff`, `system`, `service` |
| `CreditLedgerType` | `advance_payment`, `credit_applied`, `refund`, `manual_adjustment` |
| `NotificationChannel` | `email`, `sms`, `demo` |
| `NotificationTemplate` | `invoice_issued`, `due_reminder`, `overdue`, `payment_success`, `payment_failed`, `service_suspended`, `service_activated` |
| `NotificationStatus` | `queued`, `sent`, `failed`, `demo_logged` |
| `ServiceActionType` | `activate`, `suspend` |
| `ServiceActionStatus` | `pending`, `succeeded`, `failed` |

---

## ER diagram

```mermaid
erDiagram
  invoices ||--o{ invoice_items : "invoice_id"
  invoices ||--o{ payments : "invoice_id"
  invoices ||--o{ payment_reminders : "invoice_id"
  payments ||--o{ payment_transactions : "payment_id"
  payments ||--o{ transactions : "payment_id"
  payments ||--o| advance_payments : "payment_id"

  billing_profiles {
    int id PK
    int customer_id UK "logical -> isp_customer"
    string customer_username
    string customer_name
    string city
    int dealer_id "logical -> isp_admin"
    int branch_id "logical -> isp_admin"
    decimal credit_balance
    enum status
  }

  invoices {
    int id PK
    string invoice_number UK
    int customer_id
    int dealer_id
    int branch_id
    date billing_period_start
    date billing_period_end
    datetime due_at
    decimal total
    decimal paid_amount
    decimal balance_due
    enum status
  }

  invoice_items {
    int id PK
    int invoice_id FK
    enum type
    string description
    decimal unit_amount
    decimal line_total
  }

  payments {
    int id PK
    string payment_number UK
    int customer_id
    int invoice_id FK
    decimal amount
    enum method
    enum status
    string idempotency_key UK
  }

  payment_transactions {
    int id PK
    int payment_id FK
    string event_type
    string provider
    bool signature_verified
  }

  transactions {
    int id PK
    int payment_id FK
    int customer_id
    string transaction_type
    decimal amount
  }

  advance_payments {
    int id PK
    int customer_id
    int payment_id UK_FK
    int months_paid
    int months_remaining
  }

  credit_ledger {
    int id PK
    int customer_id
    enum type
    decimal amount
    int payment_id
    int invoice_id
  }

  payment_reminders {
    int id PK
    int invoice_id FK
    int customer_id
    string reminder_type
    string status
    date scheduled_for
  }

  notification_logs {
    int id PK
    int customer_id
    int invoice_id
    enum channel
    enum template
    enum status
  }

  service_actions {
    int id PK
    int customer_id
    enum action
    int invoice_id
    enum status
  }

  monthly_summaries {
    int id PK
    string period
    int dealer_id
    decimal total_billed_pkr
    decimal total_collected_pkr
  }

  payment_gateway_configs {
    int id PK
    string gateway UK
    bool is_active
    bool is_test_mode
  }

  billing_settings {
    string setting_key PK
    string setting_value
  }

  billing_audit_logs {
    int id PK
    enum actor_type
    string action
    string entity_type
    string entity_id
  }

  idempotency_records {
    int id PK
    string key UK
    string scope
    json response_json
  }
```

---

## Invoice money fields (PKR decimals)

| Field | Meaning |
|-------|---------|
| `subtotal` | Sum of charge lines before credit |
| `discount_total` | Discounts |
| `installation_total` | One-time install |
| `tax_total` | Tax |
| `credit_applied` | Credit used on this invoice |
| `total` | Amount owed for the period |
| `paid_amount` | Collected so far |
| `balance_due` | Remaining (`0` when fully paid) |

Unique constraint: one invoice per `(customer_id, billing_period_start)`.

---

## Payment happy path (app)

1. Customer app → customer-service `GET /api/customer/me/bill` (proxied billing summary).
2. `POST` payment → billing creates `payments` (`initiated` / `pending`).
3. Demo gateway webhook → `payment_transactions` + status `succeeded`.
4. Invoice `paid_amount` / `balance_due` / `status` update; optional `service_actions.activate`.

---

## Cross-service links (no DB FK)

| Local field | Points to |
|-------------|-----------|
| `billing_profiles.customer_id` | `isp_customer.customers.id` (unique) |
| `*.customer_id` on invoices/payments/etc. | Same customer id |
| `*.dealer_id` / `*.branch_id` | `isp_admin.dealers.id` / `branches.id` |
| `service_actions.customer_id` | Customer-service applies activate/suspend |

Customer-service and admin-service **proxy** into billing; they do not write these tables directly.
