import type { Prisma, PrismaClient } from '@prisma/client';
import { prisma as defaultDb } from './prisma';

/**
 * Accepts either the singleton client or a transaction client, so callers can
 * write the audit row inside the same transaction as the mutation it describes
 * (required for the sale engine — see ARCHITECTURE.md "Activity logger").
 */
type Db = PrismaClient | Prisma.TransactionClient;

export type ActivityInput = {
  userId: string;
  action: string;
  module: string;
  objectType?: string | null;
  objectId?: string | null;
  /** Human-readable one-liner, e.g. "Ali sold 40 x T-Shirt X (Black/XL) - 1,200 DH" */
  summary: string;
};

export async function logActivity(input: ActivityInput, db: Db = defaultDb) {
  return db.activityLog.create({
    data: {
      userId: input.userId,
      action: input.action,
      module: input.module,
      objectType: input.objectType ?? null,
      objectId: input.objectId ?? null,
      summary: input.summary
    }
  });
}
