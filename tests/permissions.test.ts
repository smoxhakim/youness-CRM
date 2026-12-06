import { beforeAll, describe, expect, it } from 'vitest';
import type { User } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { createSale } from '@/lib/saleEngine';
import { resolveEmployeeScope, scopeToOwner, AuthError } from '@/lib/authz';
import * as salesRoute from '@/app/api/sales/route';
import * as saleDetailRoute from '@/app/api/sales/[id]/route';
import * as productsRoute from '@/app/api/products/route';
import * as productRoute from '@/app/api/products/[id]/route';
import * as lookupRoute from '@/app/api/products/lookup/route';
import * as inventoryRoute from '@/app/api/inventory/route';
import * as addStockRoute from '@/app/api/inventory/[variantId]/add-stock/route';
import * as adjustRoute from '@/app/api/inventory/[variantId]/adjust/route';
import * as employeesRoute from '@/app/api/employees/route';
import * as deactivateRoute from '@/app/api/employees/[id]/deactivate/route';
import * as activityRoute from '@/app/api/activity-log/route';
import * as movementsRoute from '@/app/api/stock-movements/route';
import * as dashboardRoute from '@/app/api/dashboard/summary/route';
import { signInAs } from './authState';
import { createCustomer, createProduct, createUser, currentStock, jsonRequest } from './db';

let admin: User;
let alice: User;
let bob: User;
let customerId: string;
let productId: string;
let variantId: string;
const BARCODE = 'PERM-0001';
let aliceSaleId: string;
let bobSaleId: string;

beforeAll(async () => {
  admin = await createUser('SUPER_ADMIN');
  alice = await createUser('EMPLOYEE');
  bob = await createUser('EMPLOYEE');
  customerId = (await createCustomer()).id;
  const p = await createProduct({ performedBy: admin.id, stock: 50, costPrice: '12.50', barcode: BARCODE });
  productId = p.product.id;
  variantId = p.variant.id;
  const sell = (employeeId: string) => createSale({
    saleType: 'UNIT', customerId, employeeId, items: [{ variantId, quantity: 1 }]
  });
  aliceSaleId = await sell(alice.id);
  bobSaleId = await sell(bob.id);
});

describe('permissions: own sales only', () => {
  it('an employee listing sales sees only their own, even when asking for another employee', async () => {
    signInAs(alice);
    for (const qs of ['', `?employeeId=${bob.id}`]) {
      const res = await salesRoute.GET(jsonRequest(`/api/sales${qs}`));
      expect(res.status).toBe(200);
      const { sales } = await res.json();
      expect(sales.map((s: { id: string }) => s.id)).toEqual([aliceSaleId]);
    }
  });

  it('an employee cannot open another employee\'s sale', async () => {
    signInAs(alice);
    const res = await saleDetailRoute.GET(jsonRequest(`/api/sales/${bobSaleId}`), { params: { id: bobSaleId } });
    expect(res.status).toBe(403);
  });

  it('admin sees every employee\'s sales', async () => {
    signInAs(admin);
    const res = await salesRoute.GET(jsonRequest('/api/sales'));
    const { sales } = await res.json();
    expect(sales.map((s: { id: string }) => s.id).sort()).toEqual([aliceSaleId, bobSaleId].sort());
  });

  it('scope helpers pin employees to themselves', () => {
    const session = { userId: alice.id, role: 'EMPLOYEE' as const };
    expect(resolveEmployeeScope(session, bob.id)).toBe(alice.id);
    expect(() => scopeToOwner(session, bob.id)).toThrow(AuthError);
    expect(() => scopeToOwner(session, alice.id)).not.toThrow();
  });
});

describe('permissions: admin-only operations reject an employee', () => {
  const cases: Array<[string, () => Promise<Response>]> = [
    ['POST /api/products', () => productsRoute.POST(jsonRequest('/api/products', 'POST', {
      name: 'Sneaky', sku: 'SNEAKY-1', category: 'X', unitPrice: '1', wholesalePrice: '1', costPrice: '1'
    }))],
    ['PATCH /api/products/:id', () => productRoute.PATCH(
      jsonRequest(`/api/products/${productId}`, 'PATCH', { unitPrice: '1.00' }), { params: { id: productId } })],
    ['DELETE /api/products/:id', () => productRoute.DELETE(
      jsonRequest(`/api/products/${productId}`, 'DELETE'), { params: { id: productId } })],
    ['POST add-stock', () => addStockRoute.POST(
      jsonRequest(`/api/inventory/${variantId}/add-stock`, 'POST', { quantity: 5 }), { params: { variantId } })],
    ['POST adjust', () => adjustRoute.POST(
      jsonRequest(`/api/inventory/${variantId}/adjust`, 'POST', { quantityChange: -5, reason: 'oops' }), { params: { variantId } })],
    ['GET /api/employees', () => employeesRoute.GET()],
    ['POST deactivate employee', () => deactivateRoute.POST(
      jsonRequest(`/api/employees/${bob.id}/deactivate`, 'POST'), { params: { id: bob.id } })],
    ['GET /api/activity-log', () => activityRoute.GET(jsonRequest('/api/activity-log'))],
    ['GET /api/stock-movements', () => movementsRoute.GET(jsonRequest('/api/stock-movements'))],
    ['GET /api/dashboard/summary', () => dashboardRoute.GET()]
  ];

  for (const [name, call] of cases) {
    it(`${name} returns 403 for an employee`, async () => {
      signInAs(alice);
      const stockBefore = await currentStock(variantId);
      const res = await call();
      expect(res.status).toBe(403);
      expect(await currentStock(variantId)).toBe(stockBefore);
    });
  }

  it('nothing above changed the product or the employee', async () => {
    const p = await prisma.product.findUniqueOrThrow({ where: { id: productId } });
    expect(p.unitPrice.toFixed(2)).toBe('30.00');
    expect(p.status).toBe('ACTIVE');
    expect((await prisma.user.findUniqueOrThrow({ where: { id: bob.id } })).status).toBe('ACTIVE');
  });
});

describe('permissions: deactivated user', () => {
  it('is rejected with 401 even with a valid session token', async () => {
    const gone = await createUser('EMPLOYEE', 'INACTIVE');
    signInAs(gone);
    expect((await salesRoute.GET(jsonRequest('/api/sales'))).status).toBe(401);
    expect((await productsRoute.GET(jsonRequest('/api/products'))).status).toBe(401);
    const res = await salesRoute.POST(jsonRequest('/api/sales', 'POST', {
      saleType: 'UNIT', customerId, items: [{ variantId, quantity: 1 }]
    }));
    expect(res.status).toBe(401);
  });

  it('a deactivated admin loses admin access', async () => {
    const formerAdmin = await createUser('SUPER_ADMIN', 'INACTIVE');
    signInAs(formerAdmin);
    expect((await employeesRoute.GET()).status).toBe(401);
  });

  it('a token claiming SUPER_ADMIN for an employee is not trusted', async () => {
    signInAs({ id: alice.id, role: 'SUPER_ADMIN' });
    expect((await employeesRoute.GET()).status).toBe(403);
  });

  it('no session at all is rejected', async () => {
    signInAs(null);
    expect((await salesRoute.GET(jsonRequest('/api/sales'))).status).toBe(401);
  });
});

describe('permissions: no cost fields in employee-facing output', () => {
  const COST = /costPrice|unitCostApplied/;

  const endpoints: Array<[string, () => Promise<Response>]> = [
    ['GET /api/products', () => productsRoute.GET(jsonRequest('/api/products'))],
    ['GET /api/products/:id', () => productRoute.GET(jsonRequest(`/api/products/${productId}`), { params: { id: productId } })],
    ['GET /api/inventory', () => inventoryRoute.GET(jsonRequest('/api/inventory'))],
    ['GET /api/sales', () => salesRoute.GET(jsonRequest('/api/sales'))],
    ['GET /api/sales/:id', () => saleDetailRoute.GET(jsonRequest(`/api/sales/${aliceSaleId}`), { params: { id: aliceSaleId } })],
    ['GET /api/products/lookup', () => lookupRoute.GET(jsonRequest(`/api/products/lookup?barcode=${BARCODE}`))],
    ['POST /api/sales', () => salesRoute.POST(jsonRequest('/api/sales', 'POST', {
      saleType: 'WHOLESALE', customerId, items: [{ variantId, quantity: 1 }]
    }))]
  ];

  for (const [name, call] of endpoints) {
    it(`${name}: employee response has no cost field, admin response does`, async () => {
      signInAs(alice);
      const res = await call();
      expect(res.status).toBeLessThan(300);
      expect(await res.text()).not.toMatch(COST);

      // Sanity check that the field exists to be hidden at all.
      if (name !== 'POST /api/sales') {
        signInAs(admin);
        const adminRes = await call();
        expect(await adminRes.text()).toMatch(COST);
      }
    });
  }
});
