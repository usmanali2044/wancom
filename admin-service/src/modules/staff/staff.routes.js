import { Router } from 'express';
import bcrypt from 'bcrypt';
import { z } from 'zod';
import { asyncHandler } from '../../lib/async-handler.js';
import { audit } from '../../lib/audit.js';
import { prisma } from '../../lib/prisma.js';
import { requirePermission } from '../../middleware/auth.js';

export const staffRouter = Router();
staffRouter.use(requirePermission('staff', 'read'));
const allRoles = ['super_admin', 'admin', 'manager', 'finance', 'noc', 'support', 'technician', 'dealer_owner', 'dealer_admin', 'billing_staff', 'support_staff', 'field_agent'];
const staffSelect = { id: true, username: true, name: true, email: true, phone: true, employeeCode: true, role: true, status: true, dealerId: true, dealer: { select: { id: true, code: true, businessName: true } }, allowedDealerIds: true, allowedBranchIds: true, createdAt: true, locations: { include: { location: true } }, permissions: true };
const schema = z.object({
  username: z.string().min(3).max(100).optional(), name: z.string().min(2), email: z.string().email(), phone: z.string().max(20).optional(), employeeCode: z.string().max(50).optional(), password: z.string().min(8).optional(),
  role: z.enum(allRoles), status: z.enum(['active', 'disabled']).optional(), dealerId: z.number().int().positive().nullable().optional(),
  allowedDealerIds: z.array(z.number().int().positive()).default([]), allowedBranchIds: z.array(z.number().int().positive()).default([]),
  locationIds: z.array(z.number().int().positive()).default([]),
});

function assertCanManage(actor, targetRole) {
  const adminRoles = ['manager', 'finance', 'noc', 'support', 'technician'];
  if (actor.role === 'admin' && !adminRoles.includes(targetRole)) { const error = new Error('Admins can manage manager, finance, NOC, support, and technician accounts only'); error.status = 403; throw error; }
}
function assertDealerAssignment(role, dealerId) {
  if (['dealer_owner', 'dealer_admin', 'billing_staff', 'support_staff', 'field_agent'].includes(role) && !dealerId) {
    const error = new Error('A dealer must be assigned to this role'); error.status = 400; throw error;
  }
}
async function assertManagerScope(role, dealerId, branchIds, locationIds) {
  if (role !== 'manager') return;
  if (branchIds?.length !== 1 || locationIds?.length !== 1) { const error = new Error('A manager must be assigned to exactly one branch and one location'); error.status = 400; throw error; }
  const branch = await prisma.branch.findUnique({ where: { id: Number(branchIds[0]) } });
  const location = await prisma.location.findUnique({ where: { id: Number(locationIds[0]) } });
  if (!branch?.isActive || !location?.isActive || location.city !== branch.city ||
      (dealerId ? branch.dealerId !== dealerId : branch.dealerId !== null || branch.locationId !== location.id)) {
    throw Object.assign(new Error('Select the active branch for this location'), { status: 400 });
  }
}

staffRouter.get('/', asyncHandler(async (req, res) => {
  const where = req.user.role === 'admin' ? { role: { in: ['manager', 'finance', 'noc', 'support', 'technician'] } } : {};
  res.json(await prisma.staffUser.findMany({ where, select: staffSelect, orderBy: { createdAt: 'desc' } }));
}));

staffRouter.post('/', requirePermission('staff', 'manage'), asyncHandler(async (req, res) => {
  const body = schema.extend({ password: z.string().min(8) }).parse(req.body); assertCanManage(req.user, body.role);
  if (body.role === 'manager' && body.dealerId) return res.status(400).json({ message: 'Assign new managers to a WANCOM location branch' });
  assertDealerAssignment(body.role, body.dealerId);
  await assertManagerScope(body.role, body.dealerId, body.allowedBranchIds, body.locationIds);
  const created = await prisma.staffUser.create({ data: {
    username: body.username?.trim().toLowerCase() || null, name: body.name, email: body.email.toLowerCase(), phone: body.phone || null, employeeCode: body.employeeCode || null, passwordHash: await bcrypt.hash(body.password, 10), role: body.role,
    dealerId: body.dealerId || null, allowedDealerIds: body.allowedDealerIds, allowedBranchIds: body.allowedBranchIds,
    status: body.status || 'active', createdBy: req.user.id,
    locations: { create: body.locationIds.map((locationId) => ({ locationId })) },
  }, select: staffSelect });
  if (created.role === 'technician') await prisma.technician.upsert({ where: { staffId: created.id }, create: { staffId: created.id }, update: {} });
  await audit(req, 'staff.created', 'staff', created.id, { role: created.role }); res.status(201).json(created);
}));

staffRouter.patch('/:id', requirePermission('staff', 'manage'), asyncHandler(async (req, res) => {
  const id = Number(req.params.id); const current = await prisma.staffUser.findUnique({ where: { id } });
  if (!current) return res.status(404).json({ message: 'Staff user not found' }); assertCanManage(req.user, current.role);
  const body = schema.partial().parse(req.body); if (body.role) assertCanManage(req.user, body.role);
  if ((body.role || current.role) === 'manager' && body.dealerId && (current.role !== 'manager' || body.dealerId !== current.dealerId)) {
    return res.status(400).json({ message: 'Assign managers to a WANCOM location branch' });
  }
  assertDealerAssignment(body.role || current.role, body.dealerId !== undefined ? body.dealerId : current.dealerId);
  await assertManagerScope(body.role || current.role, body.dealerId !== undefined ? body.dealerId : current.dealerId, body.allowedBranchIds ?? (Array.isArray(current.allowedBranchIds) ? current.allowedBranchIds : []), body.locationIds ?? (await prisma.staffLocation.findMany({ where: { staffId: id } })).map((row) => row.locationId));
  const data = { username: body.username?.trim().toLowerCase(), name: body.name, email: body.email?.toLowerCase(), phone: body.phone, employeeCode: body.employeeCode, role: body.role, status: body.status, dealerId: body.dealerId, allowedDealerIds: body.allowedDealerIds, allowedBranchIds: body.allowedBranchIds };
  if (body.password) data.passwordHash = await bcrypt.hash(body.password, 10);
  if (body.password || body.status === 'disabled' || (body.role && body.role !== current.role)) {
    data.refreshTokens = { updateMany: { where: { revokedAt: null }, data: { revokedAt: new Date() } } };
  }
  if (body.locationIds) { data.locations = { deleteMany: {}, create: body.locationIds.map((locationId) => ({ locationId })) }; }
  const updated = await prisma.staffUser.update({ where: { id }, data, select: staffSelect });
  if (updated.role === 'technician') await prisma.technician.upsert({ where: { staffId: updated.id }, create: { staffId: updated.id }, update: {} });
  await audit(req, 'staff.updated', 'staff', id, { role: updated.role, status: updated.status }); res.json(updated);
}));

staffRouter.delete('/:id', requirePermission('staff', 'delete'), asyncHandler(async (req, res) => {
  const id = Number(req.params.id); if (id === req.user.id) return res.status(400).json({ message: 'You cannot delete your own account' });
  const current = await prisma.staffUser.findUnique({ where: { id } }); if (!current) return res.status(404).json({ message: 'Staff user not found' });
  if (current.role === 'super_admin') return res.status(400).json({ message: 'Super Admin accounts cannot be deleted here' });
  const confirmation = z.object({ confirmationName: z.string() }).parse(req.body);
  if (confirmation.confirmationName.trim() !== current.name) return res.status(400).json({ message: 'Enter the exact staff name to confirm deletion' });
  await prisma.staffUser.delete({ where: { id } });
  await audit(req, 'staff.deleted', 'staff', id, { role: current.role, name: current.name });
  res.json({ ok: true });
}));

staffRouter.put('/:id/permissions', requirePermission('staff', 'manage'), asyncHandler(async (req, res) => {
  if (req.user.role !== 'super_admin') return res.status(403).json({ message: 'Only Super Admin can override permissions' });
  const id = Number(req.params.id);
  const body = z.object({ permissions: z.array(z.object({ resource: z.string().min(2).max(50), action: z.string().min(2).max(30), isGranted: z.boolean() })) }).parse(req.body);
  await prisma.$transaction(async (tx) => {
    await tx.staffPermission.deleteMany({ where: { staffId: id } });
    if (body.permissions.length) await tx.staffPermission.createMany({ data: body.permissions.map((item) => ({ staffId: id, ...item })) });
  });
  await audit(req, 'staff.permissions_updated', 'staff', id, { count: body.permissions.length });
  res.json(await prisma.staffUser.findUnique({ where: { id }, select: staffSelect }));
}));
