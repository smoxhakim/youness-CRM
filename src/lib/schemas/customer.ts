import { z } from 'zod';

const nameField = z.string().trim().min(2, 'Name must be at least 2 characters.').max(160);

// Deliberately loose: Moroccan numbers are written +212..., 0612..., with
// spaces or dashes. Rejecting a valid format costs a sale; storing a slightly
// messy string does not.
const phoneField = z
  .string()
  .trim()
  .min(6, 'Enter a phone number.')
  .max(40)
  .regex(/^[0-9+()\-\s]+$/, 'Phone can only contain digits, spaces and + ( ) -');

const optionalText = (max: number) => z.string().trim().max(max).optional().or(z.literal(''));

export const createCustomerSchema = z
  .object({
    name: nameField,
    phone: phoneField,
    businessName: optionalText(160),
    city: optionalText(80)
  })
  .strict();

export const updateCustomerSchema = z
  .object({
    name: nameField.optional(),
    phone: phoneField.optional(),
    businessName: optionalText(160),
    city: optionalText(80)
  })
  .strict()
  .refine((d) => Object.keys(d).length > 0, { message: 'Nothing to update.' });

export type CreateCustomerInput = z.infer<typeof createCustomerSchema>;
