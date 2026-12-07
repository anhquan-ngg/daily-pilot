# Free-tier limitations

Verified on 2026-12-07 from <https://supabase.com/pricing> and <https://vercel.com/docs/plans/hobby>.
Limits change; re-check before relying on them. **No uptime, backup or scheduling guarantee applies to free plans.**

## Supabase Free

| Item | Limit | Impact on DailyPilot |
| --- | --- | --- |
| Inactivity | Project **paused after 1 week of inactivity** | First request after a pause fails until you restore it in the dashboard. Open the app weekly or schedule a keep-alive (Phase 6). |
| Active projects | 2 per account | One is enough. |
| Database | 500 MB | Years of personal data; monitor with the dashboard. |
| Egress | 5 GB / month | Dashboards use SQL aggregation, so payloads stay small. |
| Monthly active users | 50,000 | Not a constraint. |
| Backups | Daily backups and PITR are **paid** features | Free plans have no managed backup: follow [BACKUP_AND_RESTORE](./deployment/BACKUP_AND_RESTORE.md). |
| Support | Community only | |

## Vercel Hobby

| Item | Limit |
| --- | --- |
| Function invocations | 1,000,000 / month |
| Active CPU | 4 CPU-hours / month |
| Fast data transfer | 100 GB / month |
| Function max duration | 300 s |
| Overage | Features pause until the 30-day window passes; no automatic charge |
| Use | Hobby is intended for personal use; not verified in detail - read Vercel's current fair-use terms before any commercial use |

## Failure modes and what the app does

- **Supabase paused or unreachable:** pages hit the error boundary ("Something went wrong"); no data is lost.
- **Scheduled jobs (Phase 6):** must be idempotent; a missed run is caught up on the next run.
- **Quota exhausted:** exports (`/settings`) let you take your data elsewhere.

## Services that need a billing decision

Nothing in the current build enables paid resources. Do **not** enable PITR, custom domains, log drains, branching or compute
upgrades without an explicit decision.