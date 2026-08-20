import { z } from 'zod';

const optional = (max: number) => z.string().trim().max(max).optional().or(z.literal(''));

/**
 * nextInvoiceSeq is absent on purpose. It is the invoice sequence counter, owned
 * by the sale transaction; letting anyone set it would allow duplicate or
 * rewound invoice numbers. .strict() rejects a request that tries.
 */
export const updateSettingsSchema = z
  .object({
    businessName: z.string().trim().min(2, 'Business name is required.').max(160).optional(),
    logoUrl: optional(500),
    address: optional(400),
    phone: optional(40),
    email: z.union([z.string().trim().email('Enter a valid email address.').max(200), z.literal('')]).optional(),
    taxInfo: optional(200),
    invoiceNumberPrefix: z
      .string()
      .trim()
      .toUpperCase()
      .min(1, 'Prefix is required.')
      .max(10)
      .regex(/^[A-Z0-9-]+$/, 'Prefix can only contain letters, numbers and dashes.')
      .optional()
  })
  .strict()
  .refine((d) => Object.keys(d).length > 0, { message: 'Nothing to update.' });
