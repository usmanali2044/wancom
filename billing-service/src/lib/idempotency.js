import { prisma } from '../db/prisma.js';

export async function withIdempotency(key, scope, producer) {
  if (!key) return producer();
  const existing = await prisma.idempotencyRecord.findUnique({ where: { key: `${scope}:${key}` } });
  if (existing) return existing.responseJson;

  const result = await producer();
  try {
    await prisma.idempotencyRecord.create({
      data: {
        key: `${scope}:${key}`,
        scope,
        responseJson: result,
      },
    });
  } catch (error) {
    if (error?.code === 'P2002') {
      const raced = await prisma.idempotencyRecord.findUnique({ where: { key: `${scope}:${key}` } });
      if (raced) return raced.responseJson;
    }
    throw error;
  }
  return result;
}
