# Backup and restore

Supabase Free has **no managed backups**. You are responsible for exporting your data.

## Backups

- **In-app:** Settings -> *Export all data (JSON)* and *Export transactions (CSV)*. Run monthly and store the files somewhere you control.
- **Database dump** (full fidelity, needs the connection string from Supabase -> Project settings -> Database):
  ```bash
  pnpm exec supabase db dump --db-url "$DATABASE_URL" -f backup-schema.sql
  pnpm exec supabase db dump --db-url "$DATABASE_URL" --data-only -f backup-data.sql
  ```
  Keep dumps private: they contain personal financial data.

## Restore

1. Create a new project and push migrations: `pnpm exec supabase db push --remote`.
2. Add your email to `allowed_emails`, sign in once (creates your profile), then load the data dump with `psql`.
   If user ids differ, restore into a fresh project and sign in with the same Google account before importing so ids can be remapped.
3. Verify balances: compare wallet balances to the previous export.

## Drill

Test a restore into a throwaway project at least once before you depend on it. JSON export is a convenience copy, not a restore format:
there is no import feature yet.