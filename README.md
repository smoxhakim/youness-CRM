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

`NEXTAUTH_URL` must match the origin the app is served from. `next dev` uses
:3000; if that port is busy Next falls back to :3001 and login will fail until
you update `NEXTAUTH_URL` to match (or free :3000).

## Notes for the next dev
- This is a **skeleton**: routes/components have signatures + TODOs, not full logic.
- The highest-risk piece is `src/lib/saleEngine.ts` (transactional stock deduction). Implement with `SELECT ... FOR UPDATE` semantics via Prisma interactive transactions before anything else in the sales flow.
- All permission checks must live in `src/lib/authz.ts` and be called from every API route — never trust client-sent role/employeeId.
- See TODO.md for the milestone roadmap.
