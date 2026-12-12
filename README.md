# StackTrace

> Debug your knowledge, not your confidence.

StackTrace is a prerequisite-diagnosis platform for Computer Science students. It works backward through a curriculum graph, asks short adaptive questions, estimates where a foundation may be missing, and builds an ordered learning path.

**Current scope:** Data Structures, DBMS and Operating Systems; 47 concepts and 376 original questions (8 per concept). Results are estimates from quiz evidence, not guaranteed causal facts.

## Screenshots

| Landing and interactive walkthrough | Diagnosis report | Knowledge map |
|---|---|---|
| ![StackTrace landing page](docs/screenshots/landing.png) | ![StackTrace diagnosis report](docs/screenshots/report.png) | ![StackTrace knowledge map](docs/screenshots/map.png) |

## Features

- Adaptive diagnosis with server-side answer grading, idempotent submissions, session recovery and evidence confidence labels.
- Root-cause report, learning path, re-tests, mastery history, spaced reviews and shareable read-only reports.
- Keyboard-accessible curriculum map with Data Structures, DBMS and Operating Systems filters.
- Student onboarding, instructor classes and an admin curriculum editor.
- Local demo mode when Supabase is not configured. Demo data remains in browser storage and is not secure or shared.
- Installable PWA shell, offline notice, light/dark themes and self-hosted fonts.
- Privacy and terms pages, user data export and account deletion.

## Technology

React 18, TypeScript, Vite, Tailwind CSS, TanStack Query, React Flow, Recharts, Supabase Auth/Postgres/RLS, vite-plugin-pwa, Vitest, Testing Library and Playwright.

## Run locally

Requirements: Node.js 22+ and npm (the Lighthouse development tool requires Node 22.19+).

```powershell
npm ci
Copy-Item .env.example .env.local
npm run dev
```

Set these optional `.env.local` values to use a Supabase project:

| Variable | Value |
|---|---|
| `VITE_SUPABASE_URL` | Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | Public anon/publishable key |
| `VITE_SENTRY_DSN` | Optional Sentry error reporting; unset disables it |
| `VITE_PLAUSIBLE_DOMAIN` | Optional Plausible analytics; unset disables it |
| `VITE_PLAUSIBLE_SCRIPT_URL` | Optional self-hosted Plausible script URL |

If either value is missing or invalid, StackTrace uses demo mode and shows a notice. Never put a service-role key in a `VITE_*` variable; Vite exposes those values to browsers.

## Supabase setup

1. Create a Supabase project and configure Email authentication and redirect URLs for localhost and the deployed app.
2. Apply the numbered files under `supabase/migrations/` in order, or use the protected, manually dispatched workflow described in [production operations](docs/production-operations.md).
3. Generate and apply the curriculum seed:

   ```powershell
   npm run seed:sql
   ```

   Apply `supabase/seed.sql` in the Supabase SQL Editor. Re-running the generated seed is safe.
4. Put the project URL and public anon key in `.env.local`, then restart Vite.
5. To support account deletion, deploy `supabase/functions/delete-account` and verify the function's server-side Supabase configuration. The service-role key must remain in the Edge Function environment.

Never edit a migration that may already have been applied. Add the next numbered migration and run:

```powershell
npm run check:migrations
```

See [production operations](docs/production-operations.md) for rate limits, migration rollout and rollback procedure.

## Useful commands

```powershell
npm run typecheck
npm test
npm run test:e2e
npm run build
npm run preview
npm run seed:sql
npm run check:migrations
```

## Security and privacy

- The browser uses only the public anon key. RLS protects account rows; answer keys, grading and mastery calculations remain server-side.
- `submit_answer` is idempotent. Migration `0007` rate-limits newly accepted answers while allowing a retry of an already stored answer.
- Supabase Auth provides server-side sign-in rate limiting; keep the project limits enabled and appropriately configured.
- The PWA does not cache private student records. Demo mode is local-only and not secure.
- Students can export their profile, diagnoses, answers, mastery history, paths and review schedule from Settings. Account deletion removes the Auth user and associated StackTrace rows when the Edge Function is deployed.
- Optional Sentry reporting and Plausible analytics require explicit build-time configuration. Sentry omits user identity and request data; Plausible receives only four anonymous funnel event names, with no account IDs or diagnostic content. Local funnel counters are cleared on account deletion.
- Review the in-app `/privacy` notice and `/terms` page before public launch; they need operator/legal review for the actual deployment and jurisdiction.

## Verification status

**Verified locally**
- 80 unit/component tests pass.
- 2 Playwright smoke tests pass, including register → onboarding → diagnosis → report → path → history, keyboard map navigation and data export in demo mode.
- TypeScript check and production build pass.
- Migration numbering/immutability check passes.
- A local production Lighthouse run recorded performance 89, accessibility 100, best practices 100 and SEO 91 (LCP 3.7 s). Results vary by device and hosting; re-audit the deployed app.

**Still needs live/manual verification**
- Apply migrations and seed to a hosted Supabase project; run `supabase/tests/rls_checks.sql` and verify the account-deletion Edge Function against a disposable account.
- Exercise confirmation email, password reset, auth rate limits and account deletion with the production Supabase settings.
- Test install/update/offline behavior on actual iOS and Android devices.
- Have an instructor review the curriculum and question quality before relying on diagnosis results.
- Configure and verify Sentry/Plausible values only after reviewing their privacy terms and data-processing settings. Monitoring remains disabled when their environment variables are blank.
- Have the privacy notice and terms reviewed for the operating jurisdiction.

## Contributing

Keep changes focused, add tests for behavior changes, and run `npm test && npm run build`. Curriculum edits belong in `data/curriculum.json`; each concept should have at least eight four-option questions across difficulty levels 1–5. Regenerate `supabase/seed.sql` with `npm run seed:sql`.
