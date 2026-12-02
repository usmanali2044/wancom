import cron from 'node-cron';
import { env } from '../config/env.js';
import { runGenerateMonthlyInvoices } from './generate-monthly-invoices.js';
import { runMarkOverdue } from './mark-overdue.js';
import { runEnforceServiceStatus } from './enforce-service-status.js';
import { runSendPaymentReminders } from './send-payment-reminders.js';
import { retryPendingServiceActions } from '../modules/notifications/service-actions.service.js';
import { monthlySummary } from '../modules/reports/reports.service.js';
import { getBillingNumber } from '../modules/jobs-api/billing-settings.service.js';
import { karachiParts } from '../lib/dates.js';

export function startBillingJobs(logger = console) {
  if (!env.ENABLE_BILLING_JOBS) {
    logger.info?.('Billing jobs disabled');
    return;
  }

  const tz = env.APP_TIMEZONE || 'Asia/Karachi';

  cron.schedule('10 0 * * *', async () => {
    try {
      const invoiceDay = await getBillingNumber('billing.invoice_day', 1);
      if (karachiParts().day !== invoiceDay) return;
      const result = await runGenerateMonthlyInvoices();
      logger.info?.({ result }, 'Monthly invoice generation completed');
    } catch (error) {
      logger.error?.(error, 'Monthly invoice generation failed');
    }
  }, { timezone: tz });

  cron.schedule('30 0 * * *', async () => {
    try {
      const result = await runMarkOverdue();
      logger.info?.({ result }, 'Overdue marking completed');
    } catch (error) {
      logger.error?.(error, 'Overdue marking failed');
    }
  }, { timezone: tz });

  cron.schedule('0 1 * * *', async () => {
    try {
      const result = await runEnforceServiceStatus();
      await monthlySummary();
      logger.info?.({ result }, 'Status enforcement completed');
    } catch (error) {
      logger.error?.(error, 'Status enforcement failed');
    }
  }, { timezone: tz });

  cron.schedule('0 9 * * *', async () => {
    try {
      const result = await runSendPaymentReminders();
      logger.info?.({ result }, 'Payment reminders completed');
    } catch (error) {
      logger.error?.(error, 'Payment reminders failed');
    }
  }, { timezone: tz });

  cron.schedule('*/5 * * * *', async () => {
    try {
      const result = await retryPendingServiceActions();
      if (result.processed) logger.info?.({ result }, 'Service action retry completed');
    } catch (error) {
      logger.error?.(error, 'Service action retry failed');
    }
  }, { timezone: tz });

  logger.info?.({ timezone: tz }, 'Billing jobs scheduled');
}
