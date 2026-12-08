import { beforeAll, describe, expect, it } from 'vitest';
import type { User } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { SHOWCASE_PAGE_SIZE, parseShowcaseQuery } from '@/lib/showcase';
import * as showcaseRoute from '@/app/api/products/showcase/route';
import { signInAs } from './authState';
import { createProduct, createUser, jsonRequest } from './db';

type Row = { id: string; name: string; costPrice?: string | null; status: string };

let admin: User;
let employee: User;
let inStockId: string;
let outOfStockId: string;
let archivedId: string;
let shirtsId: string;

async function get(qs = '') {
  const res = await showcaseRoute.GET(jsonRequest(`/api/products/showcase${qs}`));
  return { status: res.status, body: await res.json() };
}

beforeAll(async () => {
  admin = await createUser('SUPER_ADMIN');
  employee = await createUser('EMPLOYEE');
  inStockId = (await createProduct({ performedBy: admin.id, stock: 5, barcode: 'SHOW-0001' })).product.id;
  outOfStockId = (await createProduct({ performedBy: admin.id, stock: 0 })).product.id;
  archivedId = (await createProduct({ performedBy: admin.id, stock: 9, status: 'ARCHIVED' })).product.id;
  shirtsId = (await createProduct({ performedBy: admin.id, stock: 3 })).product.id;
  await prisma.product.update({ where: { id: shirtsId }, data: { category: 'Shirts' } });
});

describe('GET /api/products/showcase', () => {
  it('refuses a signed-out caller', async () => {
    signInAs(null);
    expect((await get()).status).toBe(401);
  });

  it('never sends cost to an employee', async () => {
    signInAs(employee);
    const { status, body } = await get();
    expect(status).toBe(200);
    expect(body.products.length).toBeGreaterThan(0);
    for (const p of body.products) expect(Object.keys(p)).not.toContain('costPrice');
  });

  it('sends cost to an admin', async () => {
    signInAs(admin);
    const { body } = await get();
    for (const p of body.products) expect(p).toHaveProperty('costPrice', '12.50');
  });

  it('lists ACTIVE products only', async () => {
    signInAs(employee);
    const { body } = await get();
    const ids = body.products.map((p: Row) => p.id);
    expect(ids).not.toContain(archivedId);
    expect(body.products.every((p: Row) => p.status === 'ACTIVE')).toBe(true);
  });

  it('filters by stock, category and a barcode search', async () => {
    signInAs(employee);
    const inStock = (await get('?inStock=true')).body.products.map((p: Row) => p.id);
    expect(inStock).toContain(inStockId);
    expect(inStock).not.toContain(outOfStockId);

    const shirts = await get('?category=Shirts');
    expect(shirts.body.products.map((p: Row) => p.id)).toEqual([shirtsId]);
    expect(shirts.body.categories).toEqual(['Shirts', 'Tests']);

    const byBarcode = await get('?q=show-0001');
    expect(byBarcode.body.products.map((p: Row) => p.id)).toEqual([inStockId]);
  });

  it('pages in blocks of 24', async () => {
    signInAs(admin);
    // 3 active products exist; add enough for a second page.
    for (let i = 0; i < SHOWCASE_PAGE_SIZE; i++) await createProduct({ performedBy: admin.id, stock: 1 });

    const first = await get();
    expect(first.body.products).toHaveLength(SHOWCASE_PAGE_SIZE);
    expect(first.body.nextPage).toBe(1);

    const second = await get('?page=1');
    expect(second.body.products).toHaveLength(3);
    expect(second.body.nextPage).toBeNull();
    const firstIds = new Set(first.body.products.map((p: Row) => p.id));
    expect(second.body.products.some((p: Row) => firstIds.has(p.id))).toBe(false);
  });

  it('treats a malformed page as the first page', () => {
    expect(parseShowcaseQuery(new URLSearchParams('page=-3')).page).toBe(0);
    expect(parseShowcaseQuery(new URLSearchParams('page=abc')).page).toBe(0);
    expect(parseShowcaseQuery(new URLSearchParams('page=99999999')).page).toBe(10_000);
  });
});
