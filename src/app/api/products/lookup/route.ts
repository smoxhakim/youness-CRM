import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requirePermission, handleRouteError, ApiError } from '@/lib/authz';
import { PRODUCT_INCLUDE, serializeProduct, costVisibility } from '@/lib/products';

export const dynamic = 'force-dynamic';

const BARCODE_PATTERN = /^[A-Za-z0-9-]{4,64}$/;

/**
 * UPC-A and EAN-13 are the same number space: a 12-digit UPC-A is an EAN-13
 * with a leading 0. Scanners report whichever symbology they decoded, so a
 * product saved with one form must still be found when the other is scanned.
 */
function barcodeCandidates(code: string): string[] {
  const candidates = [code];
  if (/^\d{12}$/.test(code)) candidates.push(`0${code}`);
  if (/^0\d{12}$/.test(code)) candidates.push(code.slice(1));
  return candidates;
}

/**
 * GET /api/products/lookup?barcode=...
 * Any signed-in user who may view products. Archived products are returned
 * with their status so the UI can explain why it will not change their stock.
 */
export async function GET(req: NextRequest) {
  try {
    const session = await requirePermission('VIEW_PRODUCTS');

    const barcode = req.nextUrl.searchParams.get('barcode')?.trim() ?? '';
    if (!BARCODE_PATTERN.test(barcode)) {
      throw ApiError.badRequest('Barcode must be 4-64 letters, digits or hyphens.');
    }

    const matches = await prisma.product.findMany({
      where: { barcode: { in: barcodeCandidates(barcode) } },
      include: PRODUCT_INCLUDE
    });
    // An exact match wins over the UPC-A/EAN-13 twin if both happen to exist.
    const product = matches.find((p) => p.barcode === barcode) ?? matches[0];
    if (!product) throw ApiError.notFound(`No product has barcode ${barcode}.`);

    return NextResponse.json({ product: serializeProduct(product, costVisibility(session)) });
  } catch (err) {
    return handleRouteError(err);
  }
}
