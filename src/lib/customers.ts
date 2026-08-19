import { Prisma } from '@prisma/client';
import { prisma } from './prisma';
import { ApiError } from './authz';
import { toMoneyString } from './money';

export type SerializedCustomer = {
  id: string;
  name: string;
  phone: string;
  businessName: string | null;
  city: string | null;
  /** Cached running total, updated by the sale engine (Milestone 5). */
  totalPurchases: string;
  lastPurchaseAt: string | null;
  createdAt: string;
};

type CustomerRecord = Prisma.CustomerGetPayload<Record<string, never>>;

export function serializeCustomer(customer: CustomerRecord): SerializedCustomer {
  return {
    id: customer.id,
    name: customer.name,
    phone: customer.phone,
    businessName: customer.businessName,
    city: customer.city,
    totalPurchases: toMoneyString(customer.totalPurchases),
    lastPurchaseAt: customer.lastPurchaseAt ? customer.lastPurchaseAt.toISOString() : null,
    createdAt: customer.createdAt.toISOString()
  };
}

export async function loadCustomer(id: string): Promise<CustomerRecord> {
  const customer = await prisma.customer.findUnique({ where: { id } });
  if (!customer) throw ApiError.notFound('Customer not found.');
  return customer;
}

/** Normalises a phone number for duplicate detection: digits only. */
export function phoneKey(phone: string): string {
  return phone.replace(/\D/g, '');
}
