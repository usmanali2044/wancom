import { randomUUID } from 'node:crypto';
import { prisma } from '../../lib/prisma.js';

export const jobTypes = ['installation', 'maintenance', 'repair'];
export const jobNumber = () => 'JOB-' + randomUUID().slice(0, 18).toUpperCase();

export function dayInPakistan(now = new Date()) {
  const offset = 5 * 60 * 60 * 1000;
  const day = new Date(now.getTime() + offset).toISOString().slice(0, 10);
  const start = new Date(day + 'T00:00:00+05:00');
  return [start, new Date(start.getTime() + 86400000)];
}

export function rankTechnicians(profiles, areaId, skill, selectedId) {
  if (!areaId) return [];
  return profiles.filter((profile) => (!selectedId || profile.id === selectedId)
    && Array.isArray(profile.assignedAreaIds) && profile.assignedAreaIds.includes(areaId)
    && Array.isArray(profile.skills) && profile.skills.includes(skill)
    && profile._count.jobs < profile.maxJobsPerDay)
    .sort((a, b) => a._count.jobs - b._count.jobs || a.id - b.id);
}

export const linkedJob = { supportTicketId: true, jobNumber: true, status: true };

export async function serializable(work) {
  for (let attempt = 0; ; attempt++) {
    try { return await prisma.$transaction(work, { isolationLevel: 'Serializable' }); }
    catch (error) {
      if (attempt === 2 || !['P2034', 'P2002'].includes(error.code)) throw error;
    }
  }
}

export function availableProfiles(db, start, end) {
  return db.technician.findMany({
    where: { isAvailable: true, staff: { role: 'technician', status: 'active' } },
    include: { staff: { select: { name: true } }, _count: { select: { jobs: { where: { status: { not: 'cancelled' }, scheduledAt: { gte: start, lt: end } } } } } },
  });
}
export async function assignTicket(ticket, selectedId, actorId) {
  if (ticket.status !== 'visit_requested' || ticket.category !== 'network') {
    throw Object.assign(new Error('Only requested network visits can be assigned'), { status: 409 });
  }
  const areaId = ticket.customer.areaId;
  return serializable(async (tx) => {
    const existing = await tx.technicianJob.findUnique({ where: { supportTicketId: ticket.id } });
    if (existing && existing.status !== 'cancelled') return existing;
    const area = areaId ? await tx.area.findFirst({ where: { id: areaId, isActive: true, branch: { isActive: true } } }) : null;
    if (!area) return null;
    const [start, end] = dayInPakistan();
    const profiles = await availableProfiles(tx, start, end);
    const profile = rankTechnicians(profiles, areaId, 'repair', selectedId)[0];
    if (!profile) return null;
    const data = {
      technicianId: profile.id, customerId: ticket.customerId, supportTicketId: ticket.id,
      jobType: 'repair', description: ticket.number + ' · ' + ticket.subject,
      address: ticket.customer.address, city: ticket.customer.city,
      scheduledAt: new Date(), status: 'scheduled', createdBy: actorId,
    };
    if (existing) return tx.technicianJob.update({ where: { id: existing.id }, data: { ...data, startedAt: null, completedAt: null, completionNote: null } });
    return tx.technicianJob.create({ data: { ...data, jobNumber: jobNumber() } });
  });
}

export const publicJob = (job) => job ? { supportTicketId: job.supportTicketId, jobNumber: job.jobNumber, status: job.status } : null;
