# StackTrace

> **Debug your knowledge, not your confidence.**

StackTrace is a prerequisite-diagnosis platform for Computer Science students. Instead of recommending more material on the topic you are stuck on, it walks the curriculum's prerequisite graph backwards, quizzes you on each concept, and reports the deepest weak foundation as the most likely root cause, with a learning path to fix it.

## Contents
1. [Overview](#1-overview) · 2. [Problem](#2-problem-statement) · 3. [Solution](#3-solution) · 4. [Features](#4-core-features) · 5. [Screenshots](#5-screenshots) · 6. [Architecture](#6-architecture) · 7. [Stack](#7-technology-stack) · 8. [Folders](#8-folder-structure) · 9. [Prerequisites](#9-prerequisites) · 10. [Install](#10-local-installation) · 11. [Env vars](#11-environment-variables) · 12. [Supabase](#12-supabase-setup) · 13. [Schema](#13-database-schema) · 14. [Auth](#14-authentication-setup) · 15. [Run](#15-running-locally) · 16. [Tests](#16-running-tests) · 17. [Build](#17-production-build) · 18. [GitHub](#18-github) · 19. [Vercel](#19-vercel-deployment) · 20. [PWA](#20-pwa) · 21. [Troubleshooting](#21-troubleshooting) · 22. [Security](#22-security-considerations) · 23. [Status](#23-implementation-status-and-limitations) · 24. [Future](#24-future-enhancements) · 25. [Contributing](#25-contributing) · 26. [License](#26-license) · 27. [Viva notes](#27-viva-cheat-sheet)

---

## 1. Overview
A React + TypeScript single-page app backed by Supabase (Postgres, Auth, Row Level Security). The curriculum is a **directed acyclic graph (DAG)**: nodes are concepts, edges point from a prerequisite to the concept that needs it. The first release covers **Data Structures** (17 concepts, 22 prerequisite edges, 51 original questions). It is an MVP, not a full B.Tech syllabus.

## 2. Problem statement
Computer Science is cumulative. A student who struggles with AVL Trees may really be missing Pointers. Existing platforms deliver content for the topic you name; they do not investigate *why* it is hard.

## 3. Solution
```
AVL Trees → BST → Binary Trees → Trees → Linked Lists → Pointers
```
1. Student picks a target concept.
2. Engine quizzes the target (3 questions by default).
3. Mastery ≥ threshold (0.7) → that branch stops. Below → its prerequisites are queued.
4. Weak concepts whose own prerequisites are all fine are reported as **root-cause candidates**.
5. A topologically sorted, minimal learning path is generated and saved.

Results are **evidence-based estimates**, never guaranteed causal facts. The UI says so.

## 4. Core features
- Backward diagnostic engine (BFS, visited tracking, shared-prerequisite handling, cycle detection)
- Root-cause reveal with dependency chain (red root, green passed, amber shaky)
- Learning path (Kahn's algorithm) with objectives, resources, progress checkboxes
- Interactive knowledge heatmap (React Flow): zoom, pan, search, semester/subject filter, node details, learning-path highlight
- Dashboard, history, and four analytics charts built only from saved records, with empty states
- Supabase email/password auth, onboarding, profile, password change, protected routes
- Server-side answer grading and mastery computation (the browser cannot submit mastery values)
- Installable PWA with update prompt, offline banner, light/dark theme

## 5. Screenshots
Replace these placeholders with your own captures (`docs/screenshots/`):

| Landing | Root-cause reveal | Knowledge map |
|---|---|---|
| `docs/screenshots/landing.png` | `docs/screenshots/report.png` | `docs/screenshots/map.png` |

## 6. Architecture
```mermaid
flowchart LR
  subgraph Browser["Browser (Vercel static hosting + PWA)"]
    UI[React pages] --> Hooks[TanStack Query hooks]
    Hooks --> Repo[Repository interface]
    UI --> Engine[Diagnostic engine<br/>pure TypeScript]
    Engine --> DAG[Graph algorithms<br/>BFS, cycle detection, Kahn]
  end
  Repo -->|anon key + user JWT| SB[(Supabase)]
  subgraph SB[Supabase]
    Auth[Auth] --- PG[(Postgres + RLS)]
    PG --- RPC[SQL functions:<br/>start_session, submit_answer,<br/>record_concept_mastery, complete_session]
  end
```
**Key decisions**
- **No always-on backend.** Graph algorithms are TypeScript and run in the browser; Supabase provides auth, storage and trusted logic. This deploys cleanly on Vercel. No Python server is claimed or required.
- **Engine is pure and replayable.** `createSession → recordAnswer* → buildResult` has no I/O, so it is unit-tested and a session can be rebuilt from saved answers (this is how "resume" works).
- **Trust boundary in SQL.** Students can *read* their own rows but cannot insert answers or mastery directly. `submit_answer` grades on the server, `record_concept_mastery` recomputes mastery from verified answers, and `complete_session` rejects root causes the session did not measure as weak.
- **Repository abstraction.** `src/lib/data` has a Supabase implementation and a localStorage demo implementation, chosen by whether env vars exist.

## 7. Technology stack
React 18, TypeScript, Vite, Tailwind CSS, Framer Motion, React Router, TanStack Query, React Hook Form + Zod, React Flow, Recharts, Supabase JS, vite-plugin-pwa, Vitest + Testing Library.
Not used: shadcn/ui (the small set of primitives in `src/components/ui/primitives.tsx` covers the needs without the extra dependency).

## 8. Folder structure
```
stacktrace/
├─ data/curriculum.json            # single source of truth: concepts, edges, questions
├─ scripts/generate-seed.mjs       # curriculum.json → supabase/seed.sql
├─ supabase/
│  ├─ migrations/0001_schema.sql   # tables, indexes, RLS, functions
│  ├─ seed.sql                     # generated
│  └─ tests/rls_checks.sql         # manual security checks
├─ public/                         # manifest, icons
├─ src/
│  ├─ lib/graph/dag.ts             # DAG, cycle detection, topological sort
│  ├─ lib/diagnostic/engine.ts     # diagnostic state machine + result builder
│  ├─ lib/data/                    # Repository types, Supabase + demo implementations
│  ├─ lib/analytics.ts             # chart data from stored records
│  ├─ context/                     # Auth, Theme, Toast
│  ├─ components/                  # layout, ui, graph, diagnostic
│  ├─ pages/                       # route components
│  └─ hooks/
└─ vercel.json, vite.config.ts, tailwind.config.ts
```

## 9. Prerequisites
- Node.js **20 or newer** (https://nodejs.org → LTS), check with `node -v`
- Git (`git --version`)
- A free Supabase account (https://supabase.com) and GitHub and Vercel accounts for deployment

## 10. Local installation
```bash
git clone <your-repo-url> stacktrace
cd stacktrace
npm install
```

## 11. Environment variables
```bash
cp .env.example .env.local
```
| Variable | Value |
|---|---|
| `VITE_SUPABASE_URL` | Supabase → **Project Settings → API → Project URL** |
| `VITE_SUPABASE_ANON_KEY` | Same page → **Project API keys → anon / public** (or the publishable key) |

**Never** put the `service_role` key in a `VITE_*` variable; Vite embeds those in the public bundle. If both variables are missing, the app runs in **demo mode** (data stays in your browser, not secure, not shared) so you can explore before setting up Supabase. A banner makes this visible.

## 12. Supabase setup
1. https://supabase.com/dashboard → **New project** → name `stacktrace`, set a database password, pick a region → **Create**. Wait about 2 minutes.
2. **SQL Editor** (left sidebar) → **New query**. Paste the full contents of `supabase/migrations/0001_schema.sql` → **Run**. Expect "Success. No rows returned".
3. Generate and load seed data:
   ```bash
   npm run seed:sql
   ```
   SQL Editor → **New query** → paste `supabase/seed.sql` → **Run**. It is idempotent: safe to re-run after editing `data/curriculum.json`.
4. Verify: **Table Editor** → `concepts` shows 17 rows, `questions` 51 rows.
5. **Project Settings → API**: copy the Project URL and anon key into `.env.local`.

### 13. Database schema
| Table | Purpose |
|---|---|
| `profiles` | one per user (auto-created by trigger on sign-up); role is student/instructor/admin |
| `subjects`, `concepts`, `concept_prerequisites` | the curriculum DAG |
| `questions` | MCQs with 4 options, correct index, explanation, difficulty, `is_active` |
| `questions_public` (view) | questions **without** answers, what students can read |
| `learning_resources` | links per concept |
| `diagnostic_sessions`, `diagnostic_answers` | a run and its server-graded answers (unique per session+question) |
| `mastery_records` | latest mastery per user+concept |
| `mastery_history` | per session+concept, powers progression charts |
| `learning_paths`, `learning_path_items` | ordered path and completion state |

Mastery formula (identical in `engine.ts` and SQL): `(Σ weight of correct + 0.5) / (Σ weight + 1)` where weight = difficulty 1–5. The `+0.5 / +1` prior stops 3 answers from ever yielding 0% or 100%. With equal difficulty: 3/3 → 0.875, 2/3 → 0.625, 0/3 → 0.125. Status: ≥ threshold mastered, ≥ 0.5 shaky, else gap.

**Making yourself an admin** (only needed to edit curriculum from the app; the dashboard SQL editor works without it): SQL Editor → `update public.profiles set role = 'admin' where id = (select id from auth.users where email = 'you@example.com');`

## 14. Authentication setup
1. Supabase → **Authentication → Providers** → ensure **Email** is enabled.
2. **Authentication → Sign In / Providers → Email**: keep **Confirm email** on for production. For quick local testing you may turn it off.
3. **Authentication → URL Configuration**:
   - **Site URL**: `http://localhost:5173` for development, your Vercel URL in production.
   - **Redirect URLs**: add `http://localhost:5173/**` and `https://YOUR-APP.vercel.app/**`.
4. Password reset links return to `/settings`, where the signed-in recovery session can set a new password.

## 15. Running locally
```bash
npm run dev          # http://localhost:5173
```

## 16. Running tests
```bash
npm test             # 46 tests: graph, engine, analytics, components, auth flow
npm run typecheck
```
Database security checks are in `supabase/tests/rls_checks.sql`. Run them only against a **scratch** database (see the header comment there).

## 17. Production build
```bash
npm run build        # typechecks, then builds to dist/ and generates sw.js
npm run preview      # serve the build at http://localhost:4173 to test the PWA
```

## 18. GitHub
```bash
git init
git add .
git commit -m "Initial StackTrace"
git branch -M main
git remote add origin https://github.com/YOUR-USER/stacktrace.git
git push -u origin main
```
Create the empty repo first at https://github.com/new (no README/.gitignore). `.gitignore` already excludes `.env*` (except `.env.example`) and `node_modules`.

## 19. Vercel deployment
1. https://vercel.com/new → **Import Git Repository** → pick `stacktrace`.
2. Framework preset: **Vite**. Build command `npm run build`. Output directory `dist`.
3. **Environment Variables**: add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (Production, Preview, Development) → **Deploy**.
4. Copy the production URL (e.g. `https://stacktrace-xyz.vercel.app`). Optional custom domain: **Project → Settings → Domains**.
5. Back in Supabase **Authentication → URL Configuration**: set **Site URL** to the Vercel URL and add `https://YOUR-APP.vercel.app/**` to Redirect URLs.
6. Verify: register → confirm email → onboarding → run a diagnosis → open the knowledge map → check **Table Editor** shows your rows (and only yours through the app).

`vercel.json` rewrites unknown paths to `index.html` (SPA routing) and keeps `sw.js` uncached so updates ship.

## 20. PWA
- Manifest at `/manifest.webmanifest`, custom icons (192, 512, maskable), service worker generated by Workbox.
- **Install**: Chrome/Edge desktop → install icon in the address bar, or the in-app **Install app** button. Android Chrome → menu → *Install app*. iOS Safari → Share → *Add to Home Screen*.
- **Updates**: when a new version is deployed, a toast with an **Update** button appears.
- **Works offline:** the app shell loads from cache; an offline banner appears.
- **Requires internet:** signing in, diagnostics, progress, the knowledge map data, history. Supabase traffic is `NetworkOnly`, so private student records are never stored in caches. Offline diagnosis is **not** implemented.

## 21. Troubleshooting
| Symptom | Fix |
|---|---|
| Orange "Demo mode" banner | `.env.local` missing or still has the placeholder URL; restart `npm run dev` after editing |
| "permission denied" errors | Migration not fully run; re-run `0001_schema.sql` on a fresh project |
| No concepts / empty pickers | Run `supabase/seed.sql` |
| Confirmation email link goes to the wrong site | Fix **Site URL** and **Redirect URLs** (section 14) |
| Page 404 on refresh in production | Ensure `vercel.json` is committed |
| Old version after deploy | Accept the **Update** toast, or hard refresh once |
| Build error about `@types/node` | `npm install` |

## 22. Security considerations
- Only the public anon key ships to the browser; RLS protects every table.
- Students cannot read answer keys (`questions` has no student policy; `questions_public` omits them).
- No direct student writes to answers, mastery, sessions or roles. The `role` column is excluded from update grants, so users cannot promote themselves.
- `submit_answer` is idempotent: resubmitting returns the stored result and cannot change a grade.
- `complete_session` only accepts root causes the session measured as weak.
- Inputs are validated with Zod on the client **and** with CHECK constraints in the database.
- **Demo mode is not secure.** It exists for local exploration only.

## 23. Implementation status and limitations
**Verified in this build**
- 46 automated tests pass; production build and typecheck pass.
- The SQL migration and seed were applied to a real PostgreSQL 16 instance (with a stub `auth` schema), and `supabase/tests/rls_checks.sql` confirmed: per-user isolation, blocked direct writes, blocked role escalation, hidden answer keys, idempotent grading, post-completion rejection, bogus root-cause rejection.
- A scripted browser run (demo mode) registered a user, onboarded, diagnosed AVL Trees with a known weak set, and got **Pointers** as the root cause with the chain Pointers → Linked Lists → Trees → Binary Trees → BST → AVL Trees, a 6-step saved path with working checkboxes, the 17-node map with search, and the history row. Mobile landing has no horizontal overflow.

**Not verified / not built**
- **Not tested against a live hosted Supabase project** (no credentials in the build environment). The Supabase repository code is typechecked and its SQL functions were exercised directly, but the full browser→Supabase path should be smoke-tested after you deploy (section 19 step 6).
- **Email flows** (confirmation, reset) depend on your Supabase email settings and were not exercised.
- **Instructor dashboard (`/instructor/dashboard`) is not built.** It was marked optional. The `role` column and policies are ready for it.
- **Install prompt and offline behaviour** were not tested on real devices.
- The question bank (51 questions, 3 per concept) is small. Original and reviewed for correctness, but it should be reviewed by an instructor before real use. With only 3 questions per concept, the engine asks all of them, so adaptivity is limited.
- Google Fonts are loaded from Google's CDN.
- The Dashboard "preview with sample data" toggle shows clearly labelled, unsaved sample values.

## 24. Future enhancements
Instructor dashboard · more subjects (DBMS, OS) · larger, adaptive question banks · Bayesian Knowledge Tracing · offline practice mode · admin UI for curriculum editing · richer resources.

## 25. Contributing
Fork → branch → `npm test && npm run build` must pass → PR. To add curriculum, edit `data/curriculum.json` (`prerequisites` use concept slugs; every question needs exactly 4 options and an answer index 0–3), run `npm run seed:sql`, and re-run the seed in Supabase. The engine tests will fail if you introduce a cycle.

## 26. License
MIT. Add a `LICENSE` file with your name before publishing.

## 27. Viva cheat sheet
- **Why a DAG?** Prerequisites have direction and no circular dependency; `findCycle` (3-colour DFS) rejects cycles when the graph is built.
- **Why BFS backwards?** Nearest prerequisites are checked first; `visited` ensures a shared prerequisite (e.g. Arrays for Stacks and Queues) is assessed once.
- **Where does Kahn's algorithm appear?** `topologicalSort` orders the learning path (in-degree counting; ties broken by id for determinism).
- **Root cause definition?** A weak concept with no weak/unassessable prerequisite. Multiple can exist; the UI features the deepest chain.
- **Why not trust the client?** Correctness and mastery are computed in SQL functions with `security definer`, and tables are read-only to students.
- **Limits?** Short quizzes give estimates; the graph is hand-curated; accuracy depends on question quality.
#   S T A C K _ T R A C E  
 