import { Router } from 'express';
import { asyncHandler } from '../../lib/async-handler.js';
import { prisma } from '../../lib/prisma.js';
import { requirePermission } from '../../middleware/auth.js';

export const auditRouter = Router();
auditRouter.get('/', requirePermission('audit', 'read'), asyncHandler(async (req, res) => {
  const page = Math.max(Number(req.query.page) || 1, 1); const pageSize = 50;
  const [items, total] = await Promise.all([
    prisma.auditLog.findMany({ include: { actor: { select: { id: true, name: true, email: true, role: true } } }, orderBy: { createdAt: 'desc' }, skip: (page - 1) * pageSize, take: pageSize }),
    prisma.auditLog.count(),
  ]);
  res.json({ items, total, page, pages: Math.ceil(total / pageSize) });
}));
