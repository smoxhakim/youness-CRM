import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { requireAdmin, handleRouteError, ApiError } from '@/lib/authz';

export const dynamic = 'force-dynamic';

const MOVEMENT_TYPES = ['ADD', 'SALE', 'ADJUSTMENT', 'RETURN'] as const;
const PAGE_SIZE = 100;

export async function GET(req: NextRequest) {
  try {
    await requireAdmin();

    const { searchParams } = req.nextUrl;
    const productId = searchParams.get('productId')?.trim();
    const variantId = searchParams.get('variantId')?.trim();
    const type = searchParams.get('type')?.trim();
    const from = searchParams.get('from')?.trim();
    const to = searchParams.get('to')?.trim();

    if (type && !MOVEMENT_TYPES.includes(type as (typeof MOVEMENT_TYPES)[number])) {
      throw ApiError.badRequest(`type must be one of ${MOVEMENT_TYPES.join(', ')}.`);
    }

    const parseDate = (value: string | undefined, label: string) => {
      if (!value) return undefined;
      const date = new Date(value);
      if (Number.isNaN(date.getTime())) throw ApiError.badRequest(`${label} is not a valid date.`);
      return date;
    };

    const fromDate = parseDate(from, 'from');
    const toDate = parseDate(to, 'to');

    const where: Prisma.StockMovementWhereInput = {
      ...(variantId ? { variantId } : {}),
      ...(productId ? { variant: { productId } } : {}),
      ...(type ? { type: type as (typeof MOVEMENT_TYPES)[number] } : {}),
      ...(fromDate || toDate
        ? { createdAt: { ...(fromDate ? { gte: fromDate } : {}), ...(toDate ? { lte: toDate } : {}) } }
        : {})
    };

    const movements = await prisma.stockMovement.findMany({
      where,
      include: {
        variant: { include: { product: { select: { id: true, name: true, sku: true } } } },
        performedBy: { select: { id: true, name: true } }
      },
      orderBy: { createdAt: 'desc' },
      take: PAGE_SIZE
    });

    return NextResponse.json({
      movements: movements.map((m) => ({
        id: m.id,
        type: m.type,
        quantityChange: m.quantityChange,
        reason: m.reason,
        referenceSaleId: m.referenceSaleId,
        createdAt: m.createdAt.toISOString(),
        variantId: m.variantId,
        variantLabel: m.variant.variantLabel,
        productId: m.variant.product.id,
        productName: m.variant.product.name,
        sku: m.variant.product.sku,
        performedBy: m.performedBy.name
      })),
      limit: PAGE_SIZE
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
