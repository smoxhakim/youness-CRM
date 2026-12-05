import { beforeAll, describe, expect, it } from 'vitest';
import type { User } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { createSale } from '@/lib/saleEngine';
import { ApiError } from '@/lib/authz';
import { POST as postSale } from '@/app/api/sales/route';
import { signInAs } from './authState';
import { createCustomer, createProduct, createUser, currentStock, jsonRequest } from './db';

let admin: User;
let employee: User;
let customerId: string;

beforeAll(async () => {
  admin = await createUser('SUPER_ADMIN');
  employee = await createUser('EMPLOYEE');
  customerId = (await createCustomer()).id;
});

/** Runs createSale and returns the thrown error, or null if it succeeded. */
async function saleError(fn: () => Promise<unknown>): Promise<ApiError | null> {
  try {
    await fn();
    return null;
  } catch (err) {
    if (err instanceof ApiError) return err;
    throw err;
  }
}

async function counts() {
  const [sales, items, movements, invoices] = await Promise.all([
    prisma.sale.count(),
    prisma.saleItem.count(),
    prisma.stockMovement.count({ where: { type: 'SALE' } }),
    prisma.invoice.count()
  ]);
  return { sales, items, movements, invoices };
}

describe('sale engine: pricing and snapshots', () => {
  it('UNIT sale uses unitPrice', async () => {
    const { variant } = await createProduct({
      performedBy: admin.id, stock: 10, unitPrice: '30.00', wholesalePrice: '20.00'
    });
    const saleId = await createSale({
      saleType: 'UNIT', customerId, employeeId: employee.id,
      items: [{ variantId: variant.id, quantity: 3 }]
    });
    const sale = await prisma.sale.findUniqueOrThrow({ where: { id: saleId }, include: { items: true } });
    expect(sale.items[0].unitPriceApplied.toFixed(2)).toBe('30.00');
    expect(sale.total.toFixed(2)).toBe('90.00');
  });

  it('WHOLESALE sale uses wholesalePrice', async () => {
    const { variant } = await createProduct({
      performedBy: admin.id, stock: 10, unitPrice: '30.00', wholesalePrice: '20.00'
    });
    const saleId = await createSale({
      saleType: 'WHOLESALE', customerId, employeeId: employee.id,
      items: [{ variantId: variant.id, quantity: 4 }]
    });
    const sale = await prisma.sale.findUniqueOrThrow({ where: { id: saleId }, include: { items: true } });
    expect(sale.items[0].unitPriceApplied.toFixed(2)).toBe('20.00');
    expect(sale.total.toFixed(2)).toBe('80.00');
  });

  it('snapshots unitPriceApplied and unitCostApplied against later price changes', async () => {
    const { product, variant } = await createProduct({
      performedBy: admin.id, stock: 5, unitPrice: '30.00', costPrice: '12.50'
    });
    const saleId = await createSale({
      saleType: 'UNIT', customerId, employeeId: employee.id,
      items: [{ variantId: variant.id, quantity: 1 }]
    });
    await prisma.product.update({
      where: { id: product.id },
      data: { unitPrice: '99.00', costPrice: '55.00' }
    });
    const item = await prisma.saleItem.findFirstOrThrow({ where: { saleId } });
    expect(item.unitPriceApplied.toFixed(2)).toBe('30.00');
    expect(item.unitCostApplied?.toFixed(2)).toBe('12.50');
  });
});

describe('sale engine: stock, ledger and audit', () => {
  it('drops stock and writes a SALE StockMovement and a SALE_CREATED ActivityLog row', async () => {
    const { variant } = await createProduct({ performedBy: admin.id, stock: 10 });
    const saleId = await createSale({
      saleType: 'UNIT', customerId, employeeId: employee.id,
      items: [{ variantId: variant.id, quantity: 4 }]
    });

    expect(await currentStock(variant.id)).toBe(6);

    const movements = await prisma.stockMovement.findMany({
      where: { variantId: variant.id, type: 'SALE' }
    });
    expect(movements).toHaveLength(1);
    expect(movements[0]).toMatchObject({
      quantityChange: -4, referenceSaleId: saleId, performedByUserId: employee.id
    });

    const logs = await prisma.activityLog.findMany({ where: { objectId: saleId } });
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({ action: 'SALE_CREATED', userId: employee.id, objectType: 'Sale' });
  });

  it('allocates sequential, unique invoice numbers', async () => {
    const { variant } = await createProduct({ performedBy: admin.id, stock: 10 });
    const before = await prisma.businessSettings.findUniqueOrThrow({ where: { id: 1 } });

    const ids: string[] = [];
    for (let i = 0; i < 3; i++) {
      ids.push(await createSale({
        saleType: 'UNIT', customerId, employeeId: employee.id,
        items: [{ variantId: variant.id, quantity: 1 }]
      }));
    }
    const invoices = await prisma.invoice.findMany({ where: { saleId: { in: ids } } });
    const seqs = ids.map((id) => {
      const inv = invoices.find((x) => x.saleId === id)!;
      expect(inv.invoiceNumber).toMatch(/^INV-\d{4}-\d{4,}$/);
      return Number(inv.invoiceNumber.split('-')[2]);
    });
    const start = before.nextInvoiceSeq;
    expect(seqs).toEqual([start, start + 1, start + 2]);
  });
});

describe('sale engine: refusals', () => {
  it('not enough stock: 409 and nothing is written', async () => {
    const { variant } = await createProduct({ performedBy: admin.id, stock: 2 });
    const before = await counts();

    const err = await saleError(() => createSale({
      saleType: 'UNIT', customerId, employeeId: employee.id,
      items: [{ variantId: variant.id, quantity: 3 }]
    }));
    expect(err?.status).toBe(409);
    expect(await counts()).toEqual(before);
    expect(await currentStock(variant.id)).toBe(2);
  });

  it('a short line anywhere in the cart rolls back the whole sale', async () => {
    const a = await createProduct({ performedBy: admin.id, stock: 10 });
    const b = await createProduct({ performedBy: admin.id, stock: 1 });
    const before = await counts();

    const err = await saleError(() => createSale({
      saleType: 'UNIT', customerId, employeeId: employee.id,
      items: [{ variantId: a.variant.id, quantity: 2 }, { variantId: b.variant.id, quantity: 5 }]
    }));
    expect(err?.status).toBe(409);
    expect(await counts()).toEqual(before);
    expect(await currentStock(a.variant.id)).toBe(10);
  });

  it('an archived product cannot be sold', async () => {
    const { variant } = await createProduct({ performedBy: admin.id, stock: 10, status: 'ARCHIVED' });
    const before = await counts();
    const err = await saleError(() => createSale({
      saleType: 'UNIT', customerId, employeeId: employee.id,
      items: [{ variantId: variant.id, quantity: 1 }]
    }));
    expect(err?.status).toBe(409);
    expect(await counts()).toEqual(before);
    expect(await currentStock(variant.id)).toBe(10);
  });
});

describe('sale engine: concurrency', () => {
  it('two concurrent sales for the last unit: exactly one succeeds', async () => {
    const { variant } = await createProduct({ performedBy: admin.id, stock: 1 });
    const results = await Promise.allSettled([0, 1].map(() => createSale({
      saleType: 'UNIT', customerId, employeeId: employee.id,
      items: [{ variantId: variant.id, quantity: 1 }]
    })));

    const ok = results.filter((r) => r.status === 'fulfilled');
    const failed = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected');
    expect(ok).toHaveLength(1);
    expect(failed).toHaveLength(1);
    expect((failed[0].reason as ApiError).status).toBe(409);
    expect(await currentStock(variant.id)).toBe(0);
    expect(await prisma.saleItem.count({ where: { variantId: variant.id } })).toBe(1);
  });

  it('10 concurrent sales on one variant: stock never negative, invoice numbers unique', async () => {
    const { variant } = await createProduct({ performedBy: admin.id, stock: 7 });
    const results = await Promise.allSettled(Array.from({ length: 10 }, () => createSale({
      saleType: 'UNIT', customerId, employeeId: employee.id,
      items: [{ variantId: variant.id, quantity: 1 }]
    })));

    const saleIds = results
      .filter((r): r is PromiseFulfilledResult<string> => r.status === 'fulfilled')
      .map((r) => r.value);
    const rejected = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected');

    expect(saleIds).toHaveLength(7);
    for (const r of rejected) expect((r.reason as ApiError).status).toBe(409);
    expect(await currentStock(variant.id)).toBe(0);

    const invoices = await prisma.invoice.findMany({ where: { saleId: { in: saleIds } } });
    expect(invoices).toHaveLength(7);
    expect(new Set(invoices.map((i) => i.invoiceNumber)).size).toBe(7);

    const sold = await prisma.saleItem.aggregate({
      where: { variantId: variant.id }, _sum: { quantity: true }
    });
    expect(sold._sum.quantity).toBe(7);
  });
});

describe('POST /api/sales: client-supplied price and employeeId', () => {
  it('rejects a unitPriceApplied sent in a cart line', async () => {
    const { variant } = await createProduct({ performedBy: admin.id, stock: 5 });
    signInAs(employee);
    const res = await postSale(jsonRequest('/api/sales', 'POST', {
      saleType: 'UNIT', customerId,
      items: [{ variantId: variant.id, quantity: 1, unitPriceApplied: '1.00' }]
    }));
    expect(res.status).toBe(400);
    expect(await currentStock(variant.id)).toBe(5);
  });

  it('rejects an employeeId or total sent in the body', async () => {
    const other = await createUser('EMPLOYEE');
    const { variant } = await createProduct({ performedBy: admin.id, stock: 5 });
    signInAs(employee);
    for (const extra of [{ employeeId: other.id }, { total: '1.00' }]) {
      const res = await postSale(jsonRequest('/api/sales', 'POST', {
        saleType: 'UNIT', customerId,
        items: [{ variantId: variant.id, quantity: 1 }],
        ...extra
      }));
      expect(res.status).toBe(400);
    }
    expect(await currentStock(variant.id)).toBe(5);
  });

  it('a valid sale is priced by the server and owned by the session user', async () => {
    const { variant } = await createProduct({ performedBy: admin.id, stock: 5, unitPrice: '45.00' });
    signInAs(employee);
    const res = await postSale(jsonRequest('/api/sales', 'POST', {
      saleType: 'UNIT', customerId, items: [{ variantId: variant.id, quantity: 2 }]
    }));
    expect(res.status).toBe(201);
    const { sale } = await res.json();
    expect(sale.total).toBe('90.00');
    expect(sale.employee.id).toBe(employee.id);
  });
});
