import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../lib/async-handler.js';
import { audit } from '../../lib/audit.js';
import { prisma } from '../../lib/prisma.js';
import { requirePermission } from '../../middleware/auth.js';
import { billingHeaders, billingService } from '../../integrations/billing-service.client.js';

export const systemConfigRouter = Router();

systemConfigRouter.get('/', requirePermission('system_config', 'read'), asyncHandler(async (_req, res) => {
  const rows = await prisma.systemConfig.findMany({ orderBy: { key: 'asc' } });
  res.json(rows.map((row) => ({ ...row, category: row.key.split('.')[0], label: row.key.split('.').slice(1).join(' ').replaceAll('_', ' ') })));
}));

systemConfigRouter.patch('/:key', requirePermission('system_config', 'update'), asyncHandler(async (req, res) => {
  const body = z.object({ value: z.union([z.string(), z.number(), z.boolean()]) }).parse(req.body);
  const current = await prisma.systemConfig.findUnique({ where: { key: req.params.key } });
  if (!current) return res.status(404).json({ message: 'Unknown system configuration key' });
  const value = String(body.value);
  if (current.valueType === 'number' && !Number.isFinite(Number(value))) return res.status(400).json({ message: 'This setting requires a number' });
  if (current.valueType === 'boolean' && !['true', 'false'].includes(value)) return res.status(400).json({ message: 'This setting requires true or false' });
  const updated = await prisma.systemConfig.update({ where: { key: current.key }, data: { value, updatedBy: req.user.id } });
  let billingSynced = false;
  if (['billing', 'payments', 'notifications'].includes(current.key.split('.')[0])) {
    try {
      await billingService.patch(`/internal/jobs/settings/${current.key}`, { value: body.value }, { headers: billingHeaders(req.user, req.headers['x-request-id']) });
      billingSynced = true;
    } catch { billingSynced = false; }
  }
  await audit(req, 'system_config.updated', 'system_config', current.key, { value: current.isSensitive ? '***' : value });
  res.json({ ...updated, billingSynced });
}));
