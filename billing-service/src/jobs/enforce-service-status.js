import { enforceServiceStatus } from '../modules/notifications/service-actions.service.js';
import { getBillingBoolean } from '../modules/jobs-api/billing-settings.service.js';

export async function runEnforceServiceStatus() {
  if (!(await getBillingBoolean('billing.auto_suspend', true))) return { processed: 0, skipped: true, reason: 'Automatic suspension is disabled' };
  return enforceServiceStatus();
}
