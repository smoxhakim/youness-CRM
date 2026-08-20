import React from 'react';
import { Document, Page, Text, View, StyleSheet, Image } from '@react-pdf/renderer';
import { formatMoney } from '../money';

export type InvoiceBusiness = {
  businessName: string;
  logoUrl: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  taxInfo: string | null;
};

export type InvoiceData = {
  invoiceNumber: string;
  createdAt: Date;
  saleType: 'UNIT' | 'WHOLESALE';
  employeeName: string;
  customer: {
    name: string;
    phone: string;
    businessName: string | null;
    city: string | null;
  };
  items: Array<{
    productName: string;
    sku: string;
    variantLabel: string;
    quantity: number;
    unitPriceApplied: string;
    lineTotal: string;
  }>;
  subtotal: string;
  total: string;
};

// Only the built-in Helvetica family is used. Registering a custom font would
// mean shipping a font file and fetching it at render time, which is a failure
// point on the critical path of every sale for no gain here.
const styles = StyleSheet.create({
  page: { paddingTop: 40, paddingBottom: 56, paddingHorizontal: 40, fontSize: 10, fontFamily: 'Helvetica', color: '#0f172a' },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 24 },
  businessBlock: { flexDirection: 'row', gap: 10, maxWidth: '60%' },
  logo: { width: 44, height: 44, objectFit: 'contain' },
  businessName: { fontSize: 15, fontFamily: 'Helvetica-Bold', marginBottom: 3 },
  muted: { color: '#64748b', lineHeight: 1.5 },
  invoiceBlock: { alignItems: 'flex-end' },
  invoiceLabel: { fontSize: 15, fontFamily: 'Helvetica-Bold', marginBottom: 3 },
  badge: { marginTop: 5, paddingVertical: 2, paddingHorizontal: 6, borderRadius: 3, backgroundColor: '#eff6ff', color: '#1d4ed8', fontSize: 8, fontFamily: 'Helvetica-Bold' },
  panels: { flexDirection: 'row', gap: 12, marginBottom: 20 },
  panel: { flex: 1, borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 5, padding: 10 },
  panelLabel: { fontSize: 8, color: '#64748b', marginBottom: 4, fontFamily: 'Helvetica-Bold' },
  strong: { fontFamily: 'Helvetica-Bold' },
  tableHead: { flexDirection: 'row', backgroundColor: '#f1f5f9', paddingVertical: 6, paddingHorizontal: 8, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  row: { flexDirection: 'row', paddingVertical: 7, paddingHorizontal: 8, borderBottomWidth: 1, borderBottomColor: '#e2e8f0' },
  cItem: { flex: 4 },
  cQty: { flex: 1, textAlign: 'right' },
  cPrice: { flex: 1.6, textAlign: 'right' },
  cTotal: { flex: 1.8, textAlign: 'right' },
  th: { fontSize: 8, fontFamily: 'Helvetica-Bold', color: '#475569' },
  totals: { marginTop: 14, alignItems: 'flex-end' },
  totalsRow: { flexDirection: 'row', width: 220, justifyContent: 'space-between', paddingVertical: 3 },
  grandTotal: { flexDirection: 'row', width: 220, justifyContent: 'space-between', paddingTop: 7, marginTop: 4, borderTopWidth: 1, borderTopColor: '#0f172a' },
  grandTotalText: { fontSize: 13, fontFamily: 'Helvetica-Bold' },
  footer: { position: 'absolute', bottom: 28, left: 40, right: 40, textAlign: 'center', fontSize: 8, color: '#94a3b8' }
});

function formatDate(date: Date) {
  return date.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

export function InvoiceDocument({ business, data }: { business: InvoiceBusiness; data: InvoiceData }) {
  return (
    <Document
      title={data.invoiceNumber}
      author={business.businessName}
      subject={`Invoice ${data.invoiceNumber}`}
    >
      <Page size="A4" style={styles.page}>
        <View style={styles.headerRow}>
          <View style={styles.businessBlock}>
            {/* Only render remote logos: a broken src makes react-pdf throw and
                would take the whole invoice down with it. */}
            {business.logoUrl && business.logoUrl.startsWith('http') ? (
              <Image style={styles.logo} src={business.logoUrl} />
            ) : null}
            <View>
              <Text style={styles.businessName}>{business.businessName}</Text>
              {business.address ? <Text style={styles.muted}>{business.address}</Text> : null}
              {business.phone ? <Text style={styles.muted}>{business.phone}</Text> : null}
              {business.email ? <Text style={styles.muted}>{business.email}</Text> : null}
              {business.taxInfo ? <Text style={styles.muted}>{business.taxInfo}</Text> : null}
            </View>
          </View>

          <View style={styles.invoiceBlock}>
            <Text style={styles.invoiceLabel}>INVOICE</Text>
            <Text style={styles.strong}>{data.invoiceNumber}</Text>
            <Text style={styles.muted}>{formatDate(data.createdAt)}</Text>
            <Text style={styles.badge}>
              {data.saleType === 'WHOLESALE' ? 'WHOLESALE' : 'UNIT SALE'}
            </Text>
          </View>
        </View>

        <View style={styles.panels}>
          <View style={styles.panel}>
            <Text style={styles.panelLabel}>BILL TO</Text>
            <Text style={styles.strong}>{data.customer.name}</Text>
            {data.customer.businessName ? <Text style={styles.muted}>{data.customer.businessName}</Text> : null}
            <Text style={styles.muted}>{data.customer.phone}</Text>
            {data.customer.city ? <Text style={styles.muted}>{data.customer.city}</Text> : null}
          </View>
          <View style={styles.panel}>
            <Text style={styles.panelLabel}>SOLD BY</Text>
            <Text style={styles.strong}>{data.employeeName}</Text>
            <Text style={styles.muted}>{formatDate(data.createdAt)}</Text>
          </View>
        </View>

        <View style={styles.tableHead}>
          <Text style={[styles.cItem, styles.th]}>ITEM</Text>
          <Text style={[styles.cQty, styles.th]}>QTY</Text>
          <Text style={[styles.cPrice, styles.th]}>UNIT PRICE</Text>
          <Text style={[styles.cTotal, styles.th]}>TOTAL</Text>
        </View>

        {data.items.map((item, index) => (
          <View key={index} style={styles.row} wrap={false}>
            <View style={styles.cItem}>
              <Text>{item.productName}</Text>
              <Text style={styles.muted}>
                {item.variantLabel} · {item.sku}
              </Text>
            </View>
            <Text style={styles.cQty}>{item.quantity}</Text>
            <Text style={styles.cPrice}>{formatMoney(item.unitPriceApplied)}</Text>
            <Text style={styles.cTotal}>{formatMoney(item.lineTotal)}</Text>
          </View>
        ))}

        <View style={styles.totals}>
          <View style={styles.totalsRow}>
            <Text style={styles.muted}>Subtotal</Text>
            <Text>{formatMoney(data.subtotal)}</Text>
          </View>
          <View style={styles.grandTotal}>
            <Text style={styles.grandTotalText}>Total</Text>
            <Text style={styles.grandTotalText}>{formatMoney(data.total)}</Text>
          </View>
        </View>

        <Text
          style={styles.footer}
          render={({ pageNumber, totalPages }) =>
            `${data.invoiceNumber} · ${business.businessName} · Page ${pageNumber} of ${totalPages}`
          }
          fixed
        />
      </Page>
    </Document>
  );
}
