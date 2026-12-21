# Changelog

All notable changes to the HackX College Hackathon Platform are documented here.

## [2.1.0] - 2026-12-21
### Security & Reliability
- Enforced production startup guard on `BETTER_AUTH_SECRET` (minimum 32 characters) in `lib/betterAuth.ts`.
- Switched Better Auth rate limiting to Postgres database storage (`rate_limit` table) with Vercel IP header forwarding (`x-vercel-forwarded-for`, `x-forwarded-for`).
- Enabled Drizzle relational joins (`userRelations`, `sessionRelations`, `accountRelations`) for faster session queries.
- Added branded production OAuth error page at `/auth/error`.
- Removed hardcoded fallback Google OAuth Client ID from `lib/googleAuth.ts` and `GoogleSignInButton.tsx`.
- Synced `.env.example` with current Neon Postgres and Better Auth variables.

### Developer Experience & SEO
- Added `typecheck` and `test` scripts to `package.json` and a GitHub Actions CI workflow (`.github/workflows/ci.yml`).
- Removed unused Neon helper packages (`@neon/config`, `@neon/env`, `@neondatabase/serverless`).
- Migrated static `public/sitemap.xml` and `public/robots.txt` to dynamic `app/sitemap.ts` and `app/robots.ts` including `/certificate` and `/tracks/[slug]`, and added `noindex` metadata to `/certificates-admin` and `/auth/error`.

### Features
- Added Better Auth active session audit viewer in `/admin/security`.
- Added unified participant dashboard at `/me` (registration pass, payment status, and certificates).
- Added optional per-track team capacity caps (`maxTeams`) and event waitlist support.
- Added one-click 24h / 1h event reminder email dispatch in `/admin/emails`.
- Added public post-judging leaderboard & winners page at `/results` (admin-configurable).
- Added lightweight service worker (`public/sw.js`) for offline QR ticket caching at `/register/success/[teamId]`.

## [2.0.0] - 2026-12-19
- Dark Architectural Studio UI with 3D `HeroBadge3D` and white `ParticleCloak`.
- Certificate Generator & 128-bit QR Verification Studio (`/certificate`, `/verify/[certId]`, `/certificates-admin`, `/organizer/certificates`).
- Extra certificate participant fields (college, team, track, department, year).
- Multi-field registration desk search (Team ID, name, email, mobile).
- Better Auth + `@better-auth/infra` Dash integration and Umami analytics.

## [1.0.0] - 2026-11-17
- Initial release: multi-step Free/Paid UPI registration wizard, QR ticket check-in, Organizer RBAC portal, Admin CMS with 2FA TOTP, and Gmail SMTP email engine.
