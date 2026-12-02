import { prisma } from '../db/prisma.js';
import { maskEmail } from '../lib/masking.js';

export function notifyCustomer({ customerId, invoiceId = null, template, email, message, reminderId }, db = prisma) {
  return db.notificationLog.create({
    data: {
      customerId,
      invoiceId,
      channel: 'email',
      template,
      destinationMasked: email ? maskEmail(email) : 'unavailable',
      status: email ? 'queued' : 'failed',
      safeError: email ? null : 'no_email_address',
      emailDelivery: email ? { create: { recipient: email, message, reminderId } } : undefined,
    },
  });
}
