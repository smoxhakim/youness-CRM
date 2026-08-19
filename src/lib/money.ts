import { Prisma } from '@prisma/client';

/**
 * Money is `Decimal` in the database (ARCHITECTURE.md: "avoid float rounding").
 * It must never become a JS number on the way through the API — 0.1 + 0.2 style
 * drift on prices is exactly what the Decimal column exists to prevent.
 *
 * So the wire format is a fixed 2-decimal STRING, and the UI formats that string
 * for display. Parsing back for arithmetic happens with Prisma.Decimal, never
 * parseFloat.
 */

export type MoneyString = string;

export function toMoneyString(value: Prisma.Decimal | string | number): MoneyString {
  return new Prisma.Decimal(value).toFixed(2);
}

/** Parses user input ("30", "30.5", "1 200,50") into a Decimal, or throws. */
export function parseMoney(input: string | number): Prisma.Decimal {
  const normalised =
    typeof input === 'number'
      ? String(input)
      : input.trim().replace(/\s/g, '').replace(',', '.');

  const value = new Prisma.Decimal(normalised);
  if (!value.isFinite() || value.isNegative()) {
    throw new Error('Price must be a positive number.');
  }
  return value;
}

const CURRENCY = 'DH';

/** Display format, e.g. "1,200.00 DH". Accepts the wire string directly. */
export function formatMoney(value: MoneyString | number): string {
  const numeric = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(numeric)) return `0.00 ${CURRENCY}`;

  return `${numeric.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })} ${CURRENCY}`;
}
