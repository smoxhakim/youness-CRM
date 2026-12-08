import { ProductShowcase } from '@/components/product-showcase';

export const metadata = { title: 'Home — Wholesale CRM' };

/**
 * Admin home: the product showcase, the fastest way to start a sale. The
 * dashboard moved to /admin/dashboard. Auth is enforced by the admin layout.
 */
export default function AdminHomePage() {
  return (
    <main className="mx-auto max-w-6xl space-y-3 p-4">
      <h1 className="h-page">Products</h1>
      <ProductShowcase role="SUPER_ADMIN" />
    </main>
  );
}
