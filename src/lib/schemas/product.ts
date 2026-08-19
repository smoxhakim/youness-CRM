import { z } from 'zod';

/** Accepts "30", "30.5" or "1 200,50" and normalises to a plain decimal string. */
const priceField = z
  .union([z.string(), z.number()])
  .transform((v) => (typeof v === 'number' ? String(v) : v.trim().replace(/\s/g, '').replace(',', '.')))
  .refine((v) => v.length > 0 && /^\d+(\.\d{1,2})?$/.test(v), {
    message: 'Enter a price like 30 or 30.50.'
  });

const nameField = z.string().trim().min(2, 'Name must be at least 2 characters.').max(160);
const skuField = z
  .string()
  .trim()
  .toUpperCase()
  .min(1, 'SKU is required.')
  .max(60)
  .regex(/^[A-Z0-9._-]+$/, 'SKU can only contain letters, numbers, dot, dash and underscore.');

const categoryField = z.string().trim().min(1, 'Category is required.').max(80);

export const createProductSchema = z
  .object({
    name: nameField,
    sku: skuField,
    category: categoryField,
    description: z.string().trim().max(2000).optional().or(z.literal('')),
    imageUrl: z.string().trim().max(500).optional().or(z.literal('')),
    unitPrice: priceField,
    wholesalePrice: priceField,
    minStockLevel: z.coerce.number().int().min(0).max(1_000_000).default(0)
  })
  .strict();

export const updateProductSchema = z
  .object({
    name: nameField.optional(),
    sku: skuField.optional(),
    category: categoryField.optional(),
    description: z.string().trim().max(2000).optional().or(z.literal('')),
    imageUrl: z.string().trim().max(500).optional().or(z.literal('')),
    unitPrice: priceField.optional(),
    wholesalePrice: priceField.optional(),
    minStockLevel: z.coerce.number().int().min(0).max(1_000_000).optional(),
    status: z.enum(['ACTIVE', 'ARCHIVED']).optional()
  })
  .strict()
  .refine((d) => Object.keys(d).length > 0, { message: 'Nothing to update.' });

/** v1 combines size and colour into one label, e.g. "Black / XL" (PRD scope). */
export const variantLabelField = z
  .string()
  .trim()
  .min(1, 'Variant label is required.')
  .max(80, 'Variant label is too long.');

export const createVariantSchema = z
  .object({
    variantLabel: variantLabelField,
    // Opening stock is optional; it writes an ADD movement so the count is traceable.
    initialStock: z.coerce.number().int().min(0).max(1_000_000).default(0)
  })
  .strict();

export const updateVariantSchema = z.object({ variantLabel: variantLabelField }).strict();

export const addStockSchema = z
  .object({
    quantity: z.coerce.number().int().positive('Quantity must be at least 1.').max(1_000_000),
    reason: z.string().trim().max(200).optional().or(z.literal(''))
  })
  .strict();

export const adjustStockSchema = z
  .object({
    quantityChange: z.coerce
      .number()
      .int()
      .refine((n) => n !== 0, { message: 'Adjustment cannot be zero.' })
      .refine((n) => Math.abs(n) <= 1_000_000, { message: 'Adjustment is too large.' }),
    // Required for adjustments per ARCHITECTURE.md — an unexplained correction
    // is worthless in an audit trail.
    reason: z.string().trim().min(2, 'Give a reason, e.g. "damaged" or "recount".').max(200)
  })
  .strict();
