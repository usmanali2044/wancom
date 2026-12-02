# Technician operations and customer support

## Start the services

Apply the additive migrations to the respective MySQL schemas before starting the updated services. On databases already tracked by Prisma Migrate, deploy the Customer Service migration using the existing migration runner. On a lab schema managed with `prisma db push`, apply its SQL file once. Apply the Admin Service SQL file once, since that service uses manual migrations for existing lab databases.

- Customer Service migration: `customer-service/prisma/migrations/20261202000000_support_tickets/migration.sql`
- Admin Service migration: `admin-service/prisma/manual-migrations/technician_support.sql`

Regenerate both Prisma clients after pulling this change.

```sh
npm --prefix customer-service run prisma:generate
npm --prefix admin-service run prisma:generate
```

Set `ADMIN_SERVICE_URL` in Customer Service to the internal Admin Service URL. Both services use the existing `INTERNAL_SERVICE_SECRET`. Configure the model on Customer Service only.

```dotenv
TRIAGE_ENDPOINT_URL=https://your-triage-endpoint.example/v1/chat/completions
TRIAGE_MODEL=askarikzm/university_llm-gguf
```

Set `TRIAGE_HF_TOKEN` on the server if the endpoint requires authorization. Tickets stay available with a basic intake reply during inference outages. WANCOM sends recent conversation text through the model adapter. It strips common phone, CNIC, email, URL and IPv4 patterns and sends no subscriber profile fields, installation address or credentials from the database.

## Manual acceptance

1. Sign in to the staff portal as an admin. Create a staff user with the **Technician** role. Open **Technician jobs → Technician profiles**. Select repair, installation or maintenance skills, choose existing service areas and save availability and the daily job limit.
2. Sign in to Android as a subscriber assigned to one of those areas. Open **Support → Start support chat**. Submit an English or Roman Urdu complaint. Check the ticket reference, category and reply. Leave the screen and reopen the ticket.
3. Try a broken fibre complaint and a billing complaint. A requested network visit appears in **Support tickets**. The system checks coverage, skill, availability and daily load. A billing ticket remains available for an agent reply. To exercise the waiting queue, mark all technicians who cover the test area unavailable, then request a visit.
4. Sign in with the Technician staff account. The portal opens **My field jobs**. Start the assigned job, then complete it with a note. Android shows the latest status when the ticket is open. Confirm resolution in the app and optionally leave a 1–5 rating.
5. In **Technician jobs → Assign a visit**, find a subscriber and assign an installation, maintenance or repair task. Check today's activity and completed work in the technician portal.
6. In the staff ticket queue, open a billing or general ticket, then send a reply. Confirm that the Android conversation labels it as a staff message.
