import { prisma } from '../db/prisma.js';

export async function writeAudit({
  actorType = 'system',
  actorId = null,
  actorRole = null,
  action,
  entityType,
  entityId = null,
  safeMetadataJson = null,
  ipAddress = null,
}, db = prisma) {
  return db.billingAuditLog.create({
    data: {
      actorType,
      actorId: actorId == null ? null : String(actorId),
      actorRole,
      action,
      entityType,
      entityId: entityId == null ? null : String(entityId),
      safeMetadataJson,
      ipAddress,
    },
  });
}
