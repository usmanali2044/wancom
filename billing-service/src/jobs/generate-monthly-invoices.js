import { generateMonthlyInvoices } from '../modules/invoices/invoice.engine.js';
import { syncAllProfiles } from '../modules/billing-profiles/billing-profiles.service.js';
import { getBillingNumber } from '../modules/jobs-api/billing-settings.service.js';
import { currentBillingPeriod, periodForMonth } from '../lib/dates.js';

export async function runGenerateMonthlyInvoices(options = {}) {
  await syncAllProfiles({ cities: options.cities });
  const dueDateDay = await getBillingNumber('billing.due_date_day', 10);
  const period = options.year && options.month ? periodForMonth(options.year, options.month, dueDateDay) : currentBillingPeriod(new Date(), dueDateDay);
  return generateMonthlyInvoices({ ...options, period });
}
