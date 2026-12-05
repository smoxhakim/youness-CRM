import { Prisma } from '@prisma/client';
import { prisma } from './prisma';
import { ApiError } from './authz';
import { toMoneyString } from './money';
import type { CostVisibility } from './products';

export const SALE_INCLUDE = {
  customer: { select: { id: true, name: true, phone: true, businessName: true, city: true } },
  employee: { select: { id: true, name: true } },
  // pdfUrl is deliberately NOT selected. It points at storage with no access
  // control of its own, so it must never reach the browser; clients download
  // through /api/invoices/:saleId/pdf, which checks the session first.
  invoice: { select: { invoiceNumber: true } },
  items: {
    include: {
      product: { select: { id: true, name: true, sku: true } },
      variant: { select: { id: true, variantLabel: true } }
    }
  }
} satisfies Prisma.SaleInclude;

type SaleRecord = Prisma.SaleGetPayload<{ include: typeof SALE_INCLUDE }>;

export type SerializedSale = ReturnType<typeof serializeSale>;

export function serializeSale(sale: SaleRecord, { includeCost }: CostVisibility) {
  return {
    id: sale.id,
    saleType: sale.saleType,
    status: sale.status,
    subtotal: toMoneyString(sale.subtotal),
    discount: toMoneyString(sale.discount),
    total: toMoneyString(sale.total),
    createdAt: sale.createdAt.toISOString(),
    customer: sale.customer,
    employee: sale.employee,
    invoice: sale.invoice,
    items: sale.items.map((item) => ({
      id: item.id,
      productId: item.product.id,
      productName: item.product.name,
      sku: item.product.sku,
      variantId: item.variant.id,
      variantLabel: item.variant.variantLabel,
      quantity: item.quantity,
      unitPriceApplied: toMoneyString(item.unitPriceApplied),
      // Admin-only snapshot; omitted entirely (not nulled) for employees.
      ...(includeCost
        ? {
            unitCostApplied:
              item.unitCostApplied === null ? null : toMoneyString(item.unitCostApplied)
          }
        : {}),
      lineTotal: toMoneyString(item.lineTotal)
    })),
    itemCount: sale.items.length,
    unitCount: sale.items.reduce((sum, i) => sum + i.quantity, 0)
  };
}

export async function loadSale(id: string): Promise<SaleRecord> {
  const sale = await prisma.sale.findUnique({ where: { id }, include: SALE_INCLUDE });
  if (!sale) throw ApiError.notFound('Sale not found.');
  return sale;
}
