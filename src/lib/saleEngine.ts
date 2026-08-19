import { prisma } from './prisma';
import type { SaleType } from '@prisma/client';

export type CartItem = {
  productId: string;
  variantId: string;
  quantity: number;
  unitPriceApplied: number;
};

export type CreateSaleInput = {
  saleType: SaleType;
  customerId: string;
  employeeId: string;
  items: CartItem[];
  discount?: number;
};

/**
 * The single most critical function in the system.
 * Must run as one Prisma interactive transaction:
 * 1. Lock each affected ProductVariant row (SELECT ... FOR UPDATE)
 * 2. Validate currentStock >= requested quantity for every item
 * 3. Create Sale + SaleItems
 * 4. Decrement variant stock
 * 5. Write StockMovement (type=SALE) per item
 * 6. Increment BusinessSettings.nextInvoiceSeq atomically, build invoice number
 * 7. Write ActivityLog entry
 * 8. Trigger invoice PDF generation (see invoice generator module)
 * On stock conflict, throw a typed error so the route can return 409.
 */
export async function createSale(input: CreateSaleInput) {
  // TODO: implement with prisma.$transaction(async (tx) => { ... }, { isolationLevel: 'Serializable' })
  // TODO: use tx.$queryRaw for SELECT ... FOR UPDATE row locking on ProductVariant
  // TODO: compute subtotal/total from items + discount
  // TODO: call invoice generator after transaction commits
  throw new Error('Not implemented');
}
