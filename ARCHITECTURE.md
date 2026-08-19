# Architecture: Wholesale Clothing CRM & Inventory Management System

## Recommended stack

- **Next.js 14+ (App Router) + TypeScript** — one codebase for mobile-first UI and API routes, single deploy target, solo-dev friendly.
- **PostgreSQL via Neon** — serverless Postgres, branching for preview environments, cheap at low volume, supports row-level locking needed for stock concurrency.
- **Prisma ORM** — type-safe schema/migrations, interactive transactions for the sale/stock-deduction flow.
- **NextAuth.js (Auth.js) — Credentials provider, JWT session strategy** — no self-signup needed (matches PRD), sessions stored in httpOnly cookies, role embedded in token.
- **bcrypt** for password hashing.
- **Zod** for request validation on every API route (shared schemas between client forms and server).
- **@react-pdf/renderer** — generates invoice PDFs server-side as React components; no headless-browser/Chromium binary to manage on serverless (unlike Puppeteer).
- **Vercel Blob** — stores product images and generated invoice PDFs; integrates natively with Vercel deploys, no extra account to manage.
- **Tailwind CSS + shadcn/ui** — fast to build mobile-first responsive screens without a design system from scratch.
- **TanStack Query** — client-side data fetching/caching against the API routes (search, lists, optimistic UI on cart actions).
- **Vercel** — hosting, preview deployments, cron not needed for MVP.

Why not Supabase/Firebase: Prisma+Neon+NextAuth gives full control over the fixed-role permission logic and transactional stock deduction, which is the highest-risk part of this system (overselling bugs erode owner trust immediately). Avoiding an all-in-one BaaS keeps auth/permission logic explicit and testable.

## Data model

All monetary fields are `Decimal` (avoid float rounding). All tables have `createdAt`/`updatedAt` unless noted.

**User**
- id (uuid, PK)
- name (string)
- email (string, unique)
- phone (string, nullable)
- passwordHash (string)
- role (enum: `SUPER_ADMIN`, `EMPLOYEE`)
- status (enum: `ACTIVE`, `INACTIVE`, default `ACTIVE`)
- relations: has many Sale (as employee), StockMovement (as performer), ActivityLog

**Product**
- id (uuid, PK)
- name (string)
- sku (string, unique)
- category (string, plain text field, indexed)
- description (text, nullable)
- imageUrl (string, nullable)
- unitPrice (decimal)
- wholesalePrice (decimal)
- minStockLevel (int, default 0) — used to compute low-stock flag per variant
- status (enum: `ACTIVE`, `ARCHIVED`, default `ACTIVE`)
- relations: has many ProductVariant, SaleItem

**ProductVariant**
- id (uuid, PK)
- productId (FK → Product)
- variantLabel (string, e.g. "Black / XL") — combined size+color per v1 scope
- currentStock (int, default 0)
- unique constraint: (productId, variantLabel)
- relations: has many StockMovement, SaleItem
- derived (not stored): status = `OUT_OF_STOCK` if currentStock=0, `LOW_STOCK` if currentStock <= product.minStockLevel, else `IN_STOCK`

**StockMovement**
- id (uuid, PK)
- variantId (FK → ProductVariant)
- type (enum: `ADD`, `SALE`, `ADJUSTMENT`, `RETURN`)
- quantityChange (int, signed — positive for ADD/RETURN, negative for SALE/negative-ADJUSTMENT)
- reason (string, nullable — required for ADJUSTMENT)
- referenceSaleId (FK → Sale, nullable — set when type=SALE)
- performedByUserId (FK → User)
- createdAt

**Customer**
- id (uuid, PK)
- name (string)
- phone (string)
- businessName (string, nullable)
- city (string, nullable)
- totalPurchases (decimal, default 0 — cached, updated on each completed sale)
- lastPurchaseAt (timestamp, nullable — cached, updated on each completed sale)
- relations: has many Sale

**Sale**
- id (uuid, PK)
- saleType (enum: `UNIT`, `WHOLESALE`)
- customerId (FK → Customer)
- employeeId (FK → User)
- subtotal (decimal)
- discount (decimal, default 0)
- total (decimal)
- status (enum: `COMPLETED` — only value in v1, no cancel/refund flow)
- createdAt
- relations: has many SaleItem, has one Invoice

**SaleItem**
- id (uuid, PK)
- saleId (FK → Sale)
- productId (FK → Product)
- variantId (FK → ProductVariant)
- quantity (int)
- unitPriceApplied (decimal — snapshot of price at time of sale, never recompute from Product later)
- lineTotal (decimal)

**Invoice**
- id (uuid, PK)
- saleId (FK → Sale, unique)
- invoiceNumber (string, unique — format `INV-{year}-{seq}`)
- pdfUrl (string — Vercel Blob URL)
- generatedAt (timestamp)

**ActivityLog** (append-only)
- id (uuid, PK)
- userId (FK → User)
- action (string, e.g. `SALE_CREATED`, `STOCK_ADDED`, `EMPLOYEE_CREATED`, `EMPLOYEE_DEACTIVATED`, `LOGIN`)
- module (string, e.g. `sales`, `inventory`, `employees`)
- objectType (string, nullable, e.g. `Sale`, `ProductVariant`)
- objectId (string, nullable)
- summary (text — human-readable one-liner, e.g. "Ali sold 40 × T-Shirt X (Black/XL) — 1,200 DH")
- createdAt

**BusinessSettings** (single row table)
- id (fixed, e.g. `1`)
- businessName, logoUrl, address, phone, email, taxInfo (nullable)
- invoiceNumberPrefix (string, default "INV")
- nextInvoiceSeq (int, default 1) — incremented atomically inside the sale transaction

## System components

- **Web app (Next.js App Router)** — single app serving both employee mobile UI and admin UI, route-grouped as `(employee)` and `(admin)`, gated by role in middleware.
- **API layer (Next.js Route Handlers, `/app/api/**`)** — all reads/writes go through here; enforces auth + fixed-role permission checks server-side regardless of what the UI hides.
- **Auth module** — NextAuth Credentials provider + JWT session; `middleware.ts` protects `/admin/*` and role-restricted API routes.
- **Sale engine** — the single most critical piece: one Prisma interactive transaction that (1) locks the target variant row (`SELECT ... FOR UPDATE`), (2) validates stock availability, (3) creates Sale + SaleItems, (4) decrements variant stock, (5) writes StockMovement(s), (6) increments invoice sequence, (7) writes ActivityLog entry — all-or-nothing.
- **Invoice generator** — server-side function invoked right after a successful sale transaction: renders PDF via `@react-pdf/renderer`, uploads to Vercel Blob, writes Invoice row with the returned URL.
- **File storage** — Vercel Blob, two buckets/prefixes: `products/` (images) and `invoices/` (PDFs).
- **Dashboard aggregator** — a set of read-only SQL queries (via Prisma `groupBy`/raw SQL) computed on request for the last-30-days window; no separate analytics store needed at this scale.
- **Activity logger** — a small shared helper (`logActivity()`) called from every mutating API route; not a separate service, just a shared function writing to ActivityLog inside the same transaction as the mutation where possible.

## API design

All routes under `/api`. Auth requirement key: **Public** (no session), **Any** (any logged-in user), **Admin** (Super Admin only), **Owner-or-Admin** (employee can access only their own records; admin sees all).

### Auth
| Method | Path | Purpose | Auth |
|---|---|---|---|
| POST | `/api/auth/callback/credentials` (via NextAuth) | Login | Public |
| POST | `/api/auth/signout` (via NextAuth) | Logout | Any |
| GET | `/api/me` | Current user profile + role | Any |

### Employees
| Method | Path | Purpose | Auth |
|---|---|---|---|
| GET | `/api/employees` | List employees | Admin |
| POST | `/api/employees` | Create employee | Admin |
| GET | `/api/employees/:id` | Employee detail | Admin |
| PATCH | `/api/employees/:id` | Edit name/phone/email | Admin |
| POST | `/api/employees/:id/activate` | Reactivate account | Admin |
| POST | `/api/employees/:id/deactivate` | Deactivate (soft, data retained) | Admin |
| POST | `/api/employees/:id/reset-password` | Set new/temp password | Admin |

### Products & variants
| Method | Path | Purpose | Auth |
|---|---|---|---|
| GET | `/api/products` | List/search products (`?q=&category=&status=`) | Any |
| POST | `/api/products` | Create product | Admin |
| GET | `/api/products/:id` | Product detail incl. variants | Any |
| PATCH | `/api/products/:id` | Edit product | Admin |
| DELETE | `/api/products/:id` | Archive product (soft delete) | Admin |
| POST | `/api/products/:id/variants` | Add variant | Admin |
| PATCH | `/api/products/:id/variants/:variantId` | Edit variant label | Admin |
| DELETE | `/api/products/:id/variants/:variantId` | Remove variant (block if stock ≠ 0) | Admin |

### Inventory & stock movements
| Method | Path | Purpose | Auth |
|---|---|---|---|
| GET | `/api/inventory` | List all variants with stock + status (`?lowStock=true`) | Any |
| POST | `/api/inventory/:variantId/add-stock` | Add stock `{quantity, reason}` | Admin |
| POST | `/api/inventory/:variantId/adjust` | Adjust stock `{quantityChange, reason}` (damage, correction) | Admin |
| GET | `/api/stock-movements` | List movements (`?productId=&variantId=&type=&from=&to=`) | Admin |

### Customers
| Method | Path | Purpose | Auth |
|---|---|---|---|
| GET | `/api/customers` | Search/list (`?q=`) | Any |
| POST | `/api/customers` | Create customer | Any |
| GET | `/api/customers/:id` | Detail + purchase history (sales list) | Any |
| PATCH | `/api/customers/:id` | Edit customer | Any |

### Sales
| Method | Path | Purpose | Auth |
|---|---|---|---|
| POST | `/api/sales` | Create sale (the transactional endpoint: cart → stock deduct → invoice) | Any (creates as self) |
| GET | `/api/sales` | List/filter (`?employeeId=&saleType=&customerId=&from=&to=`) | Owner-or-Admin |
| GET | `/api/sales/:id` | Sale detail with items + invoice link | Owner-or-Admin |

### Invoices
| Method | Path | Purpose | Auth |
|---|---|---|---|
| GET | `/api/invoices/:saleId` | Invoice metadata | Owner-or-Admin |
| GET | `/api/invoices/:saleId/pdf` | Redirect/stream PDF file | Owner-or-Admin |

### Dashboard
| Method | Path | Purpose | Auth |
|---|---|---|---|
| GET | `/api/dashboard/summary` | Today revenue/sales, low-stock count, top 5 products, sales-by-employee (30d) | Admin |

### Activity log
| Method | Path | Purpose | Auth |
|---|---|---|---|
| GET | `/api/activity-log` | Paginated feed (`?userId=&module=&page=`) | Admin |

### Settings
| Method | Path | Purpose | Auth |
|---|---|---|---|
| GET | `/api/settings` | Get business info / invoice config | Any (read needed to render UI) |
| PATCH | `/api/settings` | Update business info, logo, invoice prefix | Admin |

**Employee fixed permission set (enforced server-side, not just hidden in UI):** create sales (own), view own sales, view products/inventory (read-only), view/create/edit customers. Every route above marked Admin must independently verify `session.role === 'SUPER_ADMIN'`; every Owner-or-Admin route must filter by `employeeId = session.userId` unless role is admin. This check lives in a single shared `assertRole()`/`scopeToOwner()` helper used across all route handlers — never trust client-sent role/employeeId.

## External services & integrations

- **Neon (Postgres)** — primary database, includes automated backups and branch databases for preview deploys.
- **Vercel Blob** — image and PDF storage.
- **Vercel** — hosting, preview environments per PR, edge network for static assets.
- **Resend or none** — no email sending required in MVP (admin sets/shares passwords manually); flagged as a v2 nice-to-have (password reset emails).
- No payment gateway, SMS, or WhatsApp integration in MVP — invoices are download-only PDFs per PRD scope.

## Auth & security

- **Session:** NextAuth Credentials provider, JWT strategy, httpOnly + secure cookies, short-lived session refreshed on activity.
- **Passwords:** bcrypt hashed, minimum length enforced client+server; only Admin can set/reset employee passwords (no self-service signup/reset in v1).
- **Authorization model:** two fixed roles (`SUPER_ADMIN`, `EMPLOYEE`). A single server-side helper module (`lib/authz.ts`) defines what each role can do per resource; every API route handler calls it first — this is the enforcement point the PRD calls out as critical ("backend must reject unauthorized requests even if called manually").
- **Ownership scoping:** employee-scoped list/detail endpoints (`/api/sales`, `/api/invoices/:saleId`) filter by `employeeId` server-side using the session's user id — never a client-supplied id.
- **Concurrency / overselling prevention:** sale creation runs inside a Postgres transaction using `SELECT ... FOR UPDATE` on the affected `ProductVariant` rows before checking `currentStock >= requestedQty`; on failure returns `409 Conflict` with a "stock changed, please retry" message. This directly addresses the PRD's simultaneous-sale risk.
- **Input validation:** Zod schemas on every mutating route; reject unknown fields.
- **Rate limiting:** basic IP-based limit on the login route (e.g. Upstash Redis or in-memory for MVP scale) to blunt credential stuffing.
- **Audit trail integrity:** ActivityLog rows are written server-side only, inside the same transaction as the action where feasible — never client-submitted.
- **Secrets:** all in Vercel environment variables (DB URL, NextAuth secret, Blob token); never committed.
- **Transport:** HTTPS enforced by Vercel by default.
- **Data retention on deactivation:** deactivating a User sets `status = INACTIVE` and blocks login (checked in NextAuth `authorize()` callback); all FKs to that user remain intact — no cascading deletes anywhere in the schema for User.

## Deployment

- **Hosting:** Vercel (Next.js app + API routes as serverless functions).
- **Database:** Neon Postgres, single production database per business instance (single-tenant deployment model per PRD assumption — no multi-tenant row-level isolation needed in v1).
- **Migrations:** Prisma Migrate; `prisma migrate deploy` run in CI before each production deploy.
- **Environments:** `main` branch → production; PR branches → Vercel preview deploys against a Neon branch database for safe testing.
- **File storage:** Vercel Blob, same account/project as the app.
- **Backups:** Neon automated point-in-time recovery (default retention); no custom backup scripting needed at this scale.
- **Monitoring:** Vercel built-in logs/analytics for MVP; add Sentry later if error volume warrants it (not required for launch).
- **Seed data:** a `prisma/seed.ts` script creates the first Super Admin account and default BusinessSettings row on initial deploy.

## Development roadmap

1. **Project setup & auth skeleton** (2–3 days) — Next.js + TS + Tailwind scaffold, Prisma schema for `User`/`BusinessSettings`, NextAuth credentials login, role-based middleware, seed script for first Super Admin. *Shippable test:* admin can log in, sees an empty protected dashboard shell.

2. **Employee management** (2–3 days) — full CRUD + activate/deactivate/reset-password for employees; `authz.ts` helper with fixed-role checks wired into all routes going forward. *Test:* admin creates an employee, employee can log in with reduced access, cannot hit admin-only routes (verified via direct API call).

3. **Product & inventory catalog** (4–5 days) — Product + ProductVariant CRUD, image upload to Blob, `/api/inventory` list with computed stock status, add-stock/adjust endpoints, StockMovement log + list view. *Test:* admin adds a product with two variants and 100 units, sees it flagged correctly at low-stock threshold.

4. **Customer CRM** (2 days) — Customer CRUD + search; purchase-history section on detail page (renders empty until Milestone 4 exists). *Test:* create/search/edit a customer end-to-end.

5. **Sales flow (core wedge)** (5–7 days) — mobile New Sale UI (sale type → product/variant search → cart → customer picker → review → confirm), the transactional `/api/sales` endpoint with row-locking stock deduction, sales history list + detail. *Test:* complete a full sale on mobile viewport, confirm stock decrements correctly and a concurrent duplicate sale attempt on the last unit is rejected with a clear error.

6. **Invoice generation** (3–4 days) — react-pdf invoice template, atomic invoice-number sequencing tied into the sale transaction, PDF upload to Blob, view/download UI, invoice list/filter. *Test:* every completed sale immediately produces a downloadable, correctly numbered PDF matching the sale data.

7. **Admin dashboard & activity log** (3 days) — `/api/dashboard/summary` queries + UI cards/tables, activity log feed UI, confirm `logActivity()` calls are present on every mutation from prior milestones. *Test:* admin dashboard reflects a sale made 5 minutes ago; activity log shows the matching entry.

8. **Mobile polish & rollout readiness** (3 days) — bottom nav for employees, responsive admin tables, Settings page (business name/logo/address feeding the invoice template), full manual QA pass on phone + desktop, pilot business onboarding (seed real products, create real employee accounts). *Test:* a non-technical employee completes a real sale on their own phone without assistance.

Total: ~4–5 weeks solo, each milestone independently demoable to the pilot business owner.