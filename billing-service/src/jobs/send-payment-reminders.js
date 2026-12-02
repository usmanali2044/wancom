import { prisma } from '../db/prisma.js';
import { notifyCustomer } from '../integrations/notification.client.js';
import { addDays } from '../lib/dates.js';
import { getBillingNumber } from '../modules/jobs-api/billing-settings.service.js';

function startOfDay(date) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

export async function runSendPaymentReminders() {
  const now = new Date();
  const reminderDays = await getBillingNumber('billing.reminder_days_before', 3);
  const today = startOfDay(now);
  const reminderDate = addDays(today, reminderDays);
  const open = await prisma.invoice.findMany({
    where: {
      status: { in: ['issued', 'partial', 'overdue'] },
      balanceDue: { gt: 0 },
    },
  });

  let queued = 0;
  let failed = 0;
  for (const invoice of open) {
    const dueDay = startOfDay(invoice.dueAt);
    let template = null;
    if (dueDay.getTime() === today.getTime()) template = 'due_reminder';
    else if (dueDay.getTime() === reminderDate.getTime()) template = 'due_reminder';
    else if (invoice.status === 'overdue') template = 'overdue';
    if (!template) continue;

    const reminderType = invoice.status === 'overdue' ? 'overdue' : dueDay.getTime() === today.getTime() ? 'due_today' : `due_in_${reminderDays}_days`;
    const status = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM invoices WHERE id = ${invoice.id} FOR UPDATE`;
      const current = await tx.invoice.findUnique({ where: { id: invoice.id } });
      if (!current || ['paid', 'void'].includes(current.status)) return null;
      const existing = await tx.paymentReminder.findFirst({ where: { invoiceId: invoice.id, reminderType, scheduledFor: today } });
      if (existing && ['queued', 'sent', 'failed'].includes(existing.status)) return null;
      const profile = await tx.billingProfile.findUnique({ where: { customerId: invoice.customerId } });
      const message = template === 'overdue'
        ? `Invoice ${invoice.invoiceNumber} is overdue. Balance: Rs ${current.balanceDue}.`
        : `Reminder: invoice ${invoice.invoiceNumber} is due on ${invoice.dueAt.toISOString().slice(0, 10)}. Balance: Rs ${current.balanceDue}.`;
      const reminder = existing || await tx.paymentReminder.create({
        data: {
          invoiceId: invoice.id, customerId: invoice.customerId, dealerId: invoice.dealerId, reminderType,
          recipientType: 'customer', channel: 'email', scheduledFor: today, messageBody: message,
        },
      });
      const delivery = await notifyCustomer({
        customerId: invoice.customerId,
        invoiceId: invoice.id,
        template,
        email: profile?.email,
        message,
        reminderId: reminder.id,
      }, tx);
      await tx.paymentReminder.update({ where: { id: reminder.id }, data: { channel: 'email', status: delivery.status } });
      return delivery.status;
    });
    if (status === 'queued') queued += 1;
    if (status === 'failed') failed += 1;
  }
  return { queued, failed };
}
