# Oltin Vodiy — Clinic Management System

Unified multi-service clinic platform featuring a **NestJS** backend (REST + WebSocket + Swagger + BullMQ + Telegram Bot + PDF generation) and an **Electron + React + TypeScript** desktop application with role-based panels (**Admin / Reception / Cashier / Doctor / Lab**). Default UI language: **Uzbek (Latin)** with `i18next` support for Russian and English.

## Project Structure
- `backend/` — NestJS API, Prisma ORM, PostgreSQL, Redis/BullMQ, MinIO S3, grammY Telegram bot, pdfmake PDF generator
- `desktop/` — Electron + React + Vite + TailwindCSS + TanStack Query + Zustand + `electron-builder`
- `deploy/` — Nginx HTTPS reverse proxy, daily DB backup/restore scripts, Ubuntu VPS deployment guide
- `docker-compose.yml` — Full production stack (`postgres`, `redis`, `minio`, `api`, `nginx`)

## Quick Start (Local Development)

### 1. Environment Variables
Copy `.env.example` to `.env` and fill in your credentials (`DATABASE_URL`, `REDIS_HOST`, `MINIO_*`, `JWT_*`, `ENCRYPTION_KEY`, `TELEGRAM_BOT_TOKEN`).

### 2. Backend
```bash
cd backend
npm install
npx prisma generate
npx prisma migrate dev
npm run prisma:seed
npm run start:dev
```
- Swagger API Docs: `http://localhost:3000/api/v1/docs`
- Default Seeded Accounts (password: `Clinic@2026!`):
  - `admin` (`SUPER_ADMIN`)
  - `reception` (`RECEPTIONIST`)
  - `cashier` (`CASHIER`)
  - `dr.umid`, `dr.malika`, `dr.jasur` (`DOCTOR`)
  - `lab1` (`LAB_TECH`)

### 3. Desktop App (Vite / Electron)
```bash
cd desktop
npm install
npm run dev          # Web/Vite preview at http://localhost:5173
npm run dev:electron # Launch inside Electron window
```

### 4. Build Windows Installer (`.exe`)
```bash
cd desktop
npm run build:electron
```
The NSIS installer (`Oltin Vodiy Klinika-Setup-1.0.0.exe`) is generated in `desktop/release/`.

## Testing
```bash
cd backend
npm test          # Unit tests (Crypto, RBAC, Patients, Lab, Billing, Referrals)
npm run test:e2e  # End-to-end API tests
```

# Oltin_vodiy
