# PRD: Wholesale Clothing CRM & Inventory Management System

## Problem
Small wholesale/retail clothing businesses track stock, sales, and customers across notebooks, WhatsApp, and spreadsheets. Owners can't tell what's in stock, who sold what, or which employee is trustworthy without physically checking. Stock counts drift from reality because sales don't automatically update inventory, and there's no single record tying a sale to the employee who made it.

## Target user & job-to-be-done
A small wholesale clothing shop owner (1-15 employees) who needs to: let employees record sales from their phones at the point of sale, automatically keep stock counts accurate, generate an invoice on the spot, and see — without asking anyone — what sold, who sold it, and what's left in stock.

## Value proposition (the wedge)
One phone screen to record a sale (unit or wholesale) that instantly updates stock and produces a PDF invoice, with every action tagged to the employee who did it. This replaces the notebook + WhatsApp + Excel combo with a single source of truth the owner can trust without micromanaging.

## MVP scope
1. Auth: Super Admin + Employee accounts, login/logout, password reset by admin (no self-signup).
2. Fixed roles only (Super Admin, Employee) — Employee gets one hardcoded permission set (create sales, view own sales, view products/stock, view/create customers); no permission matrix UI in v1.
3. Product management: name, SKU, category (flat text field), image, unit price, wholesale price, one variant axis (size/color combined as a single "variant" string) with per-variant stock.
4. Inventory: current stock per variant, manual stock-add form (admin only), low-stock flag based on a threshold field.
5. Stock movements log: auto-created on sale, manual add, and manual adjustment (+/- with reason text) — read-only list, filterable by product.
6. New Sale flow: pick sale type (unit/wholesale) → search product → pick variant → quantity → auto price → add more items → pick/create customer → review cart → confirm.
7. On sale confirm: deduct stock, create sale + sale items record, generate invoice, write audit log entry — all in one transaction.
8. Invoice: auto-numbered, PDF generation (business name/logo/address from settings, line items, totals, employee, customer), downloadable and viewable in-app.
9. Customer list: name, phone, business name, city, auto-tracked total purchases and last purchase date; tap into customer to see their sale history.
10. Sales history: list/filter by employee, date, sale type, customer; each row opens the invoice.
11. Admin dashboard: today's revenue, today's sales count, low-stock count, top 5 products, sales by employee (simple table) — last 30 days only.
12. Activity log: append-only feed of "who did what" (sale created, stock added, employee created) — text list, no advanced filtering.
13. Employee management: admin creates/edits/deactivates employee accounts (name, phone, email, password); deactivated employees keep historical data intact.
14. Mobile-first responsive UI with bottom nav for employees (Home / New Sale / Sales / Profile); admin gets same UI plus a simple dashboard/employees page (no separate desktop sidebar app in v1).

## Out of scope (v1)
- Granular per-module permission matrix (ship fixed roles first, add matrix in v2 if customers ask)
- Product variants as separate size×color grid (v1 uses one combined variant string)
- Wholesale pricing rules engine (quantity tiers, customer-specific pricing) — v1 has one flat wholesale price per product
- Discounts, tax/VAT calculation, multiple payment methods, credit/outstanding balance tracking
- Employee performance analytics, sales forecasting, advanced reports (profit reports, customer behavior)
- Invoice cancellation/refund workflow, returns processing
- Multi-location/warehouse inventory
- Predefined role templates (Sales Employee, Inventory Manager, etc.)
- Print/share-to-WhatsApp integration (download PDF only)
- Audit log diffing (before/after values) — v1 logs action + summary text only

## Success metrics
- Owner can find "who sold what, when" for any transaction in under 10 seconds, without asking an employee.
- 90%+ of sales are entered through the app within the first week of rollout at a single pilot business (vs. notebook/WhatsApp).
- Stock count shown in-app matches physical count within 5% variance after 2 weeks of use.
- Time to create one sale + get invoice on a phone: under 60 seconds.

## Risks & assumptions
- Assumes a single-currency, single-business (no multi-tenant) deployment per instance — multi-tenant SaaS packaging is a v2 decision, not v1.
- Assumes owner is willing to accept fixed roles at launch; if pilot users demand granular permissions immediately, that's a scope-changing signal to revisit before broader rollout.
- Backend must enforce permission checks (not just UI hiding) even with only two roles — cutting corners here creates real security/trust risk given financial data.
- PDF generation and mobile camera/image upload for products add real implementation time; budget for a PDF library (e.g., react-pdf or a server-side HTML-to-PDF step) early since it's on the critical path of the core sale flow.
- Combining size+color into one "variant" string is a deliberate simplification — if the business has many variant combinations, data entry gets tedious; validate with pilot user before investing in a full variant matrix builder.
- No offline support assumed — employees need working internet/data connection at point of sale; this is a real constraint in physical retail environments and should be validated with the pilot business.
- Single database instance model assumes no need for real-time multi-device conflict resolution (e.g., two employees selling last unit simultaneously) — needs a basic stock-lock or optimistic-concurrency check to avoid overselling.