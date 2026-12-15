# HackX — Full-Stack College Hackathon Website & Operations Engine

> A production-ready, reusable **College Hackathon Website, Registration Wizard, Paid UPI Verification Engine, Email Dispatcher & Operations Platform** built with **Next.js 14 (App Router)**, **TypeScript 5**, **Tailwind CSS**, **MongoDB (Mongoose 8)**, **Cloudinary**, and **Gmail SMTP**.

[![Next.js 14](https://img.shields.io/badge/Next.js-14.2-black?style=for-the-badge&logo=next.js)](https://nextjs.org/)
[![TypeScript 5](https://img.shields.io/badge/TypeScript-5.7-blue?style=for-the-badge&logo=typescript)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind-3.4-38B2AC?style=for-the-badge&logo=tailwind-css)](https://tailwindcss.com/)
[![MongoDB Atlas](https://img.shields.io/badge/MongoDB-Atlas_M0-47A248?style=for-the-badge&logo=mongodb)](https://www.mongodb.com/atlas)
[![Edge JWT](https://img.shields.io/badge/Auth-Jose_JWT_+_2FA_TOTP-red?style=for-the-badge)](https://github.com/panva/jose)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg?style=for-the-badge)](https://opensource.org/licenses/MIT)

**Live Production Deployment**: [https://marvelzhack.vercel.app](https://marvelzhack.vercel.app)

---

## Table of Contents

- [Overview & Design System](#overview--design-system)
- [System Architecture](#system-architecture)
- [Core Workflows](#core-workflows)
  - [1. Multi-Step Registration & Paid UPI Verification](#1-multi-step-registration--paid-upi-verification)
  - [2. Desk Check-In & Payment Gate](#2-desk-check-in--payment-gate)
  - [3. Organizer Roles & Payment Approver RBAC](#3-organizer-roles--payment-approver-rbac)
  - [4. Admin-Controlled Gmail SMTP Email System](#4-admin-controlled-gmail-smtp-email-system)
- [Page-by-Page Guide](#page-by-page-guide)
- [Role-Based Access Control (RBAC) Matrix](#role-based-access-control-rbac-matrix)
- [Project Structure](#project-structure)
- [Step-by-Step Public Setup Guide (Local)](#step-by-step-public-setup-guide-local)
  - [1. Prerequisites](#1-prerequisites)
  - [2. Clone & Install](#2-clone--install)
  - [3. Create Free Cloud Accounts & Keys](#3-create-free-cloud-accounts--keys)
  - [4. Configure `.env.local`](#4-configure-envlocal)
  - [5. Seed Demo Data & Start Locally](#5-seed-demo-data--start-locally)
  - [6. First-Time Admin Enrollment (`/admin/setup`)](#6-first-time-admin-enrollment-adminsetup)
- [Zero-Cost Production Deployment (Vercel)](#zero-cost-production-deployment-vercel)
- [License & Author](#license--author)

---

## Overview & Design System

HackX replaces disconnected Google Forms, manual spreadsheets, and ad-hoc ticket tools with one cohesive, zero-cost serverless platform:

- **Public Homepage (`/`) & Track Pages (`/tracks/[slug]`)**:
  - Built in a **Swiss Paper Manifesto** aesthetic (`bg-paper`, `text-ink`, `bg-signal` terracotta accents) with an interactive **Particle Cloak** canvas on desktop (automatically static on touch devices to keep mobile scrolling and typing fast).
  - Single-page layout with sticky navigation, live announcement ticker, duration-aware hero & schedule, dedicated `/tracks/[slug]` detail pages, **Venue & Map**, **FAQ directly before the footer**, and an Astryx-structured footer with editable developer credit.
- **Multi-Step Team Registration (`/register`)**:
  - Google Sign-In authentication verified server-side via `jose` against Google's JWKS.
  - **2 steps (Free Mode)**: Team Identity & Track -> Team Roster + Rules Agreement.
  - **3 steps (Paid Mode)**: Adds **Registration Fee & UPI Payment** with a large centered scannable QR code, copyable UPI ID, mobile `upi://pay` deep-link button, UTR validation, and authenticated Cloudinary receipt upload (magic-byte checked, max 3 MB).
- **QR Ticket & Self-Serve Recovery (`/register/success/[teamId]`, `/find-registration`)**:
  - Thermal receipt printer QR badge for `free` and `verified` teams.
  - `pending` and `rejected` teams never receive QR tokens until verified; `rejected` teams can resubmit a corrected UTR and screenshot atomically using their owning Google account.
- **Upgraded Organizer Portal (`/organizer`, `/organizer/teams`)**:
  - Spacious sidebar shell (desktop) and drawer (mobile), role-aware Ops Dashboard, and a **Master-Detail Split Inspector** on `/organizer/teams`.
  - Supports **Payment & Registration Approver** organizers (`managePayments` permission) who can inspect full team contacts, view 5-minute signed payment screenshots, verify or reject pending payments, and resend confirmation emails with full audit logging.
- **Admin Operations Engine (`/admin/*`)**:
  - Multi-edition event CMS, Paid Mode configuration, Email template editor with live desktop/mobile/dark preview and version history, Bulk email dispatch, Security & 2FA TOTP logs, and Hold-to-Delete safeguards.
- **Interactive 404 Mini-Game (`app/not-found.tsx`)**:
  - "WARP DRIVE FAILURE" canvas hyperspace game with keyboard/mouse/touch controls, `prefers-reduced-motion` Calm Mode, and instant `[ ← HOME ]` escape hatch.

---

## System Architecture

```mermaid
flowchart TD
    subgraph Client["Frontend (Next.js 14 App Router)"]
        PublicHome["/ & /tracks/[slug]\n(Swiss Paper + ParticleCloak)"]
        RegisterWizard["/register\n(2-Step Free / 3-Step Paid Wizard)"]
        TicketViews["/register/success/[teamId] & /find-registration\n(QR Ticket / Pending / Resubmit)"]
        LiveStage["/live\n(Dynamic Duration Countdown)"]
        CheckinDesk["/checkin\n(Camera QR Scanner + Payment Gate)"]
        OrgPortal["/organizer/*\n(Sidebar + Split Team & Payment Inspector)"]
        AdminSuite["/admin/*\n(CMS, Paid Settings, Emails, RBAC, 2FA)"]
    end

    subgraph Security["Auth & Security Layer"]
        EdgeMW["Edge Middleware (middleware.ts)"]
        JWT["Jose JWT + TOTP 2FA (lib/auth.ts)"]
        GoogleAuth["Google ID Token JWKS (lib/googleAuth.ts)"]
        Masking["Role & Field Projection (lib/permissions.ts)"]
    end

    subgraph Cloud["Zero-Cost Cloud Services"]
        Mongo[("MongoDB Atlas M0\n(Events, Teams, Organizers, Admins, EmailLogs, RateLimits)")]
        Cloudinary[("Cloudinary Free Tier\n(Public Assets + Authenticated Payment Receipts)")]
        Gmail["Gmail SMTP (Nodemailer)\n(CID QR Confirmation & Bulk Dispatch)"]
    end

    PublicHome & LiveStage --> Mongo
    RegisterWizard & TicketViews --> GoogleAuth --> Mongo
    RegisterWizard --> Cloudinary
    CheckinDesk & OrgPortal & AdminSuite --> EdgeMW --> JWT --> Masking --> Mongo
    AdminSuite & OrgPortal --> Cloudinary
    AdminSuite & OrgPortal --> Gmail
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

### 2. Desk Check-In & Payment Gate

- Staff scan participant QR badges or search by Team ID at `/checkin`.
- `free` and `verified` teams (including legacy teams with no `paymentStatus` field) check in normally and record individual member attendance.
- `pending` and `rejected` teams are blocked (`403 PAYMENT_UNVERIFIED`) unless a **Super Admin** explicitly checks **Admin Override**, which is audit-logged in `LoginLog`.

### 3. Organizer Roles & Payment Approver RBAC

- Applicants sign up at `/organizer/signup` (selecting a preferred duty such as `Registration Desk` or `Finance & Payment Verification`).
- Every new organizer starts as `status: 'pending'` with `managePayments: false`.
- **Only an Admin** in `/admin/organizers` can approve an organizer and grant granular permissions:
  - `checkin`: Access `/checkin` scanner.
  - `viewTeams`: Access `/organizer/teams` roster.
  - `viewContacts`: View unmasked student emails and phone numbers.
  - `managePayments`: Access full registration & payment info, view 5-minute signed screenshots, **verify** payments, **reject pending** payments (corrections to `verified` teams remain Admin-only), and send **confirmation** emails (capped at 3/day per team with an atomic concurrency lock). Every action is audit-logged to `LoginLog`.

### 4. Admin-Controlled Gmail SMTP Email System

- Configured per event under **Admin -> Settings** (`enabled`, `confirmationMode: auto | manual`, `recipients: leader | all_members`, `dailyLimit`).
- Templates edited in **Admin -> Emails** with Markdown toolbar, placeholder chips, Desktop/Mobile & Light/Dark live preview, and 5-version rollback history.
- Confirmation emails attach the team's check-in QR as an inline `cid:ticket-qr` PNG buffer (compatible with Gmail) plus a backup ticket link.

---

## Page-by-Page Guide

| Route | Audience | Purpose |
|---|---|---|
| `/` | Public | Swiss Paper landing page: Hero, Prizes, Tracks, Schedule, Rules, Coordinators, Sponsors, Gallery, CTA, Venue, FAQ, Footer |
| `/tracks/[slug]` | Public | Detailed innovation track specification, problem context, judging criteria, and pre-filled Register link |
| `/register` | Participants | Multi-step registration wizard (2-step Free / 3-step Paid) with Google Sign-In |
| `/register/success/[teamId]` | Participants | Thermal receipt QR pass (`free`/`verified`), Pending notice, or Google-authenticated Resubmit form (`rejected`) |
| `/find-registration` | Participants | Recover team pass or check payment status via Google Sign-In or Leader Email + Phone |
| `/live` | Auditorium / Public | Synchronized full-screen flip-clock countdown with dynamic duration label (`8h`, `24h`, etc.) |
| `/checkin` | Staff / Organizers | Camera QR scanner + manual Team ID lookup + member attendance checklist |
| `/organizer` & `/organizer/teams` | Organizers | Sidebar operations console, role-aware dashboard, and split-view team & payment inspector |
| `/organizer/signup` & `/organizer/login` | Organizers | Volunteer application and staff login |
| `/admin/*` | Super Admin | Full CMS (`/admin/content`, `tracks`, `schedule`, `prizes`, `faqs`, `sponsors`, `gallery`, `coordinators`), `branding`, `settings`, `registrations`, `emails`, `organizers`, `timer`, `editions`, `security` |

---

## Role-Based Access Control (RBAC) Matrix

| Capability | Super Admin | Organizer (`managePayments: true`) | Organizer (Standard) | Participant (Owner) |
|---|:---:|:---:|:---:|:---:|
| View Team Roster & Check-In Status | Full | Full | Gated (`viewTeams`) | Own Team |
| View Unmasked Phone / Email / Reg No. | Yes | Yes | Gated (`viewContacts`) | Own Team |
| View UTR & Signed Payment Screenshot | Yes | Yes (5-min signed URL, logged) | No | No |
| Verify Payment & Unlock QR | Yes | Yes (logged) | No | No |
| Reject **Pending** Payment | Yes | Yes (atomic, logged) | No | No |
| Reject / Modify **Verified** Payment | Yes | **No (Admin only)** | No | No |
| Send Confirmation Ticket Email | Yes (All templates & bulk) | Yes (`confirmation` only, 3/day) | No | No |
| Desk Check-In (`/checkin`) | Yes (+ Payment Override) | Gated (`checkin`) | Gated (`checkin`) | No |
| Edit Event Content, Settings, Delete Teams | Yes | No | No | No |

---

## Project Structure

```text
├── app/
│   ├── page.tsx                         # Public Swiss Paper homepage
│   ├── not-found.tsx                    # "WARP DRIVE FAILURE" 404 mini-game + Calm Mode
│   ├── live/page.tsx                    # Synchronized stage countdown
│   ├── register/                        # Multi-step wizard & /success/[teamId] pass/resubmit
│   ├── find-registration/page.tsx       # Self-serve ticket & status lookup
│   ├── tracks/[slug]/page.tsx           # Dedicated track detail page
│   ├── checkin/page.tsx                 # Staff QR scanner & payment gate
│   ├── organizer/                       # Login, signup, sidebar shell, dashboard, split teams inspector
│   ├── admin/                           # TOTP-protected Admin CMS & operations suite
│   └── api/                             # Public, staff, organizer, and admin route handlers
├── components/
│   ├── public/home/                     # SwissHeader, ParticleCloak, SwissHero, SwissFooter, etc.
│   ├── public/                          # FlipCountdown, GoogleSignInButton, Navbar, Footer
│   ├── 404/                             # WarpIntro, WarpGame, warpEngine, GameOver, sound
│   └── shared/                          # ReceiptPrinter, CheckinScanner, ImageUpload, DynamicButton
├── lib/                                 # db, auth, googleAuth, payment, cloudinary, mailer, permissions, seo, validators
├── models/                              # Event, Team, Organizer, Admin, Counter, EmailTemplate, EmailLog, LoginLog, RateLimit
├── public/                              # Favicons, robots.txt, sitemap.xml, og-image
└── scripts/
    └── seed.ts                          # Demo HackX 2026 dataset seeder
```

---

## Step-by-Step Public Setup Guide (Local)

Follow these steps to run your own copy of HackX on your computer.

### 1. Prerequisites
- **Node.js**: `18.17+` or `20+ LTS` ([nodejs.org](https://nodejs.org/))
- **pnpm**: Install globally if needed (`npm install -g pnpm`)
- **Git**: ([git-scm.com](https://git-scm.com/))

### 2. Clone & Install
```bash
git clone https://github.com/Sargonitish/nextgenhackathonwebsite.git
cd nextgenhackathonwebsite
pnpm install
```

### 3. Create Free Cloud Accounts & Keys
1. **MongoDB Atlas (Free M0 Cluster)**:
   - Create a cluster at [mongodb.com/atlas](https://www.mongodb.com/atlas).
   - Under **Network Access**, add `0.0.0.0/0` (or your IP for local-only dev).
   - Under **Database Access**, create a database user and copy your connection string (`mongodb+srv://...`).
2. **Cloudinary (Free Tier)**:
   - Sign up at [cloudinary.com](https://cloudinary.com/) and copy your **Cloud Name**, **API Key**, and **API Secret**.
3. **Google OAuth 2.0 Client ID (Required for Student Registration)**:
   - Open [Google Cloud Console -> Credentials](https://console.cloud.google.com/apis/credentials).
   - Create an **OAuth 2.0 Client ID** (Application type: **Web application**).
   - Under **Authorized JavaScript origins**, add:
     - `http://localhost:3000` (for local dev)
     - `https://your-domain.vercel.app` (for production)
   - Copy the **Client ID** (`...apps.googleusercontent.com`).
4. **Gmail App Password (Optional — for sending ticket & admin alert emails)**:
   - Use a dedicated Gmail account, enable **2-Step Verification**, then go to **Google Account -> Security -> App passwords** and create a 16-character password.

### 4. Configure `.env.local`
Copy `.env.example` to `.env.local`:
```bash
cp .env.example .env.local
```
Fill in `.env.local`:
```env
# Database
MONGODB_URI=mongodb+srv://<user>:<password>@<cluster>.mongodb.net/hackathon?retryWrites=true&w=majority

# Session Signing Secret (minimum 32 random characters)
JWT_SECRET=replace-with-a-random-32-plus-character-secret

# Public Site URL (used in QR links, emails, SEO)
NEXT_PUBLIC_SITE_URL=http://localhost:3000

# Google OAuth 2.0 Client ID (from Google Cloud Console)
NEXT_PUBLIC_GOOGLE_CLIENT_ID=your-google-client-id.apps.googleusercontent.com

# Cloudinary (for logos, portraits, gallery, and authenticated payment receipts)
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

### 5. Seed Demo Data & Start Locally
Populate MongoDB with a sample `HackX 2026` event (tracks, schedule, prizes, FAQs, coordinators):
```bash
pnpm run seed
```
Start the development server:
```bash
pnpm run dev
```
Open [http://localhost:3000](http://localhost:3000).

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
   - Set `NEXT_PUBLIC_SITE_URL` to your live Vercel URL (`https://your-app.vercel.app`).
   - **Recommended**: Scope `MONGODB_URI` separately for **Production** (`/hackathon`) and **Preview** (`/hackathon_preview`), and scope `SMTP_*` to **Production** only so Preview deployments never touch live participant data or send real emails.
4. Deploy, then immediately visit `https://your-app.vercel.app/admin/setup` to enroll your production admin 2FA account.
5. Configure your event in `/admin/content`, `/admin/branding`, `/admin/settings` (Free or Paid UPI mode), and `/admin/emails`.

---

## License & Author

Distributed under the **MIT License**. See [LICENSE](LICENSE) for details.

Designed & built by **NITISH S** ([Portfolio](http://nitishportfolio.xo.je/) · [GitHub](https://github.com/Sargonitish) · [LinkedIn](https://www.linkedin.com/in/nitish-ping-perfect)).
