import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { logActivity } from '@/lib/activity';
import { requireSession, requireAdmin, handleRouteError, ApiError } from '@/lib/authz';
import { SETTINGS_ID } from '@/lib/invoice/number';
import { updateSettingsSchema } from '@/lib/schemas/settings';

export const dynamic = 'force-dynamic';

/** Readable by any signed-in user; the UI shows the business name. */
export async function GET() {
  try {
    await requireSession();

    const settings = await prisma.businessSettings.findUnique({ where: { id: SETTINGS_ID } });
    if (!settings) throw ApiError.notFound('Business settings are missing. Run the seed script.');

    return NextResponse.json({
      settings: {
        businessName: settings.businessName,
        logoUrl: settings.logoUrl,
        address: settings.address,
        phone: settings.phone,
        email: settings.email,
        taxInfo: settings.taxInfo,
        invoiceNumberPrefix: settings.invoiceNumberPrefix,
        // Shown read-only so the owner can see where numbering has reached.
        nextInvoiceSeq: settings.nextInvoiceSeq
      }
    });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const admin = await requireAdmin();

    const body = await req.json().catch(() => {
      throw ApiError.badRequest('Request body must be valid JSON.');
    });
    const data = updateSettingsSchema.parse(body);

    const blank = (value: string | undefined) =>
      value === undefined ? undefined : value.trim() ? value.trim() : null;

    const settings = await prisma.$transaction(async (tx) => {
      const updated = await tx.businessSettings.update({
        where: { id: SETTINGS_ID },
        data: {
          ...(data.businessName !== undefined ? { businessName: data.businessName } : {}),
          ...(data.logoUrl !== undefined ? { logoUrl: blank(data.logoUrl) } : {}),
          ...(data.address !== undefined ? { address: blank(data.address) } : {}),
          ...(data.phone !== undefined ? { phone: blank(data.phone) } : {}),
          ...(data.email !== undefined ? { email: blank(data.email) } : {}),
          ...(data.taxInfo !== undefined ? { taxInfo: blank(data.taxInfo) } : {}),
          ...(data.invoiceNumberPrefix !== undefined
            ? { invoiceNumberPrefix: data.invoiceNumberPrefix }
            : {})
        }
      });

      await logActivity(
        {
          userId: admin.userId,
          action: 'SETTINGS_UPDATED',
          module: 'settings',
          objectType: 'BusinessSettings',
          objectId: String(SETTINGS_ID),
          summary: `Updated business settings (${updated.businessName})`
        },
        tx
      );

      return updated;
    });

    return NextResponse.json({
      settings: {
        businessName: settings.businessName,
        logoUrl: settings.logoUrl,
        address: settings.address,
        phone: settings.phone,
        email: settings.email,
        taxInfo: settings.taxInfo,
        invoiceNumberPrefix: settings.invoiceNumberPrefix,
        nextInvoiceSeq: settings.nextInvoiceSeq
      }
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
