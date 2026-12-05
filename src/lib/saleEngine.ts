import { Prisma, type SaleType } from '@prisma/client';
import { prisma } from './prisma';
import { ApiError } from './authz';
import { logActivity } from './activity';
import { formatMoney } from './money';
import { allocateInvoiceNumber } from './invoice/number';

export type CartItem = {
  variantId: string;
  quantity: number;
};

export type CreateSaleInput = {
  saleType: SaleType;
  customerId: string;
  /** Always the authenticated user. Never read from a request body. */
  employeeId: string;
  items: CartItem[];
};

/**
 * The single most critical function in the system.
 *
 * Everything below happens in one interactive transaction, so a sale either
 * lands completely or not at all. A sale that deducted stock but failed to
 * record itself would silently destroy the owner's inventory count, which is the
 * exact failure this product exists to prevent.
 *
 * Order of operations:
 *  1. Lock every affected ProductVariant row with SELECT ... FOR UPDATE, taken
 *     in a deterministic id order so two concurrent carts cannot deadlock by
 *     grabbing the same rows in opposite orders.
 *  2. Validate EVERY line against the locked figures before writing anything,
 *     and report all shortfalls at once. Failing on the first short line would
 *     make an employee re-submit repeatedly to discover a second problem.
 *  3. Create the Sale and its SaleItems, snapshotting the price that applied.
 *  4. Decrement stock and write one SALE StockMovement per line, so the ledger
 *     continues to reconcile against physical stock.
 *  5. Update the customer's cached totals.
 *  6. Allocate the invoice number and create the Invoice row.
 *  7. Write the ActivityLog entry.
 *
 * The invoice PDF is rendered AFTER this transaction commits. Rendering and
 * uploading a file inside it would hold the variant row locks across network
 * I/O, serialising every other sale behind one PDF. The Invoice row exists
 * either way, so a failed render costs a file, never a number.
 */
export async function createSale(input: CreateSaleInput) {
  if (input.items.length === 0) {
    throw ApiError.badRequest('A sale needs at least one item.');
  }

  // Deterministic lock ordering. Sorting here means every concurrent sale
  // requests the same rows in the same sequence.
  const orderedItems = [...input.items].sort((a, b) => a.variantId.localeCompare(b.variantId));
  const variantIds = orderedItems.map((item) => item.variantId);

  return prisma.$transaction(async (tx) => {
    // 1. Lock the rows. The lock is held until this transaction ends.
    await tx.$queryRaw`
      SELECT id FROM "ProductVariant"
      WHERE id IN (${Prisma.join(variantIds)})
      ORDER BY id
      FOR UPDATE
    `;

    // Read the locked state, including the product for pricing and naming.
    const variants = await tx.productVariant.findMany({
      where: { id: { in: variantIds } },
      include: { product: true }
    });
    const variantById = new Map(variants.map((v) => [v.id, v]));

    const customer = await tx.customer.findUnique({ where: { id: input.customerId } });
    if (!customer) throw ApiError.badRequest('That customer no longer exists.');

    // 2. Validate everything before writing anything.
    const problems: string[] = [];
    for (const item of orderedItems) {
      const variant = variantById.get(item.variantId);

      if (!variant) {
        problems.push('One of the selected products no longer exists.');
        continue;
      }
      if (variant.product.status === 'ARCHIVED') {
        problems.push(`${variant.product.name} has been archived and cannot be sold.`);
        continue;
      }
      if (variant.currentStock < item.quantity) {
        problems.push(
          `${variant.product.name} (${variant.variantLabel}): only ${variant.currentStock} left, ${item.quantity} requested.`
        );
      }
    }

    if (problems.length > 0) {
      throw ApiError.conflict(problems.join(' '));
    }

    // 3. Price from the server's own record, chosen by sale type.
    const lines = orderedItems.map((item) => {
      const variant = variantById.get(item.variantId)!;
      const unitPrice =
        input.saleType === 'WHOLESALE' ? variant.product.wholesalePrice : variant.product.unitPrice;
      const lineTotal = unitPrice.mul(item.quantity);

      return { item, variant, unitPrice, lineTotal };
    });

    const subtotal = lines.reduce((sum, line) => sum.add(line.lineTotal), new Prisma.Decimal(0));
    // Discounts are out of scope for v1, so total tracks subtotal exactly.
    const discount = new Prisma.Decimal(0);
    const total = subtotal.sub(discount);

    const sale = await tx.sale.create({
      data: {
        saleType: input.saleType,
        customerId: customer.id,
        employeeId: input.employeeId,
        subtotal,
        discount,
        total,
        items: {
          create: lines.map((line) => ({
            productId: line.variant.productId,
            variantId: line.variant.id,
            quantity: line.item.quantity,
            // Snapshot: a later price change must never rewrite history.
            unitPriceApplied: line.unitPrice,
            // Cost snapshot from the product read inside this transaction. Admin-only.
            unitCostApplied: line.variant.product.costPrice,
            lineTotal: line.lineTotal
          }))
        }
      }
    });

    // 4. Deduct stock and record the movement for each line.
    for (const line of lines) {
      const result = await tx.productVariant.updateMany({
        // The stock condition is repeated here even though the rows are locked
        // and already validated. It costs nothing and means a future refactor
        // that loses the lock cannot silently start overselling.
        where: { id: line.variant.id, currentStock: { gte: line.item.quantity } },
        data: { currentStock: { decrement: line.item.quantity } }
      });

      if (result.count === 0) {
        throw ApiError.conflict(
          `${line.variant.product.name} (${line.variant.variantLabel}) sold out while this sale was being completed. Nothing was charged.`
        );
      }

      await tx.stockMovement.create({
        data: {
          variantId: line.variant.id,
          type: 'SALE',
          quantityChange: -line.item.quantity,
          referenceSaleId: sale.id,
          performedByUserId: input.employeeId
        }
      });
    }

    // 5. Customer's running totals.
    await tx.customer.update({
      where: { id: customer.id },
      data: {
        totalPurchases: { increment: total },
        lastPurchaseAt: sale.createdAt
      }
    });

    // 6. Invoice identity, allocated here so a sale can never exist without one.
    const { invoiceNumber } = await allocateInvoiceNumber(tx, sale.createdAt);
    await tx.invoice.create({
      data: {
        saleId: sale.id,
        invoiceNumber,
        // Filled in once the PDF has been rendered and stored.
        pdfUrl: null
      }
    });

    // 7. Audit entry, in the same transaction as the thing it describes.
    const employee = await tx.user.findUniqueOrThrow({
      where: { id: input.employeeId },
      select: { name: true }
    });

    const headline = lines
      .map((l) => `${l.item.quantity} x ${l.variant.product.name} (${l.variant.variantLabel})`)
      .join(', ');

    await logActivity(
      {
        userId: input.employeeId,
        action: 'SALE_CREATED',
        module: 'sales',
        objectType: 'Sale',
        objectId: sale.id,
        summary: `${employee.name} sold ${headline} to ${customer.name} — ${formatMoney(total.toFixed(2))} (${input.saleType === 'WHOLESALE' ? 'wholesale' : 'unit'})`
      },
      tx
    );

    return sale.id;
  });
}
