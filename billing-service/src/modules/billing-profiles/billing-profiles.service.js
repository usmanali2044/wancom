import { prisma } from '../../db/prisma.js';
import { fetchBillingSnapshot, listBillingCustomers } from '../../integrations/customer-service.client.js';
import { writeAudit } from '../../lib/audit.js';
import { money } from '../../lib/money.js';

export function mapSnapshotToProfile(snapshot) {
  return {
    customerId: snapshot.customerId,
    customerUsername: snapshot.username,
    customerName: snapshot.fullName,
    city: snapshot.city || null,
    email: snapshot.email || null,
    phone: snapshot.phone || null,
    whatsapp: snapshot.whatsapp || snapshot.phone || null,
    dealerId: snapshot.dealerId ? Number(snapshot.dealerId) : null,
    branchId: snapshot.branchId ? Number(snapshot.branchId) : null,
    dealerName: snapshot.dealerName || null,
    subscriptionId: snapshot.subscriptionId ? String(snapshot.subscriptionId) : null,
    lastCustomerSyncAt: new Date(),
    status: snapshot.isExistingSubscriber === false ? 'disabled' : 'active',
  };
}

export async function upsertProfileFromSnapshot(snapshot) {
  const data = mapSnapshotToProfile(snapshot);
  const where = { customerId: data.customerId };
  const { customerId, ...update } = data;
  try {
    return await prisma.billingProfile.upsert({ where, create: data, update });
  } catch (error) {
    if (error?.code !== 'P2002' || !(await prisma.billingProfile.findUnique({ where, select: { id: true } }))) throw error;
    return prisma.billingProfile.update({ where, data: update });
  }
}

export async function syncCustomerProfile(customerId) {
  const snapshot = await fetchBillingSnapshot(customerId);
  const profile = await upsertProfileFromSnapshot(snapshot);
  await writeAudit({
    actorType: 'service',
    action: 'billing_profile_synced',
    entityType: 'billing_profile',
    entityId: profile.id,
    safeMetadataJson: { customerId },
  });
  return { profile, snapshot };
}

export async function syncAllProfiles({ cities } = {}) {
  let page = 1;
  let synced = 0;
  while (true) {
    const batch = await listBillingCustomers({ page, pageSize: 100, cities });
    const items = batch.items || [];
    for (const item of items) {
      await upsertProfileFromSnapshot(item);
      synced += 1;
    }
    if (!items.length || page >= (batch.pages || 1)) break;
    page += 1;
  }
  return { synced };
}

export async function getProfile(customerId) {
  return prisma.billingProfile.findUnique({ where: { customerId: Number(customerId) } });
}

export async function getOrSyncProfile(customerId) {
  let profile = await getProfile(customerId);
  if (!profile) {
    const result = await syncCustomerProfile(customerId);
    profile = result.profile;
  }
  return profile;
}

export async function adjustCreditBalance(customerId, delta, tx = prisma) {
  const profile = await tx.billingProfile.findUnique({ where: { customerId: Number(customerId) } });
  if (!profile) throw Object.assign(new Error('Billing profile not found'), { status: 404 });
  const next = money(Number(profile.creditBalance) + Number(delta));
  if (next < 0) throw Object.assign(new Error('Insufficient credit balance'), { status: 400 });
  return tx.billingProfile.update({
    where: { customerId: Number(customerId) },
    data: { creditBalance: next.toFixed(2) },
  });
}
