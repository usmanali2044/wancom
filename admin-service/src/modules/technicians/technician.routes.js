import { timingSafeEqual } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { customerService } from '../../integrations/customer-service.client.js';
import { asyncHandler } from '../../lib/async-handler.js';
import { audit } from '../../lib/audit.js';
import { prisma } from '../../lib/prisma.js';
import { requirePermission } from '../../middleware/auth.js';
import { assignTicket, availableProfiles, dayInPakistan, jobNumber, jobTypes, linkedJob, publicJob, rankTechnicians, serializable } from './assignment.js';

const access = requirePermission('technician_jobs', 'read');
const manage = requirePermission('technician_jobs', 'manage');
const id = z.coerce.number().int().positive();
const staff = { select: { id: true, name: true, email: true } };
const profiles = { include: { staff } };
const wrap = asyncHandler;
const actorJobs = (req) => req.user.role === 'technician' ? { technician: { staffId: req.user.id } } : {};

export const internalDispatchRouter = Router();
internalDispatchRouter.use((req, res, next) => {
  const a = Buffer.from(req.get('x-service-secret') || '');
  const b = Buffer.from(env.INTERNAL_SERVICE_SECRET);
  return a.length === b.length && timingSafeEqual(a, b) ? next() : res.status(401).json({ message: 'Invalid service credentials' });
});
async function fieldTicket(ticketId) {
  return (await customerService.get('/support/' + ticketId)).data;
}
internalDispatchRouter.post('/assign', wrap(async (req, res) => {
  const { ticketId } = z.object({ ticketId: id }).parse(req.body);
  const job = await assignTicket(await fieldTicket(ticketId));
  res.json(job ? [publicJob(job)] : []);
}));
internalDispatchRouter.post('/status', wrap(async (req, res) => {
  const { ids } = z.object({ ids: z.array(id).max(100) }).parse(req.body);
  res.json(await prisma.technicianJob.findMany({ where: { supportTicketId: { in: ids } }, select: linkedJob }));
}));

export const technicianRouter = Router();
technicianRouter.get('/', access, wrap(async (req, res) => {
  res.json(await prisma.technicianJob.findMany({ where: actorJobs(req), include: { technician: profiles }, orderBy: [{ scheduledAt: 'desc' }, { id: 'desc' }], take: 100 }));
}));
technicianRouter.get('/profiles', manage, wrap(async (_req, res) => {
  const [start, end] = dayInPakistan();
  const [people, areas] = await Promise.all([
    prisma.technician.findMany({ where: { staff: { role: 'technician', status: 'active' } },
      include: { staff, _count: { select: { jobs: { where: { status: { not: 'cancelled' }, scheduledAt: { gte: start, lt: end } } } } } },
      orderBy: { staffId: 'asc' } }),
    prisma.area.findMany({ where: { isActive: true, branch: { isActive: true } },
      select: { id: true, name: true, city: true, branch: { select: { name: true } } }, orderBy: [{ city: 'asc' }, { name: 'asc' }] }),
  ]);
  res.json({ people, areas });
}));
technicianRouter.patch('/profiles/:id', manage, wrap(async (req, res) => {
  const technicianId = id.parse(req.params.id);
  const body = z.object({
    skills: z.array(z.enum(jobTypes)).max(3), assignedAreaIds: z.array(id).max(100),
    isAvailable: z.boolean(), maxJobsPerDay: z.number().int().min(1).max(30),
  }).parse(req.body);
  const areaIds = [...new Set(body.assignedAreaIds)];
  const count = await prisma.area.count({ where: { id: { in: areaIds }, isActive: true, branch: { isActive: true } } });
  if (count !== areaIds.length) return res.status(400).json({ message: 'Select only active service areas' });
  const updated = await prisma.technician.updateMany({
    where: { id: technicianId, staff: { role: 'technician', status: 'active' } },
    data: { ...body, skills: [...new Set(body.skills)], assignedAreaIds: areaIds },
  });
  if (!updated.count) return res.status(404).json({ message: 'Active technician not found' });
  await audit(req, 'technician.profile_updated', 'technician', technicianId, { ...body, assignedAreaIds: areaIds });
  res.json({ ok: true });
}));
technicianRouter.get('/tickets', manage, wrap(async (_req, res) => {
  const { data: tickets } = await customerService.get('/support');
  const jobs = await prisma.technicianJob.findMany({ where: { supportTicketId: { in: tickets.map((ticket) => ticket.id) } },
    select: { ...linkedJob, technician: { select: { staff: { select: { name: true } } } } } });
  res.json(tickets.map((ticket) => ({ ...ticket, job: jobs.find((job) => job.supportTicketId === ticket.id) || null })));
}));
technicianRouter.get('/tickets/:id', manage, wrap(async (req, res) => {
  const ticket = await fieldTicket(id.parse(req.params.id));
  const ranked = ticket.status === 'visit_requested' ? rankTechnicians(await availableProfiles(prisma, ...dayInPakistan()), ticket.customer.areaId, 'repair') : [];
  res.json({ ...ticket, suggestions: ranked.map((profile) => ({ id: profile.id, name: profile.staff.name, jobsToday: profile._count.jobs })) });
}));
technicianRouter.post('/tickets/:id/reply', manage, wrap(async (req, res) => {
  const ticketId = id.parse(req.params.id);
  const body = z.object({ text: z.string().trim().min(1).max(1500) }).parse(req.body);
  const { data } = await customerService.post('/support/' + ticketId + '/reply', body);
  await audit(req, 'support_ticket.replied', 'support_ticket', ticketId, {});
  res.json(data);
}));
technicianRouter.post('/tickets/:id/assign', manage, wrap(async (req, res) => {
  const input = z.object({ technicianId: id.optional() }).parse(req.body);
  const job = await assignTicket(await fieldTicket(id.parse(req.params.id)), input.technicianId, req.user.id);
  if (!job) return res.status(409).json({ message: 'No available repair technician covers this area' });
  await audit(req, 'technician_job.assigned', 'technician_job', job.id, { ticketId: job.supportTicketId, technicianId: job.technicianId });
  res.json(publicJob(job));
}));
technicianRouter.get('/customers', manage, wrap(async (req, res) => {
  const search = z.string().trim().max(80).parse(req.query.search || '');
  if (!search) return res.json([]);
  const { data } = await customerService.get('/customers', { params: { search, pageSize: 10 } });
  res.json(data.items.map(({ id, fullName, username, city, areaId }) => ({ id, fullName, username, city, areaId })));
}));
technicianRouter.post('/', manage, wrap(async (req, res) => {
  const body = z.object({ technicianId: id, customerId: id, feedbackId: id.optional(), jobType: z.enum(jobTypes),
    description: z.string().trim().max(1500).optional(), scheduledAt: z.iso.datetime({ offset: true }),
    address: z.string().optional(), city: z.string().optional() }).parse(req.body);
  const { data: customer } = await customerService.get('/customers/' + body.customerId);
  const scheduledAt = new Date(body.scheduledAt);
  const row = await serializable(async (tx) => {
    const area = customer.areaId ? await tx.area.findFirst({ where: { id: customer.areaId, isActive: true, branch: { isActive: true } } }) : null;
    if (!area) return null;
    const candidates = await availableProfiles(tx, ...dayInPakistan(scheduledAt));
    if (!rankTechnicians(candidates, area.id, body.jobType, body.technicianId).length) return null;
    return tx.technicianJob.create({ data: { ...body, jobNumber: jobNumber(), scheduledAt,
      address: customer.address, city: customer.city, createdBy: req.user.id } });
  });
  if (!row) return res.status(409).json({ message: 'Choose a technician with this skill, coverage and room on that day’s schedule' });
  await audit(req, 'technician_job.created', 'technician_job', row.id, { technicianId: row.technicianId, customerId: row.customerId });
  res.status(201).json(row);
}));
technicianRouter.patch('/:id', access, wrap(async (req, res) => {
  const jobId = id.parse(req.params.id);
  const current = await prisma.technicianJob.findFirst({ where: { id: jobId, ...actorJobs(req) } });
  if (!current) return res.status(404).json({ message: 'Technician job not found' });
  const body = z.object({ status: z.enum(['scheduled', 'in_progress', 'completed', 'cancelled']),
    completionNote: z.string().trim().max(1500).optional(), customerRating: z.number().int().min(1).max(5).optional() }).parse(req.body);
  if (body.status === current.status) return res.json(current);
  const next = { scheduled: ['in_progress', 'cancelled'], in_progress: ['completed', 'cancelled'] };
  if (!next[current.status]?.includes(body.status) || (req.user.role === 'technician' && body.status === 'cancelled')) {
    return res.status(409).json({ message: 'This status change is unavailable' });
  }
  const result = await prisma.technicianJob.updateMany({ where: { id: jobId, status: current.status, ...actorJobs(req) },
    data: { status: body.status, startedAt: body.status === 'in_progress' ? new Date() : undefined,
      completedAt: body.status === 'completed' ? new Date() : undefined, completionNote: body.status === 'completed' ? body.completionNote : undefined } });
  if (!result.count) return res.status(409).json({ message: 'Job changed. Refresh and try again' });
  await audit(req, 'technician_job.updated', 'technician_job', jobId, { status: body.status });
  res.json(await prisma.technicianJob.findUnique({ where: { id: jobId } }));
}));
