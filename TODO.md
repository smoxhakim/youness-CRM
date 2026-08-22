# Development Roadmap Checklist

## Milestone 1: Project setup & auth skeleton — DONE
- [x] Next.js + TS + Tailwind scaffold
- [x] Prisma schema: User, BusinessSettings (full schema migrated)
- [x] NextAuth credentials login + JWT session
- [x] Role-based middleware
- [x] Seed script for first Super Admin (idempotent)
- [x] Typed AuthError + `requireAdmin`/`scopeToOwner` guards in `authz.ts`
- [x] Deactivated accounts lose access immediately (status re-checked server-side)
- [x] Login rate limiting + activity log entry on login

## Milestone 2: Employee management — DONE
- [x] Employee CRUD (create/edit/list/detail)
- [x] Activate/deactivate endpoints (idempotent)
- [x] Reset-password endpoint
- [x] `authz.ts` fixed-role helper wired into all routes
- [x] Privilege escalation blocked: role is never accepted from the client
- [x] Super Admin accounts cannot be managed via /api/employees (self-lockout guard)
- [x] Every mutation writes an ActivityLog entry in the same transaction

Known limit (deliberate, v1): resetting a password does not end sessions the
employee already holds. Deactivation is the immediate-revocation path.

## Milestone 3: Product & inventory catalog — DONE
- [x] Product + ProductVariant CRUD (archive, never hard-delete)
- [x] Image upload (Vercel Blob in prod, public/uploads locally)
- [x] `/api/inventory` list with computed stock status + ?lowStock=true
- [x] Add-stock / adjust-stock endpoints (reason required on adjustments)
- [x] StockMovement log + list view, filterable by type
- [x] Stock changes are atomic and cannot go negative (verified under
      10 concurrent writes); the ledger reconciles against actual stock

Note: money crosses the API as fixed 2dp strings, never JS numbers, so the
Decimal columns are not undone by float drift on the way to the browser.

## Milestone 4: Customer CRM — DONE
- [x] Customer create / search / edit (no delete: history must survive)
- [x] Search across name, phone, shop and city
- [x] Purchase-history section on detail page (empty until Milestone 5)
- [x] Employees can view/create/edit customers per the PRD permission set
- [x] Cached totalPurchases / lastPurchaseAt are server-owned; a client
      cannot set them (strict schemas reject the keys)
- [x] Duplicate phone numbers surface existing matches instead of being
      blocked, so a real second shop on one number is still possible

## Milestone 5: Sales flow (core wedge) — DONE
- [x] Mobile New Sale UI (type -> product -> cart -> customer -> confirm)
- [x] Transactional `/api/sales` POST with row-locking stock deduction
- [x] Sales history list + detail (employee sees own, admin sees all)
- [x] Concurrency test: duplicate sale on the last unit rejected with 409,
      stock landed on 0 and exactly one SaleItem row was written
- [x] Prices and employeeId are server-derived; the request carries only
      variant ids and quantities
- [x] Employee bottom nav (Home / Sales / New Sale / Products / Profile)

Not included, by design: discounts (PRD lists them as out of scope for v1)
and the Invoice row, because Invoice.pdfUrl is non-nullable and the PDF is
Milestone 6's job.

## Milestone 6: Invoice generation — DONE
- [x] react-pdf invoice template (business header, customer, employee, line
      items with variant + SKU, totals, page footer)
- [x] Atomic invoice-number sequencing inside the sale transaction
- [x] PDF storage (Vercel Blob in prod, public/uploads locally)
- [x] View/download UI on the sale detail and the New Sale success screen
- [x] Admin invoice list, searchable by number/customer and filterable by
      employee, sale type and date range
- [x] Settings editor pulled forward from M8 so invoices carry real business
      details instead of the seeded placeholder

Schema change (agreed with the owner): Invoice.pdfUrl is now nullable, so the
invoice row and its number are created inside the sale transaction and the PDF
is rendered after it commits. Rendering inside the transaction would hold the
stock row locks across network I/O. A failed render costs a file, never a
number, and the PDF is produced on first view.

Not included: payment method and status on the invoice, and invoice
cancellation, both listed as out of scope for v1 in the PRD.

## Milestone 7: Admin dashboard & activity log — DONE
- [x] `/api/dashboard/summary`: today's revenue and sales, low-stock count,
      top 5 products and sales-by-employee over 30 days
- [x] Activity log feed with module/user filters and pagination
- [x] Confirmed `logActivity()` on every mutation. Audited all 16 mutating
      route handlers: every one logs, except POST /api/uploads, which is
      deliberate (the meaningful event is the product create/update that
      references the image, and that is logged). SALE_CREATED is written
      inside the sale engine's transaction rather than the route.
- [x] 12 distinct action types recorded across sales, inventory, products,
      customers, employees, settings and auth

## Milestone 8: Mobile polish & rollout readiness — DONE
- [x] Bottom nav for employees (shipped in Milestone 5)
- [x] Responsive admin lists: two-up from the lg breakpoint, search inputs
      and standalone selects no longer stretch to full width
- [x] Settings page (shipped in Milestone 6, feeding the invoice template)
- [x] Manual QA pass: 10 admin routes at 375px and 1280px, 5 employee routes
      at 375px. No horizontal overflow, no console errors, no content hidden
      behind the fixed bottom nav.
- [x] Consistent focus-visible ring on every keyboard-reachable element
- [x] Pilot onboarding steps documented in README

Audit results worth keeping: zero touch targets below 44px, no horizontal
scroll at any tested viewport, single font family (no font soup).

Open, needs a decision rather than code:
- The app uses the default `system-ui` stack. Functional, but it gives the
  product no typographic identity. A real typeface via next/font is a small
  change if wanted.
- `env(safe-area-inset-bottom)` on the bottom nav computes to 0 in a headless
  browser. It can only be confirmed on a real notched phone.
