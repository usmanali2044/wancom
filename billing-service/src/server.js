import { app } from './app.js';
import { env } from './config/env.js';
import { prisma } from './db/prisma.js';
import { startBillingJobs } from './jobs/index.js';
import { startBillingEmailWorker } from './jobs/send-billing-emails.js';

let stopBillingEmailWorker;
const server = app.listen(env.PORT, process.env.LISTEN_HOST || '0.0.0.0', () => {
  console.log(`Billing service http://localhost:${env.PORT}`);
  stopBillingEmailWorker = startBillingEmailWorker();
  startBillingJobs(console);
});

async function shutdown() {
  server.close(async () => {
    await stopBillingEmailWorker?.();
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
