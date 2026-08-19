import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin, handleRouteError, ApiError } from '@/lib/authz';
import { storeProductImage } from '@/lib/storage';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    await requireAdmin();

    const formData = await req.formData().catch(() => {
      throw ApiError.badRequest('Expected a multipart form upload.');
    });

    const file = formData.get('file');
    if (!(file instanceof File)) throw ApiError.badRequest('No file provided.');

    const stored = await storeProductImage(file);
    return NextResponse.json(stored, { status: 201 });
  } catch (err) {
    return handleRouteError(err);
  }
}
