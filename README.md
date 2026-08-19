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
1. `cp .env.example .env` and fill in `DATABASE_URL`, `NEXTAUTH_SECRET`, `BLOB_READ_WRITE_TOKEN`.
2. `npm install`
3. `npm run prisma:migrate` — creates tables
4. `npm run prisma:seed` — creates first Super Admin (see `SEED_ADMIN_EMAIL`/`SEED_ADMIN_PASSWORD`)
5. `npm run dev` — http://localhost:3000

## Notes for the next dev
- This is a **skeleton**: routes/components have signatures + TODOs, not full logic.
- The highest-risk piece is `src/lib/saleEngine.ts` (transactional stock deduction). Implement with `SELECT ... FOR UPDATE` semantics via Prisma interactive transactions before anything else in the sales flow.
- All permission checks must live in `src/lib/authz.ts` and be called from every API route — never trust client-sent role/employeeId.
- See TODO.md for the milestone roadmap.
