# Customer Microservice (NestJS)

Backend for the WANCOM customer portal.

## Stack

- NestJS + TypeScript
- Prisma 6 + **MySQL 8** (`isp_customer`)
- SAS4 Admin/User APIs (AES `payload` + JWT)
- Nodemailer (Gmail App Password)
- JWT customer sessions

## Setup

```bash
cp .env.example .env
# Set DATABASE_URL, SAS4_*, MAIL_*, SYNC_SECRET

mysql -u root -p -e "CREATE DATABASE IF NOT EXISTS isp_customer CHARACTER SET utf8mb4;"

npm install
npx prisma db push
npm run start:dev
```

Service: `http://localhost:3000`

## Important env vars

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | MySQL connection (`@` in password → `%40`) |
| `SAS4_BASE_URL` | e.g. `http://103.11.2.66` |
| `SAS4_ADMIN_USER` / `SAS4_ADMIN_PASSWORD` | Manager API (upgrade, sync) |
| `SAS4_AES_KEY` | AES key for POST payloads |
| `JWT_SECRET` | App JWT signing |
| `MAIL_USER` / `MAIL_PASS` | Gmail + **App Password** |
| `SYNC_SECRET` | Header for `/sync/reconcile` |

## Modules

| Folder | Responsibility |
|---|---|
| `auth/` | Login, forgot password/username, reset password, JWT |
| `customers/` | Profile, packages, addons, complaints, speed, bill stub, devices, session |
| `sas4/` | HTTP client (encrypt, admin + user portal) |
| `sync/` | Pull SAS4 → MySQL, full reconcile |
| `webhooks/` | `POST /webhooks/sas4` |
| `mail/` | SMTP emails |
| `prisma/` | DB access |

## Catalog setup

Run `npm run prisma:seed` to add missing starter packages and add-ons. Existing catalog entries and subscribers are preserved.

## Schema

See `../../ISP-Customer-Microservice/customer.sql` and `prisma/schema.prisma`.
