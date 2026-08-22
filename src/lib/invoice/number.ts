import type { Prisma } from '@prisma/client';

export const SETTINGS_ID = 1;

/**
 * Allocates the next invoice number, inside the caller's transaction.
 *
 * The UPDATE takes a row lock on the single BusinessSettings row, so concurrent
 * sales queue at this point and each gets a distinct sequence value. That
 * serialisation is the price of a gapless sequence, which accounting rules
 * generally require; at this business's volume it is not a meaningful cost.
 *
 * Format is `{prefix}-{year}-{seq}`, e.g. INV-2026-0042. The sequence is global
 * rather than per-year, so numbers stay unique across a year boundary.
 */
export async function allocateInvoiceNumber(
  tx: Prisma.TransactionClient,
  when: Date
): Promise<{ invoiceNumber: string; seq: number }> {
  const settings = await tx.businessSettings.update({
    where: { id: SETTINGS_ID },
    data: { nextInvoiceSeq: { increment: 1 } }
  });

  // Prisma returns the row AFTER the increment, so the value this sale owns is
  // the one immediately before it.
  const seq = settings.nextInvoiceSeq - 1;
  const prefix = settings.invoiceNumberPrefix || 'INV';
  const invoiceNumber = `${prefix}-${when.getFullYear()}-${String(seq).padStart(4, '0')}`;

  return { invoiceNumber, seq };
}
