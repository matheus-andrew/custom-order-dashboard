# Project Ledger

Project Ledger is a project-based cashflow and costing app for custom-order fashion businesses such as designers, tailors, kebaya studios, wedding dress studios, and ateliers.

It helps owners track each client project from quote and deposit through production expenses, final payment, delivery, and actual profit.

## Tech Stack

- Next.js
- TypeScript
- Supabase Auth
- Supabase Postgres with Row Level Security
- Vitest
- ESLint

## Getting Started

Install dependencies:

```powershell
npm install
```

Create a local environment file:

```powershell
Copy-Item .env.example .env
```

Fill in:

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
```

Run the development server:

```powershell
npm run dev
```

Open:

```text
http://127.0.0.1:3000
```

## Database Setup

Run the SQL migrations in `supabase/migrations` against your Supabase project.

The initial schema includes:

- profiles
- businesses
- business_members
- clients
- projects
- payments
- expenses
- plans
- subscriptions

The app expects Supabase email/password auth to be enabled. For local development, email confirmation can be disabled in Supabase Auth settings.

## Scripts

```powershell
npm run dev
npm run typecheck
npm run lint
npm test
```

## Notes

Do not commit `.env` or Supabase secret keys. Only the Supabase project URL and publishable key belong in local environment configuration.
