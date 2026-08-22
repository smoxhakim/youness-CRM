import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { requireAdmin, handleRouteError, ApiError } from '@/lib/authz';

export const dynamic = 'force-dynamic';

const PAGE_SIZE = 50;

/** Append-only feed of who did what. Admin only: it spans every employee. */
export async function GET(req: NextRequest) {
  try {
    await requireAdmin();

    const { searchParams } = req.nextUrl;
    const userId = searchParams.get('userId')?.trim();
    const moduleName = searchParams.get('module')?.trim();

    const pageParam = Number(searchParams.get('page') ?? '1');
    if (!Number.isInteger(pageParam) || pageParam < 1) {
      throw ApiError.badRequest('page must be a positive whole number.');
    }

    const where: Prisma.ActivityLogWhereInput = {
      ...(userId ? { userId } : {}),
      ...(moduleName ? { module: moduleName } : {})
    };

    const [entries, total] = await Promise.all([
      prisma.activityLog.findMany({
        where,
        include: { user: { select: { id: true, name: true, role: true } } },
        orderBy: { createdAt: 'desc' },
        skip: (pageParam - 1) * PAGE_SIZE,
        take: PAGE_SIZE
      }),
      prisma.activityLog.count({ where })
    ]);

    return NextResponse.json({
      entries: entries.map((entry) => ({
        id: entry.id,
        action: entry.action,
        module: entry.module,
        summary: entry.summary,
        objectType: entry.objectType,
        objectId: entry.objectId,
        createdAt: entry.createdAt.toISOString(),
        user: entry.user
      })),
      page: pageParam,
      pageSize: PAGE_SIZE,
      total,
      hasMore: pageParam * PAGE_SIZE < total
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
