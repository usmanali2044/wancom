import { Prisma } from '@prisma/client';

export const offeredPackage = { isActive: true, retiredAt: null } satisfies Prisma.PackageWhereInput;

// Assignment and retirement take the same row lock so a closed plan cannot gain a new subscriber.
export async function lockPackage(tx: Prisma.TransactionClient, id: number) {
  if (!Number.isSafeInteger(id) || id <= 0) return null;
  await tx.$queryRaw`SELECT id FROM packages WHERE id = ${id} FOR UPDATE`;
  return tx.package.findUnique({ where: { id } });
}
