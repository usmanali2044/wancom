# Customer Service DB — `isp_customer`

| Item | Value |
|------|--------|
| Service | `customer-service` (NestJS + Prisma) |
| Port | `3000` |
| Database | `isp_customer` (MySQL) |
| Schema | `customer-service/prisma/schema.prisma` |

Source of truth for **customer profiles, packages, devices, usage, complaints, and service requests**. Invoice/payment money lives in `isp_billing`; dealer/staff org lives in `isp_admin`. Cross-DB links use integer IDs (`dealer_id`, `branch_id`, `area_id`) with **no foreign keys** across databases.

---

## How data flows

1. Customer app talks only to customer-service.
2. Packages / addons / discounts define what a customer can buy.
3. `customers` holds login, status (`active` / `suspended` / `expired`), package, and soft refs to dealer/branch/area.
4. Complaints get sentiment fields filled by `sentiment-service` (no DB of its own).
5. Billing syncs a snapshot of customer fields into `billing_profiles` via internal APIs.

---

## Tables (13)

| Table | Purpose |
|-------|---------|
| `packages` | Speed plans (Mbps via kbps), price PKR, installation fee, duration |
| `addon_types` | Catalog of addons (code PK) |
| `package_discounts` | Percentage / fixed discounts per package |
| `customers` | Subscriber account, auth hash, status, package, dealer/branch/area IDs |
| `customer_addons` | Active/pending addons for a customer |
| `customer_devices` | ONU / router devices (serial, MAC, status) |
| `service_requests` | Upgrade / downgrade / renewal / addon requests |
| `password_reset_tokens` | OTP-style reset codes |
| `speed_tests` | App-reported ping / download / upload |
| `complaints` | Feedback + sentiment analysis columns |
| `customer_history` | Audit trail of profile/package/status changes |
| `usage_daily` | Per-day download/upload MB |
| `customer_sync_events` | Inbound sync / webhook event log |

---

## Enums

| Enum | Values |
|------|--------|
| `CustomerStatus` | `active`, `suspended`, `expired` |
| `AddonStatus` | `pending`, `active`, `expired`, `cancelled` |
| `DeviceType` | `onu`, `router`, `other` |
| `DeviceStatus` | `online`, `offline`, `unknown` |
| `ComplaintStatus` | `open`, `in_progress`, `closed` |
| `HistoryAction` | `created`, `updated`, `status_changed`, `package_changed`, `addon_changed`, `service_requested`, `request_approved`, `request_rejected`, `discount_applied`, `synced_from_sas4` |
| `ServiceRequestType` | `upgrade`, `downgrade`, `renewal`, `addon` |
| `ServiceRequestStatus` | `pending`, `approved`, `rejected` |
| `DiscountType` | `percentage`, `fixed` |
| `SyncSource` | `webhook`, `poll`, `api`, `manual` |

---

## ER diagram

```mermaid
erDiagram
  packages ||--o{ customers : "package_id"
  packages ||--o{ package_discounts : "package_id"
  package_discounts ||--o{ customers : "active_discount_id"
  packages ||--o{ service_requests : "current_package_id"
  packages ||--o{ service_requests : "requested_package_id"
  package_discounts ||--o{ service_requests : "discount_id"
  addon_types ||--o{ customer_addons : "addon_code"
  addon_types ||--o{ service_requests : "addon_code"
  customers ||--o{ customer_addons : "customer_id"
  customers ||--o{ customer_devices : "customer_id"
  customers ||--o{ speed_tests : "customer_id"
  customers ||--o{ complaints : "customer_id"
  customers ||--o{ customer_history : "customer_id"
  customers ||--o{ usage_daily : "customer_id"
  customers ||--o{ customer_sync_events : "customer_id"
  customers ||--o{ password_reset_tokens : "customer_id"
  customers ||--o{ service_requests : "customer_id"

  packages {
    int id PK
    string name UK
    int download_kbps
    int upload_kbps
    decimal price_pkr
    decimal installation_fee_pkr
    int duration_months
    bool is_active
  }

  addon_types {
    string code PK
    string name
    decimal price_pkr
    bool is_active
  }

  package_discounts {
    int id PK
    int package_id FK
    string name
    enum type
    decimal value
    bool is_active
  }

  customers {
    int id PK
    string username UK
    string password_hash
    string full_name
    string city
    int dealer_id "logical -> isp_admin"
    int branch_id "logical -> isp_admin"
    int area_id "logical -> isp_admin"
    int package_id FK
    int active_discount_id FK
    enum status
    datetime expires_at
  }

  customer_addons {
    int id PK
    int customer_id FK
    string addon_code FK
    enum status
  }

  customer_devices {
    int id PK
    int customer_id FK
    enum device_type
    string serial
    string mac
    enum status
  }

  service_requests {
    int id PK
    int customer_id FK
    enum type
    enum status
    int current_package_id FK
    int requested_package_id FK
    string addon_code FK
  }

  password_reset_tokens {
    int id PK
    int customer_id FK
    string code
    datetime expires_at
    bool used
  }

  speed_tests {
    int id PK
    int customer_id FK
    decimal download_mbps
    decimal upload_mbps
    datetime tested_at
  }

  complaints {
    int id PK
    int customer_id FK
    string subject
    enum status
    string sentiment_label
    string sentiment_priority
  }

  customer_history {
    int id PK
    int customer_id FK
    enum action
    json detail
  }

  usage_daily {
    int id PK
    int customer_id FK
    date usage_date
    decimal download_mb
    decimal upload_mb
  }

  customer_sync_events {
    int id PK
    enum source
    int customer_id FK
    json payload
    bool processed
  }
```

---

## Important columns on `customers`

| Column | Role |
|--------|------|
| `username` / `password_hash` | App login |
| `status` | Service eligibility (`active` / `suspended` / `expired`) |
| `package_id` | Current plan |
| `dealer_id`, `branch_id`, `area_id` | Soft refs into `isp_admin` (same numeric IDs by seed convention) |
| `framed_ip`, `nas_ip`, `is_online` | Session / NAS snapshot fields |
| `expires_at` | Subscription end |

---

## Cross-service links (no DB FK)

| Local field | Points to |
|-------------|-----------|
| `customers.dealer_id` | `isp_admin.dealers.id` |
| `customers.branch_id` | `isp_admin.branches.id` |
| `customers.area_id` | `isp_admin.areas.id` |
| `customers.id` | `isp_billing.billing_profiles.customer_id`, invoices, payments |
