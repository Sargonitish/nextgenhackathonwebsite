# HackX - Full-Stack College Hackathon Website, Certificate Studio & Operations Engine

> A production-ready, reusable **College Hackathon Website, Registration Wizard, Paid UPI Verification Engine, Visual QR Studio, Offline Pass Wallet, Certificate Generator & QR Verification Studio, Live Judging Suite, Email Dispatcher & Operations Platform** built with **Next.js 15 (App Router)**, **React 19**, **TypeScript 5**, **Tailwind CSS**, **Neon Postgres (Drizzle ORM)**, **Cloudinary**, **Sharp**, and **Gmail SMTP**.

[![Next.js 15](https://img.shields.io/badge/Next.js-15.5-black?style=for-the-badge&logo=next.js)](https://nextjs.org/)
[![React 19](https://img.shields.io/badge/React-19.2-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)](https://react.dev/)
[![TypeScript 5](https://img.shields.io/badge/TypeScript-5.7-blue?style=for-the-badge&logo=typescript)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind-3.4-38B2AC?style=for-the-badge&logo=tailwind-css)](https://tailwindcss.com/)
[![Neon Postgres](https://img.shields.io/badge/Neon-Postgres_+_Drizzle_ORM-00E599?style=for-the-badge&logo=postgresql)](https://neon.tech/)
[![Edge JWT](https://img.shields.io/badge/Auth-Better_Auth_+_Jose_2FA-red?style=for-the-badge)](https://www.better-auth.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg?style=for-the-badge)](https://opensource.org/licenses/MIT)

**Live Production Deployment**: [https://marvelzhack.vercel.app](https://marvelzhack.vercel.app) | **Interactive Organizer Demo**: [https://marvelzhack.vercel.app/demo](https://marvelzhack.vercel.app/demo) | **Sample Certificate**: [https://marvelzhack.vercel.app/certificate?demo=1](https://marvelzhack.vercel.app/certificate?demo=1) | **Complete PDF Manual**: [docs/HackX-v2.4.0-Operations-Manual.pdf](docs/HackX-v2.4.0-Operations-Manual.pdf) | **Backup & Restore Drill**: [docs/BACKUP-RESTORE-DRILL.md](docs/BACKUP-RESTORE-DRILL.md)

---

## Table of Contents

- [Overview & Design System](#overview--design-system)
- [System Architecture](#system-architecture)
- [Core Workflows](#core-workflows)
  - [1. Multi-Step Registration & Paid UPI Verification](#1-multi-step-registration--paid-upi-verification)
  - [2. Certificate Generator, QR Verification & Chunked Dispatch](#2-certificate-generator-qr-verification--chunked-dispatch)
  - [3. Desk Check-In & Payment Gate](#3-desk-check-in--payment-gate)
  - [4. Organizer Roles & Granular RBAC](#4-organizer-roles--granular-rbac)
  - [5. Admin-Controlled Gmail SMTP Email System](#5-admin-controlled-gmail-smtp-email-system)
- [Page-by-Page Guide](#page-by-page-guide)
- [Role-Based Access Control (RBAC) Matrix](#role-based-access-control-rbac-matrix)
- [Project Structure](#project-structure)
- [Step-by-Step Public Setup Guide (Local)](#step-by-step-public-setup-guide-local)
  - [1. Prerequisites](#1-prerequisites)
  - [2. Clone & Install](#2-clone--install)
  - [3. Create Free Cloud Accounts & Keys](#3-create-free-cloud-accounts--keys)
  - [4. Configure `.env.local`](#4-configure-envlocal)
  - [5. Push Drizzle Schema, Seed Demo Data & Start Locally](#5-push-drizzle-schema-seed-demo-data--start-locally)
  - [6. First-Time Admin Enrollment (`/admin/setup`)](#6-first-time-admin-enrollment-adminsetup)
- [Zero-Cost Production Deployment (Vercel)](#zero-cost-production-deployment-vercel)
- [License & Author](#license--author)

---

## Overview & Design System

HackX (`v2.6.x`) replaces disconnected Google Forms, manual spreadsheets, and ad-hoc ticket/certificate tools with one cohesive serverless platform covering pre-event conversion, live 24-hour venue operations, judging, voting, and post-event verification:

- **Dark Architectural Studio UI (`#0A0B0F` + `#12141C` + `#F5F5F7` + `#EA580C`) & Apple-HIG Portals**:
  - Unified dark studio palette across public routes with `Bricolage Grotesque` / `Space Grotesk` display typography, `Inter` body text, and `JetBrains Mono` reserved for technical codes (Team ID, UTR, UPI ID), paired with clean, high-clarity Apple-HIG redesigned Super Admin (`/admin/*`) and Organizer (`/organizer/*`) operational consoles.
  - **Public Homepage (`/`)**: Interactive **3D Floating Metallic Builder Pass (`HeroBadge3D`)** with pure CSS 3D transforms, pointer tilt, and reduced-motion / coarse-pointer fallbacks, layered over a white **Particle Cloak** canvas background (`ParticleCloak`, static on touch devices).
  - **Unified IST Event Status (`lib/eventStatus.ts`)**: Single source of truth driving the header ticker, hero logistics (`Asia/Kolkata` IST), 3D badge status, and `/live` stage timer so status labels never contradict each other.
  - **Tracks & Empty-Track Fallback (`/tracks/[slug]`)**: Every homepage track card routes directly to its track spec page (backed by `React.cache()` and SQL `GROUP BY`), displaying either published problem statements & judging criteria or a clear `"Problem statements release on [IST date]"` notice.
- **Visual QR Branding Studio (`/admin/branding`, `lib/visualQr.ts`, `lib/visualQrServer.ts`)**:
  - Clean-room isomorphic Visual QR engine powering participant ticket QR passes on the website and matching server-side `sharp` PNG `cid:ticket-qr` email attachments.
  - Supports custom module/eye styles, colors, full-canvas **Custom Artwork Mode** (Zoom, Pan, Brightness, Contrast, Saturation, Opacity), draggable **Ellipse / Rectangle Subject Masking**, adaptive micro-dots & scan protection, **Card / Stamp Mode**, 1x-8x PNG export, and real-time browser QR decode verification.
- **Apple-HIG Split-Studio Team Registration (`/register`)**:
  - **Better Auth Google OAuth** (`better-auth` + `@better-auth/infra` Dash) with durable PostgreSQL sessions, Drizzle relational joins, Postgres-backed rate limiting (`rate_limit` table), trusted Vercel proxy IP extraction (`getTrustedClientIp` across all public routes), and a branded `/auth/error` recovery page (with automatic Google Identity Services fallback when `GOOGLE_CLIENT_SECRET` is omitted).
  - **Live Builder Pass Preview (`PassPreview`) & Draft Autosave**: Assembles your team's pass live as you type (event name, team name, track, dynamic entry fee, roster initial avatars, SVG step progress ring) with sticky pointer tilt on desktop, a compact expandable chip on mobile, and `sessionStorage` draft autosave (cleared automatically on sign-out).
  - **Accessible Choice Controls**: Replaces native `<select>` dropdowns with ARIA `radiogroup` **Track Cards** (`TrackPicker`, with optional per-track `maxTeams` capacity caps) and a 5-option **Year Segmented Control** (`YearSegmented`), plus collapsible `MemberCard`s, sticky safe-area mobile action bar, and Zod v4-compatible `zodSafeResolver`.
  - **2 steps (Free Mode)** or **3 steps (Paid Mode)**: Adds **Registration Fee & UPI Payment** with a centered scannable QR code, copyable UPI ID, mobile `upi://pay` deep-link button, UTR validation, and authenticated Cloudinary receipt upload with local thumbnail preview (magic-byte checked, max 3 MB).
- **Unified Participant Hub (`/me`), True Offline QR Pass Wallet (`/offline`, `/register/success/[teamId]`) & Recovery (`/find-registration`)**:
  - **`/me`**: Single signed-in dashboard showing active registration, payment verification status, **"Show at Desk" Offline QR Modal**, team roster with **Self-Serve Leader Roster Edits** (pre-check-in and pre-deadline), **Meal & Kit Passes**, **Mentor / Table Help Queue** requests, project submission shortcut, QR ticket link, and all issued certificates (including winner `awardLabel` badges).
  - **True Offline QR Pass Wallet (`/offline` & `lib/offlinePassCache.ts`)**: Caches the signed-in team's pass locally and via Service Worker (`public/sw.js`) so `/offline` and `/register/success/[teamId]` render scannable QR tickets even with zero venue signal, and clears automatically on every sign-out path for shared-device safety.
  - **Priority Waitlist (`/waitlist` & `/admin/waitlist`)**: Automatically activates when `maxTeams` is reached; Super Admins promote waitlisted teams with a 24-hour `/register?invite=...` link and automatic email invite.
  - **Teammate Finder Board (`/find-team`)**: Google-verified skill & track matching board (`Looking for Team` / `Looking for Member`) that auto-hides once registration closes and never leaks raw Google emails.
  - **Signed Android TWA APK (`android-app/`)**: Release-ready Android Trusted Web Activity wrapper alongside the offline-capable PWA.
- **Project Submission Portal (`/submit`), Public Showcase & People's Choice Voting (`/projects`) & Live QR Judging (`/judge`, `/judging-admin`)**:
  - **Team Project Submissions (`/submit` & `/admin/submissions`)**: Server-enforced deadlines, `https://`-only link validation (GitHub repo, live demo, video, pitch deck, tech stack), CSV export, and toggleable public `/projects` showcase gallery.
  - **People's Choice Voting (`/api/public/projects/vote`, `/projects`, `/results`)**: Google-verified participants can cast and switch their vote on published showcase projects with live counts and a gallery-gated People's Choice Award spotlight on `/results`.
  - **Standalone Judging Admin Studio (`/judging-admin`) & Judge Portal (`/judge`)**: Dedicated full-width judging console for weighted rubric configuration, magic invite links, dedicated Judge Signup/Login (`/judge/signup`, `/judge/login` with email/password or Google), and organizer `judgeProjects` RBAC permission.
  - **Live QR Rubric Scoring**: Judges scan a team's QR pass or printable Table Tent QR (`/judge?team=...`) to immediately score criteria and save remarks; Super Admins click **Import Draft Standings from Judge Scores** in `/admin/results` to auto-populate `/results` and one-click **Tag & Email Winner Certificates** (`/api/admin/results/dispatch-certificates`).
- **Live Venue Operations (`/checkin`, `/organizer/help`, Bulk Table Auto-Assignment, Table Tents PDF & Executive Report PDF)**:
  - **Meal, Swag & Kit QR Checkpoints**: Switch `/checkin` between Gate Check-In and enabled meal/kit checkpoints (atomic anti-double-claim redemption), assign **Table / Bay #**, and toggle **Web Audio + Haptic Scan Feedback**, hardened with slow-network `fetchWithTimeout` and `NetworkStatusBanner`.
  - **Bulk Table Auto-Assignment & Printable Table Tent Cards PDF (`/admin/registrations`)**: Auto-assign sequential table/bay numbers across teams (`/api/admin/teams/assign-tables`), and export A4 foldable table tents (`jsPDF` + `qrcode`) with Team ID, Team Name, Track, Bay #, and Judge QR badge.
  - **Executive PDF Summary Report (`/admin`, `lib/executiveReportPdf.ts`)**: One-click post-event executive PDF report summarizing funnel metrics, check-in rates, top colleges, and track distribution.
  - **Scheduled Announcements (`/admin/announcements`)**: Supports `publish_at` and `expires_at` IST scheduling windows so announcements automatically appear and expire on `/`, `/live`, and `/me`.
  - **Mentor & Table Help Queue (`/organizer/help`)**: Live-refreshing queue with atomic **Claim & Walking Over** and **Mark Resolved** workflows.
  - **Discord / Slack Live Ops Webhook Mirror & Google Form Live Backup (`/admin/settings`)**: Background `after()` alerts (`teamRegistered`, `paymentSubmitted`, `helpTicketOpened`, `lowSmtpQuota`) with strict SSRF host validation, plus Google Form live backup and **Multi-Sender SMTP Failover** (`/admin/emails`).
  - **Organizer Funnel & College Analytics (`/admin`)**: Visualizes the 5-stage conversion funnel (`Registered -> Verified / Free -> Checked In -> Submitted -> Judged`), Top Participating Colleges, and Hourly Check-In Throughput (IST) using Recharts 3 and single-pass SQL `COUNT(*) FILTER` queries.
  - **Post-Hackathon Reviews (`/review` & `/admin/reviews`)**: Toggleable verified-participant feedback with consent-gated public review wall.
- **Certificate Generator & QR Verification (`/certificate`, `/verify/[certId]`, `/certificates-admin`)**:
  - **Public Certificate Portal (`/certificate`)**: Multi-edition selector, identity verification via **Google Sign-In** or **Email + Team ID** (Postgres rate-limited), built-in **Preview Sample Certificate** mode (`/certificate?demo=1`), live high-DPI Canvas preview (`CertificateCanvas`) with webfont loading, centered name auto-fit, winner `awardLabel` support, and optional extra participant fields (college/institution, team, track, department, year), plus **Download PNG** and aspect-matched **Download PDF** (`jsPDF`).
  - **Public QR Verification (`/verify/[certId]?token=...`)**: `force-dynamic` credential verification using 128-bit constant-time comparison (`CERT_VERIFY_SECRET` HMAC + persisted `verify_token`), supporting explicit revocation without leaking `teamCode` or `downloadCount` publicly.
  - **Standalone Certificate Admin Studio (`/certificates-admin`)**: Dedicated full-width SuperAdmin workspace (separate from the main `/admin` sidebar) for uploading PNG/JPG/WebP templates, interactive click-to-place Name, Extra Fields & QR coordinates, eligibility rules, editable `certificate-ready` email templates, chunked batch email dispatch (atomic `'sending'` claims), revocation/reinstatement, formula-safe CSV export, and audit logs.
- **Auditorium Projector HUD (`/live`) & Public Results (`/results`)**:
  - **`/live`**: Dynamic Server Component + `LiveStageClient` that hydrates `FlipCountdown` directly from server time on first paint (zero `"Stay tuned"` / `00:00:00` flash) and polls `/api/public/live-pulse` for live timer sync, check-in progress, Schedule Spotlight, and active announcements marquee.
  - **`/results`**: Post-judging official winners, awards, and gallery-gated People's Choice Award leaderboard.
- **Read-Only Interactive Organizer & Check-In Demo (`/demo`)**:
  - Zero-login sandbox letting college organizers test team roster search, UPI payment verification, desk QR check-in (including the unpaid payment gate), and sample certificate rendering using mock data without touching the database.
- **Organizer Portal (`/organizer`, `/organizer/teams`, `/organizer/certificates`) & Live Auto-Refresh**:
  - **Approved-Organizer Google Sign-In**: Organizers approved by the Super Admin (`status === 'approved'`) can sign in at `/organizer/login` using **Continue with Google** (`POST /api/organizer/auth/google`) or username/email + password. Pending, rejected, suspended, or unknown accounts are strictly blocked server-side and audit-logged.
  - **Visibility-Aware Live Auto-Refresh (`hooks/useLiveRefresh.ts`)**: `/admin/registrations`, `/admin`, `/organizer/teams`, and `/organizer` silently refresh every 10-15 seconds while the tab is visible (pausing automatically in hidden tabs to save Neon compute), refresh instantly on tab focus, keep open modals/drawers synced without spinner flicker, and toast when new teams register.
- **Admin Operations, System Health, Backups & Observability (`/admin/*`)**:
  - Multi-edition event CMS (with clean edition cloning that resets results/voting/gallery flags), Paid Mode configuration, Email template editor with live preview, version history, and **one-click 24h / 1h Event Day Reminder** dispatch, Better Auth **Student OAuth Session Audit & Revocation** + 2FA TOTP logs in `/admin/security`, **System Health & One-Click Full Event Backup** (JSON/CSV snapshot with secret stripping in `/api/admin/backup/export`), **Delete All Registrations** bulk reset, and Hold-to-Delete safeguards.
  - **Reliability & Performance**: Global and portal Error Boundaries (`error.tsx`, `global-error.tsx`), route `loading.tsx` skeletons, Neon Postgres pool hardening (`pool.on('error')`, SSL URL normalization), HSTS + `Content-Security-Policy-Report-Only` headers, dynamic imports for heavy client modules (`CheckinScanner`, `jspdf`, `recharts`), Vercel Analytics + Speed Insights + Custom Metrics (`lib/metrics.ts`), Umami analytics, dynamic SEO (`app/sitemap.ts`, `app/robots.ts`), Playwright E2E CI (`.github/workflows/e2e.yml`), unit/hygiene CI (`.github/workflows/ci.yml`), and automated GitHub Releases (`.github/workflows/release.yml`).
- **Interactive 404 Mini-Game (`app/not-found.tsx`)**:
  - "WARP DRIVE FAILURE" canvas hyperspace game with keyboard/mouse/touch controls, `prefers-reduced-motion` Calm Mode, and instant `[ <- HOME ]` escape hatch.

---

## System Architecture

```mermaid
flowchart TD
    subgraph Client["Frontend (Next.js 15 App Router + React 19 - Dark Architectural Studio)"]
        PublicHome["/ & /tracks/[slug]\n(3D HeroBadge3D + White ParticleCloak)"]
        CertPortal["/certificate & /verify/[certId]\n(Canvas PNG/PDF + 128-bit QR Verify)"]
        RegisterWizard["/register\n(2-Step Free / 3-Step Paid Wizard)"]
        TicketViews["/register/success/[teamId] & /find-registration\n(QR Ticket / Pending / Resubmit)"]
        LiveStage["/live\n(Dynamic Duration Countdown)"]
        CheckinDesk["/checkin\n(Camera QR Scanner + Payment Gate)"]
        OrgPortal["/organizer/*\n(Teams, Payments & Certificates Console)"]
        CertAdmin["/certificates-admin\n(Standalone SuperAdmin Certificate Studio)"]
        AdminSuite["/admin/*\n(CMS, Paid Settings, Emails, RBAC, 2FA)"]
    end

    subgraph Security["Auth & Security Layer"]
        EdgeMW["Edge Middleware (middleware.ts)"]
        JWT["Jose JWT + TOTP 2FA (lib/auth.ts)"]
        BetterAuth["Better Auth + Dash (lib/betterAuth.ts)"]
        CertCrypto["128-bit HMAC + Timing-Safe (lib/certificate.ts)"]
        Masking["Role & Field Projection (lib/permissions.ts)"]
    end

    subgraph Cloud["Zero-Cost Serverless Cloud Services"]
        Postgres[("Neon Postgres + Drizzle ORM\n(Events, Teams, Auth Sessions, Certificates, RateLimits)")]
        Cloudinary[("Cloudinary Free Tier\n(Templates, Assets + Authenticated Receipts)")]
        Gmail["Gmail SMTP (Nodemailer)\n(CID QR Tickets & Chunked Certificate Emails)"]
    end

    PublicHome & LiveStage --> Postgres
    CertPortal --> BetterAuth --> CertCrypto --> Postgres
    RegisterWizard & TicketViews --> BetterAuth --> Postgres
    RegisterWizard --> Cloudinary
    CheckinDesk & OrgPortal & AdminSuite & CertAdmin --> EdgeMW --> JWT --> Masking --> Postgres
    AdminSuite & OrgPortal & CertAdmin --> Cloudinary
    AdminSuite & OrgPortal & CertAdmin --> Gmail
```

---

## Core Workflows

### 1. Multi-Step Registration & Paid UPI Verification

```mermaid
flowchart LR
    S0["Google Sign-In Gate"] --> S1["Step 1: Team Name & Track\n(Enter advances, never submits)"]
    S1 --> S2["Step 2: Team Roster\n(Cross-member duplicate email check)"]
    S2 --> Mode{"Event isPaid?"}
    Mode -- No --> FreeCreate["Create Team (status: free)\nIssue QR Token & Email"]
    Mode -- Yes --> S3["Step 3: Centered UPI QR,\nMobile upi://pay, UTR & Screenshot"]
    S3 --> Pending["Create Team (status: pending)\nNo QR / No Email yet"]
    Pending --> Review{"Admin / Payment Approver"}
    Review -- Verify --> Verified["Atomic -> verified\nSend 1 Confirmation Email + Unlock QR"]
    Review -- Reject --> Rejected["Atomic -> rejected\nOwner Resubmits UTR & Screenshot"]
```

### 2. Certificate Generator, QR Verification & Chunked Dispatch

- **Eligibility Sync (`syncEligibleCertificates`)**: Materializes `certificates` rows atomically using Postgres `counters` (`HACKX-CERT-000001`, etc.) for eligible participants (`checked_in_members`, `checked_in_teams`, or `verified_teams`), ensuring consistent `issuedAt` timestamps across teammates.
- **Public Lookup (`/certificate`)**: Rate-limited per IP and `(eventId, email)` in Postgres (`rate_limits` table); requires either a verified **Google ID token** or **`email + teamCode`**. Exports high-DPI PNG (`toBlob`) and aspect-matched PDF (`jsPDF`), recording downloads via a short-lived signed `downloadProof`.
- **QR Verification (`/verify/[certId]?token=...`)**: Constant-time 32-hex-char check against the persisted `verify_token` and HMAC (`CERT_VERIFY_SECRET`), displaying `VERIFIED`, `REVOKED`, or neutral `INVALID` without leaking `teamCode` or `downloadCount`.
- **Chunked Bulk Email Dispatch**: Atomically claims `10-25` recipients at a time (`email_status = 'sending'` with 5-minute stale-claim recovery) to prevent double-sends and stay well inside Vercel function timeouts, linking to `/certificate?event=<slug>` with zero PII in URLs.

### 3. Desk Check-In & Payment Gate

- Staff scan participant QR badges or use multi-field manual search (Team ID, participant name, email, or mobile number) at `/checkin`.
- `free` and `verified` teams check in normally and record individual member attendance.
- `pending` and `rejected` teams are blocked (`403 PAYMENT_UNVERIFIED`) unless a **Super Admin** explicitly checks **Admin Override**, which is audit-logged.

### 4. Organizer Roles, Google Sign-In & Granular RBAC

- Applicants sign up at `/organizer/signup` (selecting a preferred duty such as `Registration Desk` or `Finance & Payment Verification`).
- Every new organizer starts as `status: 'pending'` with `managePayments: false` and `manageCertificates: false`.
- Once **approved by a Super Admin** in `/admin/organizers`, organizers can sign in at `/organizer/login` using either **Continue with Google** (`POST /api/organizer/auth/google`, verified email matched against `organizers.email`) or their username/email and password. Pending, rejected, suspended, or unknown accounts are strictly rejected.
- **Only an Admin** in `/admin/organizers` can grant granular permissions:
  - `checkin`: Access `/checkin` scanner.
  - `viewTeams`: Access `/organizer/teams` roster (with live 10s auto-refresh).
  - `viewContacts`: View unmasked student emails and phone numbers.
  - `managePayments`: Inspect signed screenshots, **verify** payments, **reject pending** payments, and send confirmation emails (capped at 3/day per team).
  - `manageCertificates`: Access `/organizer/certificates` to edit certificate layout/settings, revoke/reinstate certificates, export CSV, and trigger chunked certificate emails for the active event (global `EmailTemplate` editing stays SuperAdmin-only).

### 5. Admin-Controlled Gmail SMTP Email System

- Configured per event under **Admin -> Settings** (`enabled`, `confirmationMode: auto | manual`, `recipients: leader | all_members`, `dailyLimit`).
- Templates (`confirmation`, `reminder`, `waitlist`, `update`, `custom`, `certificate-ready`) are edited with Markdown + safe HTML escaping (`lib/emailRender.ts`), live preview, and version history.
- Includes one-click **Send 24h Reminder** and **Send 1h Reminder** actions in `/admin/emails` with dry-run recipient count confirmation.

---

## Page-by-Page Guide

| Route | Audience | Purpose |
|---|---|---|
| `/` | Public | Dark Architectural Studio homepage: unified IST status, 3D HeroBadge3D, ParticleCloak, Prizes, Tracks, Schedule, Rules, Coordinators, Sponsors, Gallery, CTA, Venue, FAQ, Footer |
| `/tracks/[slug]` | Public | Detailed innovation track specification, problem context (or IST release-date notice), judging criteria, and pre-filled Register link |
| `/register` | Participants | Apple-HIG split-studio registration wizard (2-step Free / 3-step Paid) with live Builder Pass preview, track cards, year segmented control, and Google Sign-In |
| `/register/success/[teamId]` | Participants | Thermal receipt Visual QR pass (`free`/`verified`, cached offline via `public/sw.js` + `offlinePassCache`), Pending notice, or Google-authenticated Resubmit form (`rejected`) |
| `/me` | Participants | Unified Participant Hub: active team registration, payment status, "Show at Desk" offline QR modal, self-serve roster edit, meal/kit passes, mentor help tickets, QR pass link, and issued certificates |
| `/offline` | Participants | Zero-signal Offline QR Pass Wallet rendering the locally cached scannable team ticket when venue Wi-Fi/cellular is unavailable |
| `/waitlist` | Participants | Priority waitlist signup when `maxTeams` is reached (supports 24h promoted invite links to `/register?invite=...`) |
| `/find-team` | Participants | Google-verified Teammate Finder board with skill & role filters (auto-hides when registration closes) |
| `/submit` | Participants | Team project submission portal (GitHub, demo, video, slides, tech stack) with server-enforced deadlines |
| `/projects` | Public / Participants | Published hackathon project showcase gallery filterable by track and stack, with Google-verified People's Choice voting |
| `/review` | Participants / Public | Toggleable post-hackathon feedback form and consent-gated public review wall |
| `/judge` | Judges / Organizers | Mobile-first live QR scanner & weighted rubric scoring portal (`/judge/login`, `/judge/signup`) |
| `/judging-admin` | Super Admin | Dedicated full-width Judging Studio (rubric weights, judge accounts/invites, organizer `judgeProjects` RBAC, live standings) |
| `/find-registration` | Participants | Recover team pass or check payment status via Google Sign-In or Leader Email + Phone (linked from the bottom of the Google sign-in gate) |
| `/certificate` | Public | Standalone Certificate Portal: select edition, verify via Google or Email + Team ID, or click **Preview Sample Certificate** (`?demo=1`) to download PNG / PDF |
| `/verify/[certId]` | Public | Constant-time QR credential verification (`VERIFIED` / `REVOKED` / `INVALID`) |
| `/results` | Public | Official post-judging winners, awards, and final standings leaderboard |
| `/demo` | Public / Evaluators | Read-only interactive Organizer, UPI Payment Review, and Desk QR Check-In sandbox with sample data |
| `/auth/error` | Public | Branded Better Auth / Google OAuth error recovery page (`noindex`) |
| `/live` | Auditorium / Public | Server-rendered full-screen flip-clock countdown (zero flash, IST-aware) with live announcements marquee |
| `/checkin` | Staff / Organizers | Camera QR scanner + multi-field manual search (Team ID, name, email, mobile) + payment gate + member attendance checklist |
| `/organizer/*` | Organizers | Approved-organizer portal (Google Sign-In + password login, live auto-refreshing `/organizer`, `/organizer/teams`, `/organizer/help` mentor queue, `/organizer/certificates`, `/organizer/profile`) |
| `/certificates-admin` | Super Admin | Dedicated full-width Certificate Studio (`noindex`; template upload, click-to-place editor, chunked dispatch, CSV export, audit logs) |
| `/admin/*` | Super Admin | Apple-HIG Admin CMS (`/admin/content`, `tracks`, `schedule`, `prizes`, `faqs`, `sponsors`, `gallery`, `coordinators`), `branding` (Visual QR Studio), `settings`, `announcements` (IST scheduled windows), `results` (auto-certificate dispatch), live auto-refreshing `registrations` (bulk table assignment + Table Tents PDF), `emails` (24h/1h reminders + multi-sender failover), `organizers`, `timer`, `editions`, `security` (2FA + Better Auth sessions), System Health & Full Backup Export, Executive PDF Report |

---

## Role-Based Access Control (RBAC) Matrix

| Capability | Super Admin | Organizer (`managePayments`) | Organizer (`manageCertificates`) | Organizer (Standard) | Participant |
|---|:---:|:---:|:---:|:---:|:---:|
| View Team Roster & Check-In Status | Full | Full | Gated (`viewTeams`) | Gated (`viewTeams`) | Own Team |
| View Unmasked Phone / Email / Reg No. | Yes | Yes | Gated (`viewContacts`) | Gated (`viewContacts`) | Own Team |
| View UTR & Signed Payment Screenshot | Yes | Yes (5-min URL) | No | No | No |
| Verify / Reject Pending Payment | Yes | Yes (logged) | No | No | No |
| Reject / Modify **Verified** Payment | Yes | **No (Admin only)** | No | No | No |
| Certificate Studio & Revoke / Send Emails | Yes (`/certificates-admin`) | No | Yes (`/organizer/certificates`) | No | Own Cert (`/certificate`) |
| Edit Global Email Templates | Yes | No | No | No | No |
| Desk Check-In (`/checkin`) | Yes (+ Payment Override) | Gated (`checkin`) | Gated (`checkin`) | Gated (`checkin`) | No |
| Edit Event Content, Settings, Delete Teams | Yes | No | No | No | No |

---

## Project Structure

```text
├── .github/workflows/
│   ├── ci.yml                           # GitHub Actions CI (typecheck, lint, test, build)
│   ├── e2e.yml                          # Playwright E2E test suite workflow
│   └── release.yml                      # Auto GitHub Release publisher on v* tag pushes
├── app/
│   ├── page.tsx                         # Dark Architectural Studio homepage (HeroBadge3D + white ParticleCloak)
│   ├── error.tsx & global-error.tsx     # Global error boundaries & recovery UI
│   ├── not-found.tsx                    # "WARP DRIVE FAILURE" 404 mini-game + Calm Mode
│   ├── sitemap.ts & robots.ts           # Dynamic SEO sitemap & robots rules
│   ├── auth/error/page.tsx              # Production OAuth error page
│   ├── demo/page.tsx                    # Read-only interactive Organizer & Check-In sandbox
│   ├── live/page.tsx                    # Server-rendered auditorium projector HUD & live pulse
│   ├── me/page.tsx                      # Unified Participant Hub (offline modal, roster, passes, certificates)
│   ├── offline/page.tsx                 # Zero-signal Offline QR Pass Wallet
│   ├── projects/page.tsx                # Public project gallery & People's Choice voting
│   ├── results/page.tsx                 # Public post-judging leaderboard & People's Choice winners
│   ├── certificate/page.tsx             # Public certificate lookup, sample preview & PNG/PDF download
│   ├── verify/[certId]/page.tsx         # Public constant-time QR credential verification
│   ├── certificates-admin/page.tsx      # Standalone SuperAdmin Certificate Studio
│   ├── judge/ & judging-admin/          # Live QR judging portal & standalone Judging Studio
│   ├── register/                        # Apple-HIG split-studio wizard & /success/[teamId] pass/resubmit
│   ├── find-registration/page.tsx       # Self-serve ticket & status lookup
│   ├── tracks/[slug]/page.tsx           # Dedicated track detail page with release-date fallback
│   ├── checkin/page.tsx                 # Staff QR scanner, checkpoints & payment gate
│   ├── organizer/                       # Google + password login, signup, live dashboard, teams, help & /certificates
│   ├── admin/                           # TOTP-protected Admin CMS, Visual QR Studio, System Health & Backups
│   └── api/                             # Public, staff, organizer (incl. Google auth), and admin route handlers
├── components/
│   ├── admin/                           # QrDesignStudioCard, SystemHealthCard, registrations/* (split modals)
│   ├── public/home/                     # SwissHeader, HeroBadge3D, ParticleCloak, SwissHero, SwissFooter, etc.
│   ├── public/                          # FlipCountdown, LiveStageClient, GoogleSignInButton, Navbar, Footer
│   ├── register/                        # AuthGate, Field, MemberCard, PassPreview, PaymentStep, TrackPicker, ticket/*
│   ├── 404/                             # WarpIntro, WarpGame, warpEngine, GameOver, sound
│   └── shared/                          # CertificateCanvas, CertificateConsole, CheckinScanner, NetworkStatusBanner
├── hooks/
│   └── useLiveRefresh.ts                # Visibility-aware silent live sync for admin & organizer consoles
├── db/
│   ├── index.ts                         # Neon Postgres pool (SSL normalized + error handler) & Drizzle client
│   └── schema.ts                        # Drizzle schema + Better Auth tables, project_votes, rate_limit & relations()
├── lib/                                 # auth, betterAuth, background (after()), certificate, executiveReportPdf, fetchSafe, mailer, metrics, offlinePassCache, requestIp, visualQr, visualQrServer, etc.
├── public/                              # Favicons, sw.js (offline QR ticket cache), og-image
├── tests/e2e/                           # Playwright end-to-end tests
└── scripts/
    ├── migrate.ts                       # Deploy-time Drizzle migration runner
    ├── seed.ts                          # Demo HackX 2026 dataset seeder
    ├── test-certificates.ts             # Certificate security, concurrency & eligibility test suite
    ├── test-audit.ts                    # Unit & static hygiene gate (0 native select, 0 emojis, 0 em/en-dashes)
    └── smoke-test.ts                    # Public route & SEO smoke tests
```

---

## Step-by-Step Public Setup Guide (Local)

Follow these steps to run your own copy of HackX on your computer.

### 1. Prerequisites
- **Node.js**: `20+ LTS` ([nodejs.org](https://nodejs.org/))
- **pnpm**: `12.x` (managed via `packageManager` in `package.json`; install with `corepack enable`)
- **Git**: ([git-scm.com](https://git-scm.com/))

### 2. Clone & Install
```bash
git clone https://github.com/Sargonitish/nextgenhackathonwebsite.git
cd nextgenhackathonwebsite
pnpm install
```

### 3. Create Free Cloud Accounts & Keys
1. **Neon Postgres (Free Tier)**:
   - Create a Postgres project at [neon.tech](https://neon.tech/) and copy your connection string (`postgresql://...`).
2. **Cloudinary (Free Tier)**:
   - Sign up at [cloudinary.com](https://cloudinary.com/) and copy your **Cloud Name**, **API Key**, and **API Secret**.
3. **Google OAuth 2.0 Client ID & Secret (Required for Student Registration & Certificate Google Sign-In)**:
   - Open [Google Cloud Console -> Credentials](https://console.cloud.google.com/apis/credentials).
   - Create an **OAuth 2.0 Client ID** (Application type: **Web application**).
   - Under **Authorized JavaScript origins**, add `http://localhost:3000` (and your Vercel URL for production).
   - Under **Authorized redirect URIs**, add `http://localhost:3000/api/auth/callback/google` (and `https://your-app.vercel.app/api/auth/callback/google` for production).
   - Copy both the **Client ID** (`...apps.googleusercontent.com`) and **Client Secret** (`GOCSPX-...`).
4. **Gmail App Password (Optional - for sending ticket, certificate & admin alert emails)**:
   - Use a dedicated Gmail account, enable **2-Step Verification**, then go to **Google Account -> Security -> App passwords** and create a 16-character password.

### 4. Configure `.env.local`
Copy `.env.example` to `.env.local`:
```bash
cp .env.example .env.local
```
Fill in `.env.local`:
```env
# Neon Postgres Database
DATABASE_URL=postgresql://<user>:<password>@<host>/<db>?sslmode=verify-full

# Session Signing Secret (minimum 32 random characters)
JWT_SECRET=replace-with-a-random-32-plus-character-secret

# Dedicated Certificate QR Verification Secret (distinct from JWT_SECRET, 32+ chars)
CERT_VERIFY_SECRET=replace-with-a-separate-32-plus-character-secret

# Public Site URL (used in QR links, emails, SEO)
NEXT_PUBLIC_SITE_URL=http://localhost:3000

# Google OAuth 2.0 & Better Auth
NEXT_PUBLIC_GOOGLE_CLIENT_ID=your-google-client-id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your-google-client-secret
BETTER_AUTH_SECRET=replace-with-a-random-32-plus-character-secret
BETTER_AUTH_URL=http://localhost:3000
# Optional: Better Auth Infra Dashboard (@better-auth/infra)
BETTER_AUTH_API_KEY=

# Cloudinary (for logos, portraits, gallery, certificate templates, and authenticated receipts)
CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_api_key
CLOUDINARY_API_SECRET=your_api_secret

# Optional: Protect /admin/setup in production with a one-time setup key
ADMIN_SETUP_KEY=your-one-time-setup-secret

# Optional: Gmail SMTP (leave blank to disable sending real emails locally)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=465
SMTP_USER=your_gmail@gmail.com
SMTP_PASS=your_16_char_app_password
ADMIN_NOTIFY_EMAIL=admin@yourcollege.edu
```

### 5. Push Drizzle Schema, Seed Demo Data & Start Locally
Push the Postgres schema and seed a sample `HackX 2026` event:
```bash
pnpm exec drizzle-kit push
pnpm run seed
```
Start the development server:
```bash
pnpm run dev
```
Open [http://localhost:3000](http://localhost:3000).

To run typechecking, linting, unit/hygiene tests, E2E tests, and route smoke tests:
```bash
pnpm run typecheck
pnpm run lint
pnpm run test
pnpm run e2e
BASE_URL=http://localhost:3000 pnpm run smoke
```

### 6. First-Time Admin Enrollment (`/admin/setup`)
1. Open [http://localhost:3000/admin/setup](http://localhost:3000/admin/setup) (if `ADMIN_SETUP_KEY` is set, enter it).
2. Create your root admin username and password (min 10 chars with uppercase, lowercase, number, and symbol).
3. Scan the 2FA QR code with **Google Authenticator**, **1Password**, or **Aegis**, and enter the 6-digit TOTP code.
4. Once created, `/admin/setup` permanently locks (`404`). Sign in anytime at `/admin/login`.

---

## Zero-Cost Production Deployment (Vercel)

1. Push your fork/repo to GitHub.
2. Go to [vercel.com](https://vercel.com/) -> **Add New Project** -> Import your repo.
3. Add all environment variables from `.env.local` in **Project -> Settings -> Environment Variables**:
   - Set `NEXT_PUBLIC_SITE_URL` and `BETTER_AUTH_URL` to your live Vercel URL (`https://your-app.vercel.app`).
   - Set strong, distinct secrets for **`JWT_SECRET`**, **`BETTER_AUTH_SECRET`**, and **`CERT_VERIFY_SECRET`** (required in production for `/certificate` and `/verify/[certId]`).
   - **Recommended**: Scope `DATABASE_URL` separately for **Production** and **Preview** Neon branches, and scope `SMTP_*` to **Production** only so Preview deployments never touch live participant data or send real emails.
4. Deploy, then visit `https://your-app.vercel.app/admin/setup` to enroll your production admin 2FA account.
5. Configure your event in `/admin/content`, `/admin/branding`, `/admin/settings` (Free or Paid UPI mode), `/admin/emails`, and `/certificates-admin`.

---

## License & Author

Distributed under the **MIT License**. See [LICENSE](LICENSE) for details.

Designed & built by **NITISH S** ([Portfolio](http://nitishportfolio.xo.je/) · [GitHub](https://github.com/Sargonitish) · [LinkedIn](https://www.linkedin.com/in/nitish-ping-perfect)).
