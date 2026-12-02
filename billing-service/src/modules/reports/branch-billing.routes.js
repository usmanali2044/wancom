import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../db/prisma.js';
import { asyncHandler } from '../../lib/async-handler.js';
import { toPaisa } from '../../lib/money.js';
import { httpError } from '../../middleware/error-handler.js';
import { requireStaffActor } from '../../middleware/internal-auth.js';

export const branchBillingRouter = Router();

const reportInput = z.object({
  branchIds: z.array(z.number().int().positive()).nonempty(),
  asOf: z.iso.datetime(),
  page: z.number().int().min(1).max(1_000_000).optional(),
});

branchBillingRouter.post('/', requireStaffActor('super_admin', 'admin', 'manager'), asyncHandler(async (req, res) => {
  const input = reportInput.parse(req.body);
  const { actorRole, actorBranchIds, actorCities, actorDealerId } = req.actor;
  if (actorRole === 'manager' && (!actorCities?.length ||
      input.branchIds.some((id) => !actorBranchIds?.includes(id)))) {
    throw httpError(403, 'Branch outside assigned scope');
  }
  const where = {
    branchId: { in: input.branchIds },
    ...(actorRole === 'manager' ? { dealerId: actorDealerId ?? null, city: { in: actorCities } } : {}),
    status: { in: ['issued', 'partial', 'overdue'] },
    balanceDue: { gt: 0 },
    dueAt: { lt: new Date(input.asOf) },
  };
  if (input.page !== undefined) {
    const pageSize = 20;
    const [items, total] = await prisma.$transaction([
      prisma.invoice.findMany({
        where,
        select: { id: true, branchId: true, invoiceNumber: true, customerName: true, dueAt: true, balanceDue: true },
        orderBy: [{ dueAt: 'asc' }, { id: 'asc' }],
        skip: (input.page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.invoice.count({ where }),
    ], { isolationLevel: 'RepeatableRead' });
    return res.json({
      items: items.map(({ balanceDue, ...row }) => ({ ...row, overduePaisa: toPaisa(balanceDue) })),
      page: input.page, pageSize, total,
    });
  }
  const totals = await prisma.invoice.groupBy({
    by: ['branchId'], where, _count: { _all: true }, _sum: { balanceDue: true },
  });
  res.json(totals.map((row) => ({
    branchId: row.branchId, overdue: row._count._all, overduePaisa: toPaisa(row._sum.balanceDue),
  })));
}));
