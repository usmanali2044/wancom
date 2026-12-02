import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import Stripe from 'stripe';
import { registerInitialInvoice } from '../../integrations/customer-service.client.js';
import { env } from '../../config/env.js';
import { prisma } from '../../db/prisma.js';
import { httpError } from '../../middleware/error-handler.js';
import { toPaisa } from '../../lib/money.js';
import { getInvoice } from '../invoices/invoice.engine.js';
import { settlePayment } from '../payments/payments.service.js';

const stripe = env.STRIPE_SECRET_KEY ? new Stripe(env.STRIPE_SECRET_KEY, { timeout: 5000, maxNetworkRetries: 1 }) : null;
export const stripeCheckoutEnabled = Boolean(stripe);

const checkoutInput = z.object({
  invoiceId: z.number().int().positive(),
  idempotencyKey: z.string().regex(/^[a-z0-9-]{12,60}$/i),
});

export async function createStripeCheckout(customerId, body) {
  if (!stripe) throw httpError(503, 'Online checkout is unavailable');
  const { invoiceId, idempotencyKey } = checkoutInput.parse(body);
  const invoice = await getInvoice(invoiceId);
  if (!invoice || invoice.customerId !== customerId) throw httpError(404, 'Invoice not found');
  if (!['issued', 'partial', 'overdue'].includes(invoice.status) || toPaisa(invoice.balanceDue) <= 0) {
    throw httpError(409, 'Invoice is no longer payable');
  }
  if (invoice.onboardingCustomerId) await registerInitialInvoice(customerId, invoiceId);
  const key = `stripe:${customerId}:${idempotencyKey}`;
  const payment = await prisma.payment.upsert({
    where: { idempotencyKey: key },
    create: {
      paymentNumber: `STR-${randomUUID()}`, customerId, invoiceId,
      amount: invoice.balanceDue, method: 'stripe', status: 'pending', idempotencyKey: key,
      radiusUsername: invoice.radiusUsername, dealerId: invoice.dealerId, branchId: invoice.branchId,
      city: invoice.city, createdByType: 'customer', createdById: String(customerId),
    },
    update: {},
  });
  if (payment.invoiceId !== invoiceId || payment.status !== 'pending' ||
      toPaisa(payment.amount) !== toPaisa(invoice.balanceDue)) {
    throw httpError(409, 'Checkout has changed. Start a new checkout.');
  }

  const returnUrl = new URL(env.STRIPE_CHECKOUT_RETURN_URL);
  returnUrl.searchParams.set('invoiceId', String(invoiceId));
  const successUrl = new URL(returnUrl);
  successUrl.searchParams.set('outcome', 'success');
  returnUrl.searchParams.set('outcome', 'cancelled');
  let session;
  try {
    session = payment.providerReference
      ? await stripe.checkout.sessions.retrieve(payment.providerReference)
      : await stripe.checkout.sessions.create({
          mode: 'payment',
          allowed_payment_method_types: ['card'],
          adaptive_pricing: { enabled: false },
          client_reference_id: String(payment.id),
          metadata: { wancomPaymentId: String(payment.id), wancomInvoiceId: String(invoiceId) },
          line_items: [{
            quantity: 1,
            price_data: {
              currency: 'pkr', unit_amount: toPaisa(payment.amount),
              product_data: { name: `WANCOM invoice ${invoice.invoiceNumber}` },
            },
          }],
          success_url: successUrl.href,
          cancel_url: returnUrl.href,
        }, { idempotencyKey: `wancom-test-checkout-${payment.paymentNumber}` });
  } catch (error) {
    // Stripe SDK errors can include request details. Only log the category and code.
    console.error('Stripe checkout request failed', { type: error.type, code: error.code });
    throw httpError(502, 'Stripe checkout could not be opened');
  }
  if (!session.url || session.status !== 'open' || session.livemode) {
    throw httpError(409, 'Checkout is closed. Start a new checkout.');
  }
  if (!payment.providerReference) {
    await prisma.payment.updateMany({
      where: { id: payment.id, status: 'pending', providerReference: null },
      data: { providerReference: session.id },
    });
  }
  return { paymentId: payment.id, url: session.url, mode: 'test' };
}

export function parseStripeEvent(rawBody, signature) {
  if (!stripe) throw httpError(404, 'Stripe checkout is disabled');
  try {
    return stripe.webhooks.constructEvent(rawBody, signature, env.STRIPE_WEBHOOK_SECRET);
  } catch {
    throw httpError(400, 'Invalid Stripe signature');
  }
}

export async function handleStripeEvent(event) {
  if (event.livemode || !['checkout.session.completed', 'checkout.session.expired', 'checkout.session.async_payment_succeeded', 'checkout.session.async_payment_failed'].includes(event.type)) return;
  const session = event.data?.object;
  const paymentId = Number(session?.metadata?.wancomPaymentId);
  const invoiceId = Number(session?.metadata?.wancomInvoiceId);
  if (session?.object !== 'checkout.session' || session.livemode !== false || session.mode !== 'payment' ||
      !/^cs_test_[A-Za-z0-9]+$/.test(session.id) || !Number.isSafeInteger(paymentId) || paymentId <= 0 ||
      !Number.isSafeInteger(invoiceId) || invoiceId <= 0 || session.client_reference_id !== String(paymentId)) return;

  const payment = await prisma.payment.findUnique({ where: { id: paymentId } });
  if (payment?.method !== 'stripe' || payment.invoiceId !== invoiceId) return;
  if (payment.providerReference === null) throw httpError(503, 'Checkout reference is not yet recorded');
  if (payment.providerReference !== session.id || session.currency !== 'pkr' ||
      session.amount_total !== toPaisa(payment.amount)) {
    throw httpError(400, 'Stripe checkout does not match the invoice');
  }

  if (session.payment_status === 'paid' &&
      ['checkout.session.completed', 'checkout.session.async_payment_succeeded'].includes(event.type)) {
    await settlePayment(payment, { id: event.id, type: event.type });
  } else if (['checkout.session.expired', 'checkout.session.async_payment_failed'].includes(event.type)) {
    const expired = event.type === 'checkout.session.expired';
    await prisma.payment.updateMany({
      where: { id: payment.id, status: 'pending' },
      data: { status: expired ? 'cancelled' : 'failed', failureReason: expired ? 'Stripe checkout expired' : 'Stripe payment failed' },
    });
  }
}
