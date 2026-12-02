import 'dotenv/config';
import bcrypt from 'bcrypt';
import { PrismaClient } from '@prisma/client';
import { z } from 'zod';

const prisma = new PrismaClient();

async function main() {
  if (await prisma.staffUser.count()) {
    console.log('Staff accounts already exist. Bootstrap skipped.');
    return;
  }

  const schema = z.object({
    SUPER_ADMIN_EMAIL: z.string().trim().toLowerCase().email().max(160),
    SUPER_ADMIN_PASSWORD: z.string().min(16).max(72).refine(
      (value) => Buffer.byteLength(value, 'utf8') <= 72 && value !== 'change-this-before-seeding',
    ),
  });
  const result = schema.safeParse(process.env);
  if (!result.success) {
    throw new Error('Set SUPER_ADMIN_EMAIL and a new SUPER_ADMIN_PASSWORD of at least 16 characters and at most 72 bytes.');
  }

  const passwordHash = await bcrypt.hash(result.data.SUPER_ADMIN_PASSWORD, 12);
  const created = await prisma.$transaction(async (tx) => {
    if (await tx.staffUser.count()) return false;
    await tx.staffUser.create({
      data: {
        name: 'WANCOM Super Admin',
        email: result.data.SUPER_ADMIN_EMAIL,
        passwordHash,
        role: 'super_admin',
      },
    });
    return true;
  }, { isolationLevel: 'Serializable' });

  console.log(created ? 'First super admin created.' : 'Staff accounts already exist. Bootstrap skipped.');
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
