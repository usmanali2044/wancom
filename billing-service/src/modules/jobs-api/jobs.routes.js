import { Router } from 'express';
import { asyncHandler } from '../../lib/async-handler.js';
import { httpError } from '../../middleware/error-handler.js';
import { runGenerateMonthlyInvoices } from '../../jobs/generate-monthly-invoices.js';
import { runMarkOverdue } from '../../jobs/mark-overdue.js';
import { runEnforceServiceStatus } from '../../jobs/enforce-service-status.js';
import { runSendPaymentReminders } from '../../jobs/send-payment-reminders.js';
import { retryPendingServiceActions } from '../notifications/service-actions.service.js';
import { syncAllProfiles, syncCustomerProfile } from '../billing-profiles/billing-profiles.service.js';
import { listBillingSettings, setBillingSetting } from './billing-settings.service.js';

export const jobsRouter = Router();

function requireJobRunner(req) {
  if (!['super_admin', 'service', 'system'].includes(req.actor?.actorRole) && req.actor?.actorRole !== 'admin') {
    // Super Admin preferred; Admin also allowed for FYP demo.
    if (!['super_admin', 'admin'].includes(req.actor?.actorRole)) {
      throw httpError(403, 'Only Super Admin or Admin can run billing jobs');
    }
  }
}

jobsRouter.get('/settings', asyncHandler(async (req, res) => { requireJobRunner(req); res.json(await listBillingSettings()); }));
jobsRouter.patch('/settings/:key', asyncHandler(async (req, res) => { requireJobRunner(req); res.json(await setBillingSetting(req.params.key, req.body?.value, req.actor?.actorId)); }));

jobsRouter.post('/sync-profiles', asyncHandler(async (req, res) => {
  requireJobRunner(req);
  const result = await syncAllProfiles({ cities: req.body?.cities });
  res.json(result);
}));

jobsRouter.post('/sync-profiles/:customerId', asyncHandler(async (req, res) => {
  requireJobRunner(req);
  const result = await syncCustomerProfile(Number(req.params.customerId));
  res.json(result);
}));

jobsRouter.post('/generate-monthly', asyncHandler(async (req, res) => {
  requireJobRunner(req);
  const result = await runGenerateMonthlyInvoices({
    cities: req.body?.cities,
    year: req.body?.year,
    month: req.body?.month,
  });
  res.json(result);
}));

jobsRouter.post('/mark-overdue', asyncHandler(async (req, res) => {
  requireJobRunner(req);
  res.json(await runMarkOverdue());
}));

jobsRouter.post('/enforce-status', asyncHandler(async (req, res) => {
  requireJobRunner(req);
  res.json(await runEnforceServiceStatus());
}));

jobsRouter.post('/reminders', asyncHandler(async (req, res) => {
  requireJobRunner(req);
  res.json(await runSendPaymentReminders());
}));

jobsRouter.post('/retry-service-actions', asyncHandler(async (req, res) => {
  requireJobRunner(req);
  res.json(await retryPendingServiceActions());
}));
