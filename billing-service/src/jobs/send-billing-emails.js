import { randomUUID } from 'node:crypto';
import nodemailer from 'nodemailer';
import { env } from '../config/env.js';
import { prisma } from '../db/prisma.js';

const minute = 60_000;
const maxAttempts = 8;
const subjects = {
  invoice_issued: 'WANCOM invoice issued',
  due_reminder: 'WANCOM payment reminder',
  overdue: 'WANCOM invoice overdue',
  payment_success: 'WANCOM payment received',
  payment_failed: 'WANCOM payment failed',
  service_suspended: 'WANCOM service suspended',
  service_activated: 'WANCOM service activated',
};

function emailFailure(error, attempts) {
  const responseCode = Number(error.responseCode);
  const providerLimited = /too many messages|rate limit|sending limit/i.test(error.response || error.message || '');
  const retryMinutes = providerLimited ? 65 : Math.min(5 * 2 ** (attempts - 1), 240);
  const retry = attempts < maxAttempts && (providerLimited || !responseCode || responseCode < 500);
  return {
    safeError: providerLimited ? 'smtp_sender_rate_limited' : responseCode ? `smtp_${responseCode}` : 'smtp_connection_failed',
    availableAt: retry ? new Date(Date.now() + retryMinutes * minute) : null,
  };
}

async function finishEmail(email, leaseToken, { status, availableAt = null, safeError = null, messageId = null }) {
  await prisma.$transaction(async (tx) => {
    const released = await tx.billingEmail.updateMany({
      where: { id: email.id, leaseToken },
      data: {
        availableAt,
        leaseToken: null,
        recipient: availableAt ? undefined : null,
        message: availableAt ? undefined : null,
      },
    });
    if (!released.count) return;
    await tx.notificationLog.update({
      where: { id: email.notificationId },
      data: { status, safeError, providerReference: messageId?.slice(0, 120) },
    });
    if (!email.reminder) return;
    await tx.paymentReminder.updateMany({
      where: { id: email.reminder.id },
      data: {
        status,
        sentAt: status === 'sent' ? new Date() : undefined,
        retryCount: safeError ? { increment: 1 } : undefined,
      },
    });
    if (status === 'sent') {
      await tx.invoice.updateMany({
        where: { id: email.reminder.invoiceId },
        data: email.reminder.reminderType.startsWith('due_in_') ? { reminderD1Sent: true } : { reminderD2Sent: true },
      });
    }
  });
}

export async function processBillingEmails(mailer, limit = 20, signal) {
  const now = new Date();
  const due = await prisma.billingEmail.findMany({
    where: { availableAt: { lte: now } },
    include: { notification: { select: { template: true } } },
    orderBy: { availableAt: 'asc' },
    take: limit,
  });

  for (const email of due) {
    if (signal?.aborted) break;
    const leaseToken = randomUUID();
    const claimed = await prisma.billingEmail.updateMany({
      where: { id: email.id, availableAt: email.availableAt, leaseToken: email.leaseToken },
      data: {
        availableAt: new Date(Date.now() + 5 * minute),
        leaseToken,
        attempts: email.attempts < maxAttempts ? { increment: 1 } : undefined,
      },
    });
    if (!claimed.count) continue;
    if (email.reminderId !== null) {
      email.reminder = await prisma.paymentReminder.findUnique({
        where: { id: email.reminderId }, include: { invoice: { select: { status: true } } },
      });
    }
    if (email.reminderId !== null && (!email.reminder || ['paid', 'void'].includes(email.reminder.invoice.status))) {
      await finishEmail(email, leaseToken, { status: 'failed', safeError: 'invoice_no_longer_payable' });
      continue;
    }
    if (email.attempts >= maxAttempts) {
      await finishEmail(email, leaseToken, { status: 'failed', safeError: 'smtp_retry_limit_reached' });
      continue;
    }

    const messageId = `<${email.id}@wancom-billing.local>`;
    try {
      await mailer.sendMail({
        from: env.MAIL_FROM,
        to: email.recipient,
        subject: subjects[email.notification.template],
        text: email.message,
        messageId,
      });
    } catch (error) {
      const failure = emailFailure(error, email.attempts + 1);
      await finishEmail(email, leaseToken, { ...failure, status: failure.availableAt ? 'queued' : 'failed' });
      if (failure.safeError === 'smtp_sender_rate_limited') {
        const resumeAt = new Date(Date.now() + 65 * minute);
        await prisma.billingEmail.updateMany({
          where: { leaseToken: null, availableAt: { lte: resumeAt } },
          data: { availableAt: resumeAt },
        });
        break;
      }
      continue;
    }
    await finishEmail(email, leaseToken, { status: 'sent', messageId });
  }
}

export function startBillingEmailWorker(logger = console) {
  if (!env.MAIL_USER || !env.MAIL_PASS) return async () => {};
  const mailer = nodemailer.createTransport({
    host: env.MAIL_HOST,
    port: env.MAIL_PORT,
    secure: env.MAIL_PORT === 465,
    requireTLS: env.MAIL_PORT !== 465,
    auth: { user: env.MAIL_USER, pass: env.MAIL_PASS },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 30_000,
  });
  const stop = new AbortController();
  let running;
  function tick() {
    running ??= processBillingEmails(mailer, 20, stop.signal).catch((error) => {
      logger.error('Billing email worker failed', { code: error.code || error.name });
    }).finally(() => { running = undefined; });
  }
  const timer = setInterval(tick, 15_000);
  timer.unref();
  tick();
  return async () => {
    clearInterval(timer);
    stop.abort();
    await running;
    mailer.close();
  };
}
