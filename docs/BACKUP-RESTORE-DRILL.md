# HackX Backup & Restore Drill Runbook

This runbook documents how to take pre-event and live-event backups, verify data integrity, and execute a safe Neon Postgres restore drill without risking production data.

## 1. One-Click Application Snapshots (Super Admin)

From **`/admin`** -> **System Health & Backups**:
1. Click **Full Backup (JSON)** (`GET /api/admin/backup/export?format=json`) to download a complete, sanitized snapshot of the active edition:
   - Event branding, public settings, tracks, schedule, prizes, sponsors, FAQs, certificate config
   - All teams, members, payment statuses, check-in records, and table assignments
   - Meal/swag distribution redemptions and mentor help tickets
   - Project submissions, judges (passwords/tokens redacted), judge scores, certificates, reviews, waitlist, teammate posts, and announcements
2. Click **Teams CSV** (`GET /api/admin/backup/export?format=csv`) for a formula-injection-safe spreadsheet ready for offline desk contingency.

> Note: Application JSON backups intentionally omit admin password hashes, TOTP secrets, judge token hashes, and SMTP credentials. For full database point-in-time recovery, always use Neon Branching below.

## 2. Neon Postgres Point-in-Time Backup (Before Migrations or Live Event)

1. Open the **Neon Console** -> your HackX project -> **Branches**.
2. Click **Create Branch** -> Parent: `main` (production) -> Name: `backup-YYYYMMDD-pre-event`.
3. Never run migrations or destructive tests directly on `main` without first creating this branch.

## 3. Restore Drill Procedure (Run on a Staging/Preview Branch)

Execute this 10-minute drill at least 24 hours before the hackathon:

1. **Create an isolated drill branch** in Neon from `main` (for example `drill-restore-YYYYMMDD`).
2. **Verify schema & row counts** in the Neon SQL Editor against `drill-restore-YYYYMMDD`:
   ```sql
   SELECT 'teams' AS tbl, count(*) FROM teams
   UNION ALL SELECT 'team_members', count(*) FROM team_members
   UNION ALL SELECT 'certificates', count(*) FROM certificates
   UNION ALL SELECT 'judge_scores', count(*) FROM judge_scores;
   ```
3. **Simulate a recovery point** using Neon's **Restore** (Time Travel / Instant Restore) feature on the drill branch (not `main`) to a timestamp 15 minutes earlier, and re-run the row-count query to confirm point-in-time recovery works.
4. **Point a Vercel Preview deployment** at the drill branch's `DATABASE_URL` and run the automated Playwright suite against it:
   ```bash
   E2E_BASE_URL="https://<your-preview-url>.vercel.app" pnpm run e2e
   ```
5. **Confirm green checks** on `/api/public/site`, `/register`, `/checkin`, `/judge/login`, and `/admin/login`, then delete the temporary `drill-restore-*` branch.

## 4. Live-Event Contingency Checklist

- Download a **Teams CSV** and **Full Backup (JSON)** from `/admin` 30 minutes before desk check-in opens and again right after submissions close.
- Confirm the **System Health & Backups** card on `/admin` shows:
  - Postgres: `Connected`
  - SMTP Pool: usable senders > 0 and sufficient 24h quota
  - Form Mirror: `Active` (optional secondary reference sheet)
  - Ops Alerts: `DISCORD` or `SLACK` (optional live ops alerts)
