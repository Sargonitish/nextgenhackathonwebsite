# HackX Mobile App Guide (Installable PWA + Android TWA APK)

HackX ships as an **installable Progressive Web App (PWA)** for Android & iOS, and can be packaged into a signed **Android `.apk` / Play Store `.aab`** using Google's **Trusted Web Activity (TWA)** via `@bubblewrap/cli`.

## Why Trusted Web Activity (TWA) Instead of a WebView?
- **Google Sign-In works 100%:** Google blocks OAuth inside embedded Android WebViews (`Error 403: disallowed_useragent`). TWA runs inside full-screen Chrome with zero URL bar, so Participant and Organizer Google Sign-In work seamlessly.
- **Camera QR Check-In works natively:** Staff can scan team QR tickets on `/checkin` inside the app.
- **Instant Updates:** Every deployment to `https://marvelzhack.vercel.app/` updates the mobile app automatically without re-building the APK.
- **Tiny Size:** The generated APK is typically under 2 MB.

---

## Option 1: Instant Install (Zero Build Needed)
- **Android (Chrome):** Visit `https://marvelzhack.vercel.app/`, tap the **Install App** prompt (or Chrome menu -> **Install app**).
- **iPhone / iPad (Safari):** Visit `https://marvelzhack.vercel.app/`, tap **Share -> Add to Home Screen**.
- Long-pressing the installed app icon on Android exposes 4 shortcuts: **My Pass & Hub**, **QR Check-in Desk**, **Live Stage Timer**, and **Admin Console**.

---

## Option 2: Build a Signed Android `.apk` & Play Store `.aab`

### Prerequisites
- Node.js 18+
- Java JDK 17+ and Android Command-Line Tools (Bubblewrap can download both automatically if prompted)

### Step 1: Initialize the TWA Project
Run these commands in a separate folder outside the Next.js repo (for example, `../hackx-android-twa`):

```bash
mkdir hackx-android-twa
cd hackx-android-twa
npx @bubblewrap/cli init --manifest https://marvelzhack.vercel.app/site.webmanifest
```

When prompted:
- **Domain:** `marvelzhack.vercel.app`
- **Application ID (Package Name):** e.g. `app.vercel.marvelzhack.twa`
- **Status bar / Navigation bar color:** `#0A0B0F`
- **Signing key:** Let Bubblewrap generate a new `android.keystore` (keep this file and password backed up safely — never commit it to Git!).

### Step 2: Get Your Signing Key SHA-256 Fingerprint
```bash
keytool -list -v -keystore android.keystore -alias android
```
Copy the `SHA256:` fingerprint (looks like `AA:BB:CC:...:FF`).

*(If publishing on Google Play with Play App Signing enabled, also copy the **App signing key certificate SHA-256** from Play Console -> Setup -> App signing.)*

### Step 3: Verify Domain Ownership in Vercel (Removes the Browser URL Bar)
In **Vercel -> Project Settings -> Environment Variables** (Production):
- `ANDROID_APP_PACKAGE_NAME` = `app.vercel.marvelzhack.twa`
- `ANDROID_APP_SHA256_FINGERPRINT` = `<your SHA-256 fingerprint>` *(you can pass multiple fingerprints separated by commas)*

Redeploy Vercel and confirm `https://marvelzhack.vercel.app/.well-known/assetlinks.json` returns your package name and fingerprint JSON.

### Step 4: Build the Signed APK and Play Store Bundle
```bash
npx @bubblewrap/cli build
```
This outputs:
- `app-release-signed.apk` — share directly with organizers/students or install via `adb install app-release-signed.apk`.
- `app-release-bundle.aab` — upload directly to Google Play Console.
