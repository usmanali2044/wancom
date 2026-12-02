import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../lib/async-handler.js';
import { audit } from '../../lib/audit.js';
import { prisma } from '../../lib/prisma.js';
import { requirePermission } from '../../middleware/auth.js';

export const nocRouter = Router();
nocRouter.get('/olt-devices', requirePermission('noc', 'read'), asyncHandler(async (_req, res) => res.json(await prisma.oltDevice.findMany({ orderBy: { createdAt: 'desc' } }))));
nocRouter.post('/olt-devices', requirePermission('noc', 'manage'), asyncHandler(async (req, res) => {
  const body = z.object({ name: z.string().min(2), brand: z.string().min(2), model: z.string().optional(), serialNumber: z.string().optional(), ipAddress: z.string().min(7), branchId: z.number().int().positive().optional(), locationName: z.string().optional(), city: z.enum(['Islamabad', 'Karachi', 'Rawalpindi']).optional(), maxOnuCount: z.coerce.number().int().positive().default(64) }).parse(req.body);
  const row = await prisma.oltDevice.create({ data: body });
  await audit(req, 'olt.created', 'olt_device', row.id, { ipAddress: row.ipAddress });
  res.status(201).json(row);
}));
nocRouter.patch('/olt-devices/:id', requirePermission('noc', 'manage'), asyncHandler(async (req, res) => {
  const body = z.object({ name: z.string().min(2).optional(), status: z.enum(['online', 'offline', 'maintenance']).optional(), currentOnuCount: z.coerce.number().int().min(0).optional(), lastSeenAt: z.string().optional() }).parse(req.body);
  const row = await prisma.oltDevice.update({ where: { id: Number(req.params.id) }, data: { ...body, lastSeenAt: body.lastSeenAt ? new Date(body.lastSeenAt) : undefined } });
  await audit(req, 'olt.updated', 'olt_device', row.id, body);
  res.json(row);
}));
