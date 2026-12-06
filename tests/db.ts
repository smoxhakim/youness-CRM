import { Prisma, type ProductStatus, type UserRole, type UserStatus } from '@prisma/client';
import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { assertTestDatabaseUrl } from '../scripts/testDbUrl';

/** Empties every application table and re-seeds the settings row the sale engine needs. */
export async function resetDatabase(): Promise<void> {
  // Checked against the live connection, not just the env var.
  const [{ current_database }] = await prisma.$queryRaw<
    { current_database: string }[]
  >`SELECT current_database()`;
  assertTestDatabaseUrl(`postgresql://x/${current_database}`);

  const tables = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'
  `;
  if (tables.length > 0) {
    const list = tables.map((t) => `"public"."${t.tablename}"`).join(', ');
    await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${list} RESTART IDENTITY CASCADE`);
  }

  await prisma.businessSettings.create({
    data: { id: 1, businessName: 'Test Shop', invoiceNumberPrefix: 'INV', nextInvoiceSeq: 1 }
  });
}

let counter = 0;
const uniq = () => `${Date.now().toString(36)}${(counter++).toString(36)}`;

export async function createUser(
  role: UserRole = 'EMPLOYEE',
  status: UserStatus = 'ACTIVE'
) {
  const id = uniq();
  return prisma.user.create({
    data: {
      name: `${role === 'SUPER_ADMIN' ? 'Admin' : 'Employee'} ${id}`,
      email: `${id}@test.local`,
      passwordHash: 'not-a-real-hash',
      role,
      status
    }
  });
}

export async function createCustomer() {
  return prisma.customer.create({ data: { name: `Customer ${uniq()}`, phone: '0600000000' } });
}

/**
 * A product with one variant. Opening stock is recorded as an ADD movement, the
 * same way the app records it, so the ledger reconciles from the start.
 */
export async function createProduct(opts: {
  performedBy: string;
  stock?: number;
  unitPrice?: string;
  wholesalePrice?: string;
  costPrice?: string | null;
  barcode?: string | null;
  status?: ProductStatus;
}) {
  const id = uniq();
  const stock = opts.stock ?? 0;
  const product = await prisma.product.create({
    data: {
      name: `Product ${id}`,
      sku: `SKU-${id}`.toUpperCase(),
      category: 'Tests',
      unitPrice: new Prisma.Decimal(opts.unitPrice ?? '30.00'),
      wholesalePrice: new Prisma.Decimal(opts.wholesalePrice ?? '20.00'),
      costPrice:
        opts.costPrice === null ? null : new Prisma.Decimal(opts.costPrice ?? '12.50'),
      barcode: opts.barcode ?? null,
      status: opts.status ?? 'ACTIVE',
      variants: { create: { variantLabel: 'Black / XL', currentStock: stock } }
    },
    include: { variants: true }
  });
  const variant = product.variants[0];
  if (stock > 0) {
    await prisma.stockMovement.create({
      data: {
        variantId: variant.id,
        type: 'ADD',
        quantityChange: stock,
        reason: 'Opening stock',
        performedByUserId: opts.performedBy
      }
    });
  }
  return { product, variant };
}

export function jsonRequest(path: string, method = 'GET', body?: unknown): NextRequest {
  return new NextRequest(`http://localhost${path}`, {
    method,
    ...(body === undefined
      ? {}
      : { body: JSON.stringify(body), headers: { 'content-type': 'application/json' } })
  });
}

export async function currentStock(variantId: string): Promise<number> {
  const v = await prisma.productVariant.findUniqueOrThrow({ where: { id: variantId } });
  return v.currentStock;
}

export async function ledgerSum(variantId: string): Promise<number> {
  const agg = await prisma.stockMovement.aggregate({
    where: { variantId },
    _sum: { quantityChange: true }
  });
  return agg._sum.quantityChange ?? 0;
}
