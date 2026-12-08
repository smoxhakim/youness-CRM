import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { User } from '@prisma/client';
import { createSale } from '@/lib/saleEngine';
import * as pdfRoute from '@/app/api/invoices/[saleId]/pdf/route';
import { signInAs } from './authState';
import { createCustomer, createProduct, createUser, jsonRequest } from './db';

// Rendering is not under test: only who gets the bytes, and how they may be kept.
vi.mock('@/lib/invoice/generate', () => ({
  generateAndStoreInvoicePdf: vi.fn(async () => 'mock://invoice.pdf'),
  getInvoicePdf: vi.fn(async () => ({ pdf: Buffer.from('%PDF-mock'), invoiceNumber: 'INV-TEST' }))
}));

let admin: User;
let owner: User;
let other: User;
let saleId: string;

beforeAll(async () => {
  admin = await createUser('SUPER_ADMIN');
  owner = await createUser('EMPLOYEE');
  other = await createUser('EMPLOYEE');
  const customerId = (await createCustomer()).id;
  const { variant } = await createProduct({ performedBy: admin.id, stock: 5 });
  saleId = await createSale({
    saleType: 'UNIT', customerId, employeeId: owner.id, items: [{ variantId: variant.id, quantity: 1 }]
  });
});

const getPdf = () =>
  pdfRoute.GET(jsonRequest(`/api/invoices/${saleId}/pdf`), { params: { saleId } });

describe('invoice PDF', () => {
  it('is never stored by the browser, so a shared device cannot replay it', async () => {
    for (const user of [owner, admin]) {
      signInAs(user);
      const res = await getPdf();
      expect(res.status).toBe(200);
      const cacheControl = res.headers.get('cache-control') ?? '';
      expect(cacheControl).toContain('no-store');
      expect(cacheControl).not.toMatch(/max-age=[1-9]/);
    }
  });

  it('another employee gets 403', async () => {
    signInAs(other);
    expect((await getPdf()).status).toBe(403);
  });
});
