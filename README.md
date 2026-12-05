# Wholesale Clothing CRM & Inventory Management System

Mobile-first CRM + POS-style sales + inventory + invoicing for wholesale/retail clothing businesses.

## Stack
- Next.js 14 (App Router) + TypeScript
- PostgreSQL (Neon) + Prisma ORM
- NextAuth.js (Credentials, JWT)
- Tailwind CSS
- @react-pdf/renderer for invoices
- Vercel Blob for images/PDFs
- TanStack Query for client data fetching

## Structure
```
prisma/           schema.prisma + seed.ts
src/app/          Next.js routes (route groups: (employee), (admin), api/)
src/lib/          shared server logic: prisma client, authz, saleEngine
src/middleware.ts role-based route protection
```

## Getting started
1. `cp .env.example .env`, then set `NEXTAUTH_SECRET` (`openssl rand -base64 32`).
   `DATABASE_URL` already points at the local Docker database below.
2. `npm install`
3. `npm run db:up` — starts Postgres 16 in Docker (see `docker-compose.yml`)
4. `npm run prisma:migrate` — creates tables
5. `npm run prisma:seed` — creates the first Super Admin (see `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD`)
6. `npm run dev` — http://localhost:3000

`BLOB_READ_WRITE_TOKEN` is not needed until Milestone 3 (product images).

### Local database
Production targets Neon Postgres; local dev runs the same Postgres in Docker, so
only `DATABASE_URL` differs between environments.

| Command | Purpose |
| --- | --- |
| `npm run db:up` | Start Postgres (data persists in a named volume) |
| `npm run db:down` | Stop it |
| `npm run db:studio` | Browse the data in Prisma Studio |

`NEXTAUTH_URL` must match the origin the app is served from. `npm run dev`
uses :3000. These two must always agree: the auth cookie is issued for that
exact origin, so a mismatch makes login fail silently with no error.

## Going live with a pilot

The app ships with placeholder business details and no catalogue. Before a real
shop uses it:

1. **Set your business details** at `/admin/settings`. Business name, address,
   phone, tax/ICE number and logo all print on every invoice, so do this before
   issuing any. The invoice prefix is set here too (`INV`, `FAC`, ...); the
   sequence number after it is managed automatically and cannot be edited.
2. **Add your products** at `/admin/products`. Each product needs at least one
   variant before it can be sold. Set the low-stock threshold per product so the
   dashboard can tell you what needs restocking.
3. **Enter opening stock** when you create each variant. That writes an `ADD`
   stock movement, so the ledger reconciles against a physical count from day
   one rather than starting with unexplained units.
4. **Create employee accounts** at `/admin/employees`. You set the password and
   pass it to them; there is no self-signup and no password-reset email in v1.
5. **Hand them the URL on their phone.** They sign in and land on Home with
   New Sale in the middle of the bottom bar.

When someone leaves, **deactivate** rather than delete. Deactivation blocks
sign-in immediately, including any session they already have open, while their
sales, invoices and stock movements stay on the books.

## Deploy

Targets Vercel (app) and Neon (Postgres). Vercel runs `npm run vercel-build`,
which applies pending migrations (`prisma migrate deploy`) before `next build`;
`postinstall` generates the Prisma client. Set these env vars in Vercel:

| Variable | Value |
|---|---|
| `DATABASE_URL` | Neon **pooled** connection string (host contains `-pooler`) |
| `DIRECT_URL` | Neon **direct** connection string, used by migrations |
| `NEXTAUTH_SECRET` | Long random string, e.g. `openssl rand -base64 32` |
| `NEXTAUTH_URL` | The exact production origin, e.g. `https://crm.example.com` |
| `BLOB_READ_WRITE_TOKEN` | Vercel Blob token, for logos, product images and invoice PDFs |

## Notes for the next dev
- The highest-risk piece is `src/lib/saleEngine.ts` (transactional stock deduction). Implement with `SELECT ... FOR UPDATE` semantics via Prisma interactive transactions before anything else in the sales flow.
- All permission checks must live in `src/lib/authz.ts` and be called from every API route — never trust client-sent role/employeeId.
- See TODO.md for the milestone roadmap.
