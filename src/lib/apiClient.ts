/**
 * Thin fetch wrapper for client components. Surfaces the API's own error
 * message (routes return `{ error, code }` via handleRouteError) instead of a
 * generic "request failed", so a 409 duplicate email reads as one in the UI.
 */
export class ApiClientError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(status: number, message: string, code?: string) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
  }
}

export async function apiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  // FormData must go without a Content-Type so the browser sets
  // multipart/form-data with its boundary; forcing JSON here breaks uploads.
  const isJsonBody = Boolean(init?.body) && !(init?.body instanceof FormData);
  const res = await fetch(url, {
    ...init,
    headers: {
      ...(isJsonBody ? { 'Content-Type': 'application/json' } : {}),
      ...init?.headers
    }
  });

  const payload = await res.json().catch(() => null);

  if (!res.ok) {
    throw new ApiClientError(
      res.status,
      payload?.error ?? `Request failed (${res.status})`,
      payload?.code
    );
  }

  return payload as T;
}

export type Employee = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: 'SUPER_ADMIN' | 'EMPLOYEE';
  status: 'ACTIVE' | 'INACTIVE';
  createdAt: string;
};

export type StockStatusValue = 'IN_STOCK' | 'LOW_STOCK' | 'OUT_OF_STOCK';

export type Variant = {
  id: string;
  variantLabel: string;
  currentStock: number;
  status: StockStatusValue;
};

export type Product = {
  id: string;
  name: string;
  sku: string;
  category: string;
  description: string | null;
  imageUrl: string | null;
  unitPrice: string;
  wholesalePrice: string;
  /** Sent to admins only; absent for employees. null when never set. */
  costPrice?: string | null;
  barcode: string | null;
  minStockLevel: number;
  status: 'ACTIVE' | 'ARCHIVED';
  createdAt: string;
  variants: Variant[];
  totalStock: number;
};

export type InventoryRow = {
  variantId: string;
  variantLabel: string;
  currentStock: number;
  status: StockStatusValue;
  productId: string;
  productName: string;
  sku: string;
  category: string;
  imageUrl: string | null;
  unitPrice: string;
  wholesalePrice: string;
  /** Sent to admins only. */
  costPrice?: string | null;
  barcode: string | null;
  minStockLevel: number;
  productStatus: 'ACTIVE' | 'ARCHIVED';
};

export type StockMovement = {
  id: string;
  type: 'ADD' | 'SALE' | 'ADJUSTMENT' | 'RETURN';
  quantityChange: number;
  reason: string | null;
  referenceSaleId: string | null;
  createdAt: string;
  variantId: string;
  variantLabel: string;
  productId: string;
  productName: string;
  sku: string;
  performedBy: string;
};

export type Customer = {
  id: string;
  name: string;
  phone: string;
  businessName: string | null;
  city: string | null;
  totalPurchases: string;
  lastPurchaseAt: string | null;
  createdAt: string;
};

export type CustomerSale = {
  id: string;
  saleType: 'UNIT' | 'WHOLESALE';
  total: string;
  itemCount: number;
  employeeName: string;
  invoiceNumber: string | null;
  createdAt: string;
};

export type SaleItem = {
  id: string;
  productId: string;
  productName: string;
  sku: string;
  variantId: string;
  variantLabel: string;
  quantity: number;
  unitPriceApplied: string;
  /** Sent to admins only. */
  unitCostApplied?: string | null;
  lineTotal: string;
};

export type Sale = {
  id: string;
  saleType: 'UNIT' | 'WHOLESALE';
  status: 'COMPLETED';
  subtotal: string;
  discount: string;
  total: string;
  createdAt: string;
  customer: { id: string; name: string; phone: string; businessName: string | null; city: string | null };
  employee: { id: string; name: string };
  invoice: { invoiceNumber: string } | null;
  items: SaleItem[];
  itemCount: number;
  unitCount: number;
};

export type BusinessSettings = {
  businessName: string;
  logoUrl: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  taxInfo: string | null;
  invoiceNumberPrefix: string;
  nextInvoiceSeq: number;
};

export type InvoiceMeta = {
  invoiceNumber: string;
  generatedAt: string;
  ready: boolean;
  downloadUrl: string;
};

export type DashboardSummary = {
  windowDays: number;
  today: { revenue: string; sales: number };
  window: { revenue: string; sales: number };
  inventory: { variants: number; lowStock: number; outOfStock: number; needsRestock: number };
  counts: { customers: number; activeEmployees: number; activityEntries: number };
  topProducts: Array<{
    productId: string;
    name: string;
    sku: string;
    unitsSold: number;
    revenue: string;
  }>;
  salesByEmployee: Array<{
    employeeId: string;
    name: string;
    inactive: boolean;
    sales: number;
    revenue: string;
  }>;
};

export type SalePeriod = 'today' | '7d' | '30d';

export type SaleTypeProduct = {
  productId: string;
  name: string;
  sku: string;
  unitsSold: number;
  revenue: string;
};

export type SaleTypeBlock = {
  revenue: string;
  sales: number;
  unitsSold: number;
  products: SaleTypeProduct[];
};

export type SaleTypesSummary = {
  period: SalePeriod;
  timezone: string;
  since: string;
  total: { revenue: string; sales: number; unitsSold: number };
  wholesale: SaleTypeBlock;
  unit: SaleTypeBlock;
};

export type ActivityEntry = {
  id: string;
  action: string;
  module: string;
  summary: string;
  objectType: string | null;
  objectId: string | null;
  createdAt: string;
  user: { id: string; name: string; role: 'SUPER_ADMIN' | 'EMPLOYEE' };
};
