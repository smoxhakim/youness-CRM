import { renderToBuffer, type DocumentProps } from '@react-pdf/renderer';
import React from 'react';
import { prisma } from '../prisma';
import { ApiError } from '../authz';
import { toMoneyString } from '../money';
import { storeInvoicePdf, readStoredPdf } from '../storage';
import { SETTINGS_ID } from './number';
import { InvoiceDocument, type InvoiceBusiness, type InvoiceData } from './template';

async function loadInvoiceData(saleId: string): Promise<{ business: InvoiceBusiness; data: InvoiceData }> {
  const [sale, settings] = await Promise.all([
    prisma.sale.findUnique({
      where: { id: saleId },
      include: {
        customer: true,
        employee: { select: { name: true } },
        invoice: true,
        items: {
          include: {
            product: { select: { name: true, sku: true } },
            variant: { select: { variantLabel: true } }
          }
        }
      }
    }),
    prisma.businessSettings.findUnique({ where: { id: SETTINGS_ID } })
  ]);

  if (!sale) throw ApiError.notFound('Sale not found.');
  if (!sale.invoice) throw ApiError.notFound('This sale has no invoice.');
  if (!settings) throw ApiError.badRequest('Business settings are missing. Run the seed script.');

  return {
    business: {
      businessName: settings.businessName,
      logoUrl: settings.logoUrl,
      address: settings.address,
      phone: settings.phone,
      email: settings.email,
      taxInfo: settings.taxInfo
    },
    data: {
      invoiceNumber: sale.invoice.invoiceNumber,
      createdAt: sale.createdAt,
      saleType: sale.saleType,
      employeeName: sale.employee.name,
      customer: {
        name: sale.customer.name,
        phone: sale.customer.phone,
        businessName: sale.customer.businessName,
        city: sale.customer.city
      },
      items: sale.items.map((item) => ({
        productName: item.product.name,
        sku: item.product.sku,
        variantLabel: item.variant.variantLabel,
        quantity: item.quantity,
        unitPriceApplied: toMoneyString(item.unitPriceApplied),
        lineTotal: toMoneyString(item.lineTotal)
      })),
      subtotal: toMoneyString(sale.subtotal),
      total: toMoneyString(sale.total)
    }
  };
}

/** Renders the PDF from the sale's stored figures. Never recomputes prices. */
export async function renderInvoicePdf(saleId: string): Promise<Buffer> {
  const { business, data } = await loadInvoiceData(saleId);
  // renderToBuffer is typed for an element whose props are DocumentProps; our
  // wrapper takes its own props and renders the Document inside.
  const element = React.createElement(InvoiceDocument, { business, data }) as React.ReactElement<DocumentProps>;
  return renderToBuffer(element);
}

/**
 * Renders and stores the PDF, recording its location on the Invoice row.
 *
 * Called right after a sale commits. Failure is swallowed by the caller on that
 * path: the sale and its invoice number are already durable, so a missing file
 * is a retry, not a lost sale.
 */
export async function generateAndStoreInvoicePdf(saleId: string): Promise<string> {
  const pdf = await renderInvoicePdf(saleId);
  const invoice = await prisma.invoice.findUnique({ where: { saleId } });
  if (!invoice) throw ApiError.notFound('This sale has no invoice.');

  const stored = await storeInvoicePdf(pdf, invoice.invoiceNumber);

  await prisma.invoice.update({
    where: { saleId },
    data: { pdfUrl: stored.url, generatedAt: new Date() }
  });

  return stored.url;
}

/**
 * Returns the PDF bytes for a sale, producing them if they do not exist yet.
 *
 * This is what makes a failed render harmless: the first person to open the
 * invoice generates it. It also covers a storage file that has gone missing.
 */
export async function getInvoicePdf(saleId: string): Promise<{ pdf: Buffer; invoiceNumber: string }> {
  const invoice = await prisma.invoice.findUnique({ where: { saleId } });
  if (!invoice) throw ApiError.notFound('This sale has no invoice.');

  if (invoice.pdfUrl) {
    const cached = await readStoredPdf(invoice.pdfUrl);
    if (cached) return { pdf: cached, invoiceNumber: invoice.invoiceNumber };
  }

  const pdf = await renderInvoicePdf(saleId);

  // Best effort: hand back the bytes even if storing them fails.
  try {
    const stored = await storeInvoicePdf(pdf, invoice.invoiceNumber);
    await prisma.invoice.update({
      where: { saleId },
      data: { pdfUrl: stored.url, generatedAt: new Date() }
    });
  } catch (err) {
    console.error('[invoice] could not store PDF, serving it unsaved:', err);
  }

  return { pdf, invoiceNumber: invoice.invoiceNumber };
}
