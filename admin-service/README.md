# WANCOM Admin Service

JavaScript + Express + Prisma backend for WANCOM staff, dealer administration, network operations and system configuration.

Implemented roles: `super_admin`, `admin`, `manager`, `finance`, `noc`, `support`, `technician`, `dealer_owner`, `dealer_admin`, `billing_staff`, `support_staff`, and `field_agent`.

Access is enforced in both the API and React router. Dealer roles see only their assigned dealer's customers, feedback and billing records; managers retain location-scoped access. Super Admin can apply per-user permission overrides.

Implemented modules include staff/permissions, dealers/branches/areas, dealer-to-ISP payment verification, customer operations, billing proxies, OLT inventory, technician jobs, audit logs, and system configuration. Package and add-on behavior remains owned by Customer Service.

## Setup

1. Create the `isp_admin` MySQL database.
2. Copy `.env.example` to `.env` and enter local secrets. URL-encode special password characters.
3. Use the same `INTERNAL_SERVICE_SECRET` in this service and `customer-service/.env`.
4. Run `npm install`, `npm run prisma:generate`, and `npm run prisma:push`. To bootstrap an empty staff database, set `SUPER_ADMIN_EMAIL` and `SUPER_ADMIN_PASSWORD` before running `npm run seed`.
5. Start Customer Service on port 3000 and Billing Service on port 3002, then run `npm run dev` here on port 3001.

Customer writes are performed through protected Customer Service HTTP endpoints and billing operations are proxied to Billing Service. No service writes directly into another service's database.

## Direct online connections

Create an active package, then open **Locations → Manage coverage** to add an area with a map pin and radius. Saving the first area creates the location’s WANCOM branch. Active locations with open coverage appear in public signup. Admins can review applications immediately. Assign a manager later in **Managers** to give them access to that branch’s queue.

For an existing database, apply `prisma/manual-migrations/direct_location_coverage.sql` to the Admin schema before starting the updated service. Deploy `20261203000000_direct_connection_requests` to the Customer schema. For a lab managed with `prisma db push`, apply that migration’s SQL to the Customer schema once.
