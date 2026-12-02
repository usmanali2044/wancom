import { markOverdueInvoices } from '../modules/invoices/invoice.engine.js';

export async function runMarkOverdue() {
  return markOverdueInvoices();
}
