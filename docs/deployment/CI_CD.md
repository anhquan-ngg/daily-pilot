# CI/CD (GitHub Actions -> Vercel + Supabase)

Workflow: `.github/workflows/ci.yml`. Default branch: `master`.

| Event | Jobs |
| --- | --- |
| Pull request to `master` | `verify` -> `deploy-preview` (same-repo PRs only; comments the URL) |
| Push to `master` | `verify` -> `migrate` -> `deploy-production` |
| Manual (`workflow_dispatch`) | same as push, if run on `master` |

`migrate` runs before `deploy-production` so new code never meets an old schema. Migrations must stay backward compatible with the
previous release for the seconds between the two jobs (add columns before using them; drop in a later release).

## Required GitHub secrets (Settings -> Secrets and variables -> Actions)

| Secret | Where to get it |
| --- | --- |
| `VERCEL_TOKEN` | Vercel -> Account Settings -> Tokens |
| `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` | `.vercel/project.json` after `pnpm dlx vercel link` |
| `SUPABASE_ACCESS_TOKEN` | Supabase -> Account -> Access Tokens |
| `SUPABASE_PROJECT_ID` | The project reference (the `abcd...` part of `https://abcd....supabase.co`) |
| `SUPABASE_DB_PASSWORD` | The database password chosen when creating the project |

The app's `NEXT_PUBLIC_*` variables live in **Vercel** (Production and Preview), not in GitHub; `vercel pull` fetches them.

## Recommended protections

- Settings -> Environments -> `production` -> add yourself as **Required reviewer** so schema changes and deploys need a click.
- Settings -> Branches -> protect `master`: require the `Lint, typecheck, test, build` check.
- Disable Vercel's own Git auto-deploy (Project -> Settings -> Git -> *Ignored Build Step* = `exit 0`, or disconnect the repo) to avoid double deploys.

## Rollback

Vercel -> Deployments -> choose a previous deployment -> *Promote to Production*. Database migrations are not rolled back automatically;
write a new forward migration instead.
## Note: Supabase CLI targets local by default

CLI 3.x runs against the local Docker stack unless you pass `--remote`. The workflow therefore uses `supabase db push --remote` with `SUPABASE_YES=true` and pins the CLI to 3.5.0. Always pass `--remote` when pushing from your own machine.
