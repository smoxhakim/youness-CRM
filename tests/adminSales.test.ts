import { beforeAll, describe, expect, it } from 'vitest';
import type { User } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import * as salesRoute from '@/app/api/sales/route';
import * as saleDetailRoute from '@/app/api/sales/[id]/route';
import * as invoiceRoute from '@/app/api/invoices/[saleId]/route';
import * as employeesRoute from '@/app/api/employees/route';
import * as activityRoute from '@/app/api/activity-log/route';
import * as dashboardRoute from '@/app/api/dashboard/summary/route';
import { signInAs } from './authState';
import { createCustomer, createProduct, createUser, currentStock, jsonRequest } from './db';

let admin: User;
let employee: User;
let customerId: string;
let variantId: string;
let adminUnitSaleId: string;
let adminWholesaleSaleId: string;
let employeeSaleId: string;

type SaleBody = { id: string; total: string; saleType: string; employee: { id: string; name: string } };

async function postSale(saleType: 'UNIT' | 'WHOLESALE', quantity: number) {
  const res = await salesRoute.POST(jsonRequest('/api/sales', 'POST', {
    saleType, customerId, items: [{ variantId, quantity }]
  }));
  return { status: res.status, sale: (await res.json()).sale as SaleBody };
}

beforeAll(async () => {
  admin = await createUser('SUPER_ADMIN');
  employee = await createUser('EMPLOYEE');
  customerId = (await createCustomer()).id;
  const p = await createProduct({
    performedBy: admin.id, stock: 20, unitPrice: '30.00', wholesalePrice: '20.00'
  });
  variantId = p.variant.id;
});

describe('admin sales: an admin sells like an employee', () => {
  it('an admin creates a UNIT sale attributed to the admin, and stock drops', async () => {
    signInAs(admin);
    const before = await currentStock(variantId);
    const { status, sale } = await postSale('UNIT', 2);
    expect(status).toBe(201);
    expect(sale.saleType).toBe('UNIT');
    expect(sale.total).toBe('60.00');
    expect(sale.employee).toEqual({ id: admin.id, name: admin.name });
    expect(await currentStock(variantId)).toBe(before - 2);
    const row = await prisma.sale.findUniqueOrThrow({ where: { id: sale.id } });
    expect(row.employeeId).toBe(admin.id);
    adminUnitSaleId = sale.id;
  });

  it('an admin creates a WHOLESALE sale attributed to the admin, and stock drops', async () => {
    signInAs(admin);
    const before = await currentStock(variantId);
    const { status, sale } = await postSale('WHOLESALE', 3);
    expect(status).toBe(201);
    expect(sale.saleType).toBe('WHOLESALE');
    expect(sale.total).toBe('60.00');
    expect(sale.employee.id).toBe(admin.id);
    expect(await currentStock(variantId)).toBe(before - 3);
    const row = await prisma.sale.findUniqueOrThrow({ where: { id: sale.id } });
    expect(row.employeeId).toBe(admin.id);
    adminWholesaleSaleId = sale.id;
  });

  it('the audit log credits the admin', async () => {
    const logs = await prisma.activityLog.findMany({
      where: { action: 'SALE_CREATED', userId: admin.id }
    });
    expect(logs).toHaveLength(2);
  });

  it('the admin cannot attribute a sale to someone else', async () => {
    signInAs(admin);
    const res = await salesRoute.POST(jsonRequest('/api/sales', 'POST', {
      saleType: 'UNIT', customerId, employeeId: employee.id, items: [{ variantId, quantity: 1 }]
    }));
    expect(res.status).toBe(400);
  });

  it('sale detail and the dashboard show the admin by name', async () => {
    signInAs(admin);
    const detail = await saleDetailRoute.GET(
      jsonRequest(`/api/sales/${adminUnitSaleId}`), { params: { id: adminUnitSaleId } });
    expect((await detail.json()).sale.employee.name).toBe(admin.name);

    const dash = await dashboardRoute.GET();
    const { summary } = await dash.json();
    const row = summary.salesByEmployee.find((r: { employeeId: string }) => r.employeeId === admin.id);
    expect(row).toMatchObject({ name: admin.name, sales: 2, revenue: '120.00' });
  });
});

describe('admin sales: employees are unaffected', () => {
  it('an employee still sells, and sees only their own sales, not the admin\'s', async () => {
    signInAs(employee);
    const { status, sale } = await postSale('UNIT', 1);
    expect(status).toBe(201);
    expect(sale.employee.id).toBe(employee.id);
    employeeSaleId = sale.id;

    for (const qs of ['', `?employeeId=${admin.id}`]) {
      const res = await salesRoute.GET(jsonRequest(`/api/sales${qs}`));
      const { sales } = await res.json();
      expect(sales.map((s: { id: string }) => s.id)).toEqual([employeeSaleId]);
    }
  });

  it('an employee cannot open the admin\'s sale or its invoice', async () => {
    signInAs(employee);
    for (const id of [adminUnitSaleId, adminWholesaleSaleId]) {
      const detail = await saleDetailRoute.GET(jsonRequest(`/api/sales/${id}`), { params: { id } });
      expect(detail.status).toBe(403);
      const invoice = await invoiceRoute.GET(jsonRequest(`/api/invoices/${id}`), { params: { saleId: id } });
      expect(invoice.status).toBe(403);
    }
  });

  it('an employee still cannot reach admin-only operations', async () => {
    signInAs(employee);
    expect((await employeesRoute.GET()).status).toBe(403);
    expect((await activityRoute.GET(jsonRequest('/api/activity-log'))).status).toBe(403);
    expect((await dashboardRoute.GET()).status).toBe(403);
  });
});
