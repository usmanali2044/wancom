# Admin Service DB — `isp_admin`

| Item | Value |
|------|--------|
| Service | `admin-service` (Express + Prisma) |
| Port | `3001` |
| Database | `isp_admin` (MySQL) |
| Schema | `admin-service/prisma/schema.prisma` |

Source of truth for **staff users, roles, dealers, branches, areas, dealer wallet/commission, OLT inventory, and technician jobs**. Customer rows live in `isp_customer`; invoices/payments live in `isp_billing`. Cross-DB links use integer IDs with **no foreign keys** across databases.

---

## How data flows

1. Admin portal talks only to admin-service.
2. Staff login uses `staff_users` + `refresh_tokens` + optional `staff_permissions` / `staff_locations`.
3. Org tree: `dealers` → `branches` → `areas`; staff can be scoped to a dealer and locations (cities).
4. Dealer money (ISP dues, commissions, wallet) stays here; end-customer billing stays in `isp_billing`.
5. Technician jobs reference `customer_id` from customer-service by ID only.

---

## Tables (17)

### Staff & auth

| Table | Purpose |
|-------|---------|
| `staff_users` | Portal users (super_admin, admin, manager, dealer roles, etc.) |
| `staff_permissions` | Per-resource grant/deny overrides |
| `locations` | City/location codes for manager scope |
| `staff_locations` | Many-to-many staff ↔ location |
| `refresh_tokens` | JWT refresh token hashes |
| `audit_logs` | Staff action audit trail |
| `system_configs` | Key/value system settings |

### Dealer org & money

| Table | Purpose |
|-------|---------|
| `dealers` | Dealer / sub-dealer business profiles + wallet |
| `branches` | Branches under a dealer |
| `areas` | Service areas under dealer/branch |
| `dealer_payment_policies` | Monthly due day, grace, auto-suspend rules |
| `dealer_isp_payments` | Dealer → ISP payment proofs / verification |
| `dealer_commissions` | Commission accruals (may ref customer/invoice/payment IDs) |
| `dealer_wallet_transactions` | Wallet ledger |

### Field ops

| Table | Purpose |
|-------|---------|
| `olt_devices` | OLT inventory (IP, ONU counts, city) |
| `technicians` | Staff extended as field tech |
| `technician_jobs` | Install / visit jobs tied to `customer_id` |

---

## Enums

| Enum | Values |
|------|--------|
| `StaffRole` | `super_admin`, `admin`, `manager`, `finance`, `noc`, `support`, `technician`, `dealer_owner`, `dealer_admin`, `billing_staff`, `support_staff`, `field_agent` |
| `StaffStatus` | `active`, `disabled` |

Other status fields (`dealers.status`, job status, verification status) are stored as strings.

---

## ER diagram

```mermaid
erDiagram
  dealers ||--o{ dealers : "parent_dealer_id"
  dealers ||--o{ staff_users : "dealer_id"
  dealers ||--o{ branches : "dealer_id"
  dealers ||--o{ areas : "dealer_id"
  dealers ||--o| dealer_payment_policies : "dealer_id"
  dealers ||--o{ dealer_isp_payments : "dealer_id"
  dealers ||--o{ dealer_commissions : "dealer_id"
  dealers ||--o{ dealer_wallet_transactions : "dealer_id"
  branches ||--o{ areas : "branch_id"
  staff_users ||--o{ staff_permissions : "staff_id"
  staff_users ||--o{ staff_locations : "staff_id"
  locations ||--o{ staff_locations : "location_id"
  staff_users ||--o{ refresh_tokens : "staff_id"
  staff_users ||--o{ audit_logs : "actor_id"
  staff_users ||--o| technicians : "staff_id"
  technicians ||--o{ technician_jobs : "technician_id"

  staff_users {
    int id PK
    string username UK
    string email UK
    string password_hash
    enum role
    enum status
    int dealer_id FK
    json allowed_dealer_ids
    json allowed_branch_ids
  }

  staff_permissions {
    int id PK
    int staff_id FK
    string resource
    string action
    bool is_granted
  }

  locations {
    int id PK
    string code UK
    string name UK
    string city
  }

  staff_locations {
    int staff_id PK_FK
    int location_id PK_FK
  }

  refresh_tokens {
    int id PK
    int staff_id FK
    string token_hash UK
    datetime expires_at
  }

  audit_logs {
    int id PK
    int actor_id FK
    string action
    string target_type
    string target_id
  }

  system_configs {
    string config_key PK
    string config_value
    bool is_sensitive
  }

  dealers {
    int id PK
    string dealer_code UK
    string business_name
    string city
    int parent_dealer_id FK
    decimal wallet_balance
    decimal outstanding_dues
    string status
  }

  branches {
    int id PK
    string branch_code UK
    string name
    int dealer_id FK
    string city
  }

  areas {
    int id PK
    string name
    string city
    int dealer_id FK
    int branch_id FK
  }

  dealer_payment_policies {
    int id PK
    int dealer_id UK_FK
    decimal monthly_due_amount
    int due_date_day
    int grace_days
  }

  dealer_isp_payments {
    int id PK
    string payment_ref UK
    int dealer_id FK
    decimal amount
    string verification_status
  }

  dealer_commissions {
    int id PK
    int dealer_id FK
    int customer_id "logical -> isp_customer"
    int invoice_id "logical -> isp_billing"
    int payment_id "logical -> isp_billing"
    decimal commission_amount
    string status
  }

  dealer_wallet_transactions {
    int id PK
    int dealer_id FK
    string txn_type
    decimal amount
    decimal balance_before
    decimal balance_after
  }

  olt_devices {
    int id PK
    string name
    string ip_address UK
    int branch_id "logical"
    string city
    string status
  }

  technicians {
    int id PK
    int staff_id UK_FK
    json skills
    json assigned_area_ids
    bool is_available
  }

  technician_jobs {
    int id PK
    string job_no UK
    int technician_id FK
    int customer_id "logical -> isp_customer"
    string job_type
    string status
  }
```

---

## Role → typical scope

| Role | Scope pattern |
|------|----------------|
| `super_admin` / `admin` | All cities / dealers |
| `manager` | Cities via `staff_locations` |
| `dealer_owner` / `dealer_admin` | Own `dealer_id` (+ allowed branches) |
| `technician` / `field_agent` | Jobs via `technicians` |

Seed convention locally: Karachi / Islamabad / Rawalpindi dealer & branch IDs often align as `1` / `2` / `3` with customer-service `dealer_id`.

---

## Cross-service links (no DB FK)

| Local field | Points to |
|-------------|-----------|
| `technician_jobs.customer_id` | `isp_customer.customers.id` |
| `dealer_commissions.customer_id` | `isp_customer.customers.id` |
| `dealer_commissions.invoice_id` | `isp_billing.invoices.id` |
| `dealer_commissions.payment_id` | `isp_billing.payments.id` |
| `dealers.id` / `branches.id` / `areas.id` | Referenced by `isp_customer.customers` and billing snapshots |
