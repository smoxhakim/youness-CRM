import { z } from 'zod';

/**
 * Shared between the admin forms and the API routes, so the client and server
 * agree on what a valid employee looks like (ARCHITECTURE.md, "Input validation").
 *
 * `.strict()` rejects unknown fields. That is what stops a caller from smuggling
 * `role: 'SUPER_ADMIN'` or `status` into a create/update body: the request is
 * refused outright rather than silently ignoring the extra key. Role is never
 * client-supplied anywhere in this file — the route assigns it.
 */

export const MIN_PASSWORD_LENGTH = 8;

const passwordField = z
  .string()
  .min(MIN_PASSWORD_LENGTH, `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`)
  .max(200, 'Password is too long.');

const emailField = z
  .string()
  .trim()
  .toLowerCase()
  .email('Enter a valid email address.')
  .max(200);

const nameField = z.string().trim().min(2, 'Name must be at least 2 characters.').max(120);

// Loose on purpose: Moroccan numbers get written +212..., 06..., with spaces or
// dashes. Rejecting valid formats here costs more than it saves.
const phoneField = z
  .string()
  .trim()
  .max(40)
  .regex(/^[0-9+()\-\s]*$/, 'Phone can only contain digits, spaces and + ( ) -')
  .optional()
  .or(z.literal(''));

export const createEmployeeSchema = z
  .object({
    name: nameField,
    email: emailField,
    phone: phoneField,
    password: passwordField
  })
  .strict();

export const updateEmployeeSchema = z
  .object({
    name: nameField.optional(),
    email: emailField.optional(),
    phone: phoneField
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Nothing to update.'
  });

export const resetPasswordSchema = z
  .object({
    password: passwordField
  })
  .strict();

export type CreateEmployeeInput = z.infer<typeof createEmployeeSchema>;
export type UpdateEmployeeInput = z.infer<typeof updateEmployeeSchema>;
