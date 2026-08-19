import { z } from 'zod';

/**
 * Note what is NOT here: price and employeeId.
 *
 * The scaffold's stub accepted `unitPriceApplied` from the request body. That
 * would let anyone with a session sell a 300 DH jacket for 1 DH, so the price is
 * looked up server-side from the product and the sale type instead. employeeId
 * comes from the session for the same reason.
 *
 * Discount is also absent: the PRD lists discounts as out of scope for v1. The
 * Sale.discount column stays at its 0 default so the schema is ready when it
 * arrives, but no v1 request can set it.
 */
export const cartItemSchema = z
  .object({
    variantId: z.string().uuid('Invalid variant.'),
    quantity: z.coerce.number().int().positive('Quantity must be at least 1.').max(100_000)
  })
  .strict();

export const createSaleSchema = z
  .object({
    saleType: z.enum(['UNIT', 'WHOLESALE']),
    customerId: z.string().uuid('Select a customer.'),
    items: z.array(cartItemSchema).min(1, 'Add at least one product.').max(200)
  })
  .strict()
  .refine(
    (data) => new Set(data.items.map((i) => i.variantId)).size === data.items.length,
    { message: 'The same variant appears twice; combine the quantities instead.' }
  );

export type CreateSaleRequest = z.infer<typeof createSaleSchema>;
