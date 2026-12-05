import { beforeAll, describe, expect, it } from 'vitest';
import type { User } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { createSale } from '@/lib/saleEngine';
import { POST as addStock } from '@/app/api/inventory/[variantId]/add-stock/route';
import { POST as adjustStock } from '@/app/api/inventory/[variantId]/adjust/route';
import { signInAs } from './authState';
import { createCustomer, createProduct, createUser, currentStock, jsonRequest, ledgerSum } from './db';

let admin: User;
let employee: User;
let customerId: string;

beforeAll(async () => {
  admin = await createUser('SUPER_ADMIN');
  employee = await createUser('EMPLOYEE');
  customerId = (await createCustomer()).id;
});

const add = (variantId: string, body: unknown) =>
  addStock(jsonRequest(`/api/inventory/${variantId}/add-stock`, 'POST', body), { params: { variantId } });
const adjust = (variantId: string, body: unknown) =>
  adjustStock(jsonRequest(`/api/inventory/${variantId}/adjust`, 'POST', body), { params: { variantId } });

describe('stock: add and adjust', () => {
  it('add stock raises stock and writes an ADD movement and STOCK_ADDED log', async () => {
    const { variant } = await createProduct({ performedBy: admin.id, stock: 0 });
    signInAs(admin);
    const res = await add(variant.id, { quantity: 12, reason: 'Shipment 7' });
    expect(res.status).toBe(200);
    expect(await currentStock(variant.id)).toBe(12);

    const movements = await prisma.stockMovement.findMany({ where: { variantId: variant.id } });
    expect(movements).toHaveLength(1);
    expect(movements[0]).toMatchObject({
      type: 'ADD', quantityChange: 12, reason: 'Shipment 7', performedByUserId: admin.id
    });
    expect(await prisma.activityLog.count({
      where: { objectId: variant.id, action: 'STOCK_ADDED' }
    })).toBe(1);
  });

  it('a negative adjustment writes an ADJUSTMENT movement with its reason', async () => {
    const { variant } = await createProduct({ performedBy: admin.id, stock: 10 });
    signInAs(admin);
    const res = await adjust(variant.id, { quantityChange: -3, reason: 'damaged' });
    expect(res.status).toBe(200);
    expect(await currentStock(variant.id)).toBe(7);
    const m = await prisma.stockMovement.findFirstOrThrow({
      where: { variantId: variant.id, type: 'ADJUSTMENT' }
    });
    expect(m).toMatchObject({ quantityChange: -3, reason: 'damaged', performedByUserId: admin.id });
    expect(await prisma.activityLog.count({
      where: { objectId: variant.id, action: 'STOCK_ADJUSTED' }
    })).toBe(1);
  });

  it('a positive adjustment writes a RETURN movement', async () => {
    const { variant } = await createProduct({ performedBy: admin.id, stock: 1 });
    signInAs(admin);
    const res = await adjust(variant.id, { quantityChange: 2, reason: 'customer return' });
    expect(res.status).toBe(200);
    expect(await currentStock(variant.id)).toBe(3);
    expect(await prisma.stockMovement.count({
      where: { variantId: variant.id, type: 'RETURN', quantityChange: 2 }
    })).toBe(1);
  });

  it('an adjustment cannot take stock below zero', async () => {
    const { variant } = await createProduct({ performedBy: admin.id, stock: 4 });
    signInAs(admin);
    const movementsBefore = await prisma.stockMovement.count({ where: { variantId: variant.id } });
    const res = await adjust(variant.id, { quantityChange: -5, reason: 'recount' });
    expect(res.status).toBe(409);
    expect(await currentStock(variant.id)).toBe(4);
    expect(await prisma.stockMovement.count({ where: { variantId: variant.id } })).toBe(movementsBefore);
  });

  it('an adjustment without a reason is rejected', async () => {
    const { variant } = await createProduct({ performedBy: admin.id, stock: 4 });
    signInAs(admin);
    const res = await adjust(variant.id, { quantityChange: -1, reason: '' });
    expect(res.status).toBe(400);
    expect(await currentStock(variant.id)).toBe(4);
  });
});

describe('stock: ledger reconciliation', () => {
  it('sum of StockMovement rows equals currentStock after mixed adds, sales and adjustments', async () => {
    const { variant } = await createProduct({ performedBy: admin.id, stock: 5 });
    const sell = (quantity: number) => createSale({
      saleType: 'UNIT', customerId, employeeId: employee.id,
      items: [{ variantId: variant.id, quantity }]
    });

    signInAs(admin);
    expect((await add(variant.id, { quantity: 20 })).status).toBe(200);
    await sell(3);
    expect((await adjust(variant.id, { quantityChange: -2, reason: 'damaged' })).status).toBe(200);
    await sell(10);
    expect((await adjust(variant.id, { quantityChange: 4, reason: 'customer return' })).status).toBe(200);
    expect((await add(variant.id, { quantity: 6 })).status).toBe(200);
    await sell(1);
    // Refused operations must leave no trace in the ledger.
    expect((await adjust(variant.id, { quantityChange: -100, reason: 'recount' })).status).toBe(409);
    await expect(sell(1000)).rejects.toMatchObject({ status: 409 });

    const expected = 5 + 20 - 3 - 2 - 10 + 4 + 6 - 1;
    expect(await currentStock(variant.id)).toBe(expected);
    expect(await ledgerSum(variant.id)).toBe(expected);
  });
});
