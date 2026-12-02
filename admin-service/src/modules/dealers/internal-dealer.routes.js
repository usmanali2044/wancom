import { Router } from 'express';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { asyncHandler } from '../../lib/async-handler.js';
import { prisma } from '../../lib/prisma.js';

export const internalDealerRouter = Router();
internalDealerRouter.use((req, res, next) => req.headers['x-service-secret'] === env.INTERNAL_SERVICE_SECRET ? next() : res.status(401).json({ message: 'Invalid service credentials' }));

internalDealerRouter.post('/:id/commissions', asyncHandler(async (req, res) => {
  const dealerId = Number(req.params.id);
  const body = z.object({ paymentId: z.coerce.number().int().positive(), customerId: z.coerce.number().int().positive(), invoiceId: z.coerce.number().int().positive().optional().nullable(), collectedAmount: z.coerce.number().positive() }).parse(req.body);
  const existing = await prisma.dealerCommission.findFirst({ where: { dealerId, paymentId: body.paymentId } });
  if (existing) return res.json({ commission: existing, idempotent: true });
  const dealer = await prisma.dealer.findUnique({ where: { id: dealerId } });
  if (!dealer) return res.status(404).json({ message: 'Dealer not found' });
  const commissionAmount = dealer.commissionType === 'percentage'
    ? Number((body.collectedAmount * Number(dealer.commissionValue) / 100).toFixed(2))
    : Math.min(Number(dealer.commissionValue), body.collectedAmount);
  const result = await prisma.$transaction(async (tx) => {
    const before = Number(dealer.walletBalance);
    const after = Number((before + commissionAmount).toFixed(2));
    const commission = await tx.dealerCommission.create({ data: { dealerId, triggerType: 'customer_payment', customerId: body.customerId, invoiceId: body.invoiceId || null, paymentId: body.paymentId, commissionPct: dealer.commissionType === 'percentage' ? dealer.commissionValue : null, commissionAmount, status: 'earned' } });
    await tx.dealer.update({ where: { id: dealerId }, data: { walletBalance: after } });
    await tx.dealerWalletTransaction.create({ data: { dealerId, type: 'commission_credit', amount: commissionAmount, balanceBefore: before, balanceAfter: after, referenceType: 'billing_payment', referenceId: String(body.paymentId), description: `Commission earned on customer payment ${body.paymentId}` } });
    return commission;
  });
  res.status(201).json({ commission: result, idempotent: false });
}));
