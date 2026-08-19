import { PrismaClient, UserRole } from '@prisma/client';
import bcrypt from 'bcrypt';

const prisma = new PrismaClient();

const MIN_PASSWORD_LENGTH = 8;

async function main() {
  const email = (process.env.SEED_ADMIN_EMAIL ?? 'admin@example.com').trim().toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD ?? 'changeme123';

  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new Error(`SEED_ADMIN_PASSWORD must be at least ${MIN_PASSWORD_LENGTH} characters.`);
  }

  // Idempotency guard: the system bootstraps exactly one Super Admin. Re-running
  // the seed must never mint a second one or reset an existing admin's password
  // (further admins are a deliberate act, not a side effect of a deploy).
  const existingAdmin = await prisma.user.findFirst({
    where: { role: UserRole.SUPER_ADMIN },
    select: { id: true, email: true }
  });

  if (existingAdmin) {
    console.log(`Super Admin already exists (${existingAdmin.email}) — skipping user seed.`);
  } else {
    const passwordHash = await bcrypt.hash(password, 10);
    const admin = await prisma.user.create({
      data: {
        name: 'Super Admin',
        email,
        passwordHash,
        role: UserRole.SUPER_ADMIN
      }
    });
    console.log(`Seeded Super Admin: ${admin.email}`);
  }

  // Single-row settings table; leave any operator edits untouched on re-run.
  await prisma.businessSettings.upsert({
    where: { id: 1 },
    update: {},
    create: {
      id: 1,
      businessName: 'My Wholesale Business',
      invoiceNumberPrefix: 'INV',
      nextInvoiceSeq: 1
    }
  });
  console.log('Business settings ready.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
