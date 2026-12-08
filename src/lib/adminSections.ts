/**
 * Admin navigation model. Deliberately NOT inside the 'use client' nav
 * component: exports from a client module become client references, so a
 * server component importing this list could not even call .filter() on it.
 * Both the client nav and the server-rendered More page read it from here.
 */
export type AdminSection = {
  href: string;
  label: string;
  /** Short label for the phone bottom bar, where width is scarce. */
  short?: string;
  /** In the five-slot bottom bar. Everything else lives behind More. */
  bar?: boolean;
  blurb?: string;
};

export const ADMIN_SECTIONS: AdminSection[] = [
  // Home is the product showcase, where sales start; /admin/new-sale still
  // works but has no tab of its own.
  { href: '/admin', label: 'Home', short: 'Home', bar: true },
  { href: '/admin/dashboard', label: 'Dashboard', short: 'Dashboard', bar: true },
  { href: '/admin/sales', label: 'Sales', short: 'Sales', bar: true },
  { href: '/admin/inventory', label: 'Inventory', short: 'Stock', bar: true },
  { href: '/admin/invoices', label: 'Invoices', blurb: 'Every invoice, viewable and downloadable' },
  { href: '/admin/products', label: 'Products', blurb: 'Catalogue, variants, prices' },
  { href: '/admin/stock-movements', label: 'Movements', blurb: 'Every change, and who made it' },
  { href: '/admin/customers', label: 'Customers', blurb: 'Profiles and purchase history' },
  { href: '/admin/employees', label: 'Employees', blurb: 'Accounts and access' },
  { href: '/admin/activity', label: 'Activity', blurb: 'Append-only audit trail' },
  { href: '/admin/settings', label: 'Settings', blurb: 'Business details on invoices' }
];

/** /admin would otherwise match every admin page. */
export function isAdminSectionActive(pathname: string, href: string) {
  if (href === '/admin') return pathname === '/admin';
  return pathname === href || pathname.startsWith(`${href}/`);
}
