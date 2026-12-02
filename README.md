# StockFlow — Multi-Tenant QR Warehouse Inventory SaaS

StockFlow is a production-oriented, responsive web application built with **Next.js App Router**, **TypeScript (strict mode)**, **Tailwind CSS**, **Prisma ORM**, and **MySQL** for physical box-level QR inventory tracking.

Every physical box receives a unique, opaque QR identity (`SF-...`). Warehouse staff scan boxes at **Stock In** to move them into `AVAILABLE` inventory and scan them again at **Stock Out** to dispatch them—backed by atomic MySQL conditional updates, idempotency protection, strict business-level tenant isolation, and an immutable `StockMovement` ledger.

---

## Tech Stack

- **Framework:** Next.js 15 (App Router), React 19, TypeScript (strict)
- **UI & Charts:** Tailwind CSS, Radix-backed shadcn/ui components, Lucide icons, Recharts
- **Forms & Validation:** React Hook Form + Zod
- **Database & ORM:** MySQL 8.0 (InnoDB) + Prisma ORM (`provider = "mysql"`)
- **Authentication:** Custom DB-backed session cookies (`jose` HS256 JWT + `sessions` table) & `bcryptjs` password hashing
- **QR Generation & Scanning:** `qrcode` + `jspdf` (A4 printable sheets & PDF export), `@zxing/browser` (mobile rear-camera scanner + torch + manual entry fallback)
- **Testing:** Vitest

---

## Quick Start (Local Development with MySQL)

### 1. Start MySQL 8.0

If you have Docker installed:

```bash
docker compose up -d
```

Or point `.env` to any existing MySQL 8.0+ server.

### 2. Configure Environment Variables

Copy `.env.example` to `.env`:

```bash
cp .env.example .env
```

Update `DATABASE_URL` and `AUTH_SECRET` in `.env`:

```env
DATABASE_URL="mysql://stockflow:stockflow_password@localhost:3306/stockflow"
AUTH_SECRET="replace-with-a-32-byte-random-secret-key"
NEXT_PUBLIC_APP_URL="http://localhost:3000"
```

### 3. Install Dependencies, Run Prisma Migrations & Seed

```bash
npm install
npx prisma generate
npx prisma migrate deploy
npm run db:seed
```

### 4. Start the Application

```bash
npm run dev
```

Open `http://localhost:3000`.

### Demo Credentials (created by `npm run db:seed`)

- **Owner / Admin:** `owner@apexwarehousing.com` / `Demo@1234`
- **Warehouse Manager:** `manager@apexwarehousing.com` / `Demo@1234`
- **Warehouse Staff:** `staff@apexwarehousing.com` / `Demo@1234`

---

## Scripts

- `npm run dev` — Start development server
- `npm run build` — Production build
- `npm run start` — Start production server
- `npm run typecheck` — Run `tsc --noEmit`
- `npm run lint` — Run ESLint
- `npm test` — Run Vitest unit & service tests
- `npm run db:migrate` — Create/apply Prisma migrations in development
- `npm run db:migrate:deploy` — Apply committed migrations in production
- `npm run db:seed` — Seed demo tenant, warehouses, products, boxes, and movements

---

## Core Modules & Routes

- **Auth & Onboarding:** `/login`, `/register`, `/forgot-password`, `/reset-password`, `/accept-invite`, `/onboarding`
- **Dashboard (`/dashboard`):** Live database KPIs, low-stock threshold alerts, daily/monthly Recharts movement charts, quick actions
- **Products (`/products`, `/products/[id]`):** Catalog CRUD, SKU/category filtering, physical box list per product
- **Warehouses (`/warehouses`):** Multiple warehouses and Zone → Rack → Shelf → Bin storage locations
- **QR Labels (`/qr-labels`):** Batch box creation, opaque QR token generation, A4 label preview, browser print & PDF download
- **Stock In (`/stock-in`):** Pending receipt creation/selection, camera & manual scanning, duplicate/invalid/already-available protection, atomic batch commit
- **Stock Out (`/stock-out`):** Dispatch session setup, `AVAILABLE` verification, confirmation summary screen, atomic batch dispatch
- **Quick Scanner (`/scan`):** Mobile-first camera scanner with box status card & instant action
- **Inventory (`/inventory`):** Box explorer, bin transfer, damage reporting, authorized adjustments/reversals
- **Movements (`/movements`) & Reports (`/reports`):** Full immutable history, multi-criteria filtering, 8 operational reports, CSV export
- **Employees (`/employees`) & Settings (`/settings`):** Role-based invitations (`OWNER`, `MANAGER`, `STAFF`), suspension, business timezone & profile

---

## Deploying to Vercel + Managed MySQL

1. Provision a MySQL 8.0 database (e.g. PlanetScale MySQL, AWS RDS, Railway MySQL, or Aiven MySQL).
2. Set `DATABASE_URL`, `AUTH_SECRET`, and `NEXT_PUBLIC_APP_URL` (HTTPS URL required for mobile camera access) in Vercel Project Environment Variables.
3. Run `npx prisma migrate deploy` during CI/CD or build step (`npx prisma generate && npx prisma migrate deploy && next build`).
4. Deploy with Vercel.
