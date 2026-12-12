# Production operations

## Database migrations

- Add a new `supabase/migrations/NNNN_description.sql` file for every schema change. Never edit or renumber a migration that may have been applied; the CI check rejects modifications and deletions relative to the PR base.
- Run `npm run check:migrations` locally. Review the SQL and test it on a disposable Supabase project before production.
- Configure a protected GitHub environment named `supabase-production` and add `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD`, and `SUPABASE_PROJECT_REF` as environment secrets.
- After review and a database backup, dispatch **Apply Supabase migrations** from the intended default-branch commit. It links the project, prints a dry run, and applies pending migrations. The action is manual because a migration can change production data.
- Seed curriculum separately when curriculum content changes: run `npm run seed:sql`, inspect `supabase/seed.sql`, and apply it to the intended project.

### Rollback

Supabase migration history is forward-only. Do not edit an applied migration or run `db reset` against production. If a migration causes an issue:

1. Stop further deploys and take a database backup before making changes.
2. Prefer a new numbered migration that restores the prior behavior or safely repairs the affected data. For destructive data changes, restore from the backup only after assessing the recovery point and user impact.
3. If an application release must be rolled back, redeploy the prior frontend only when it is compatible with the current schema. A schema rollback is a separate, reviewed forward migration.
4. Record the incident, repair migration, and any manual recovery steps before reopening deploys.

## Account deletion

Deploy `supabase/functions/delete-account` with the Supabase CLI and configure the function's server-side `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` secrets in Supabase. The service-role key belongs only in the Edge Function environment; never put it in a `VITE_*` variable or browser bundle. The function authenticates the caller's bearer token and deletes only that caller's Auth user. The database's cascading foreign keys remove associated StackTrace rows.

## Authentication limits

Supabase Auth applies server-side rate limits to sign-in and sign-up endpoints. Keep the project's Auth rate limits enabled and set them in **Authentication → Rate Limits** to fit the deployment; do not rely on client-side throttling. Migration `0007_sensitive_action_limits.sql` also limits each authenticated user to 60 newly accepted diagnostic answers per minute. Existing idempotent answer retries do not consume that limit.

## Optional monitoring

Monitoring is disabled by default. To enable it, set `VITE_SENTRY_DSN` and/or `VITE_PLAUSIBLE_DOMAIN` in the frontend build environment. `VITE_PLAUSIBLE_SCRIPT_URL` can point at a self-hosted Plausible script; otherwise the hosted Plausible script is used. These values are public build configuration, not secrets.

Before Sentry events are sent, StackTrace strips user identity, request headers, cookies, request bodies and query strings, redacts diagnostic route IDs, and removes breadcrumbs. Plausible receives only registration, first diagnosis, second diagnosis and return-within-seven-days event names. No account identifiers, answers, concept names or report content are attached. Funnel counters use local browser storage, are not linked to an account, and are cleared on account deletion. Verify the deployed configuration and update the privacy notice if provider behavior or event scope changes.

## Before public launch

- Add the Supabase project secrets and apply all numbered migrations, including the generated curriculum seed.
- Deploy and verify the account-deletion Edge Function.
- Review the privacy notice and terms for the operator's jurisdiction and actual Supabase hosting/retention configuration.
- Configure optional Sentry/Plausible monitoring only after reviewing provider privacy and data-processing terms; keep the related environment variables blank to leave it disabled.
- Smoke-test sign-up, confirmation email, password reset, deletion, and RLS against a live Supabase project and on target mobile devices.
