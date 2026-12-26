# HackX Mobile App Guide (Installable PWA + Signed Android TWA APK)

HackX ships as an **installable Progressive Web App (PWA)** for Android and iOS, and includes a native **Android Trusted Web Activity (TWA)** Gradle project in `android-app/` to build a signed **Android `.apk`** and **Google Play `.aab`**.

## Why Trusted Web Activity (TWA) Instead of a WebView?
- **Google Sign-In works 100%:** Google blocks OAuth inside embedded Android WebViews (`Error 403: disallowed_useragent`). TWA runs inside full-screen Chrome with zero URL bar, so Participant and Organizer Google Sign-In work seamlessly.
- **Camera QR Check-In works natively:** Staff can scan team QR tickets on `/checkin` inside the app.
- **UPI & File Uploads work natively:** `upi://` payment links, receipt screenshot uploads, and certificate PNG/PDF downloads work identically to the web app.
- **Live Data Parity & Instant Updates:** Every deployment to `https://marvelzhack.vercel.app/` updates the mobile app live without rebuilding the APK.

---

## Option 1: Instant Install (Zero Build Needed)
- **Android (Chrome):** Visit `https://marvelzhack.vercel.app/`, tap the **Install App** prompt (or Chrome menu -> **Install app**).
- **iPhone / iPad (Safari):** Visit `https://marvelzhack.vercel.app/`, tap **Share -> Add to Home Screen**.
- Long-pressing the installed app icon on Android exposes 4 shortcuts: **My Pass**, **QR Check-in**, **Live Timer**, and **Admin**.

---

## Option 2: Build the Signed Android `.apk` & `.aab` from `android-app/`

### Prerequisites
- Java JDK 17+ (`JAVA_HOME` configured)
- Android SDK with `platforms;android-35` and `build-tools;35.0.0`

### Step 1: Configure Local SDK & Release Keystore (Gitignored)
Create `android-app/local.properties` pointing to your Android SDK, and generate a release keystore (never commit either file to Git):

```powershell
mkdir android-app\keystore
keytool -genkeypair -v `
  -keystore android-app\keystore\hackx-release.jks `
  -alias hackx-release `
  -keyalg RSA -keysize 2048 -validity 10000
```

Create `android-app/keystore.properties`:
```properties
storeFile=keystore/hackx-release.jks
storePassword=<your-keystore-password>
keyAlias=hackx-release
keyPassword=<your-key-password>
```

### Step 2: Get Your Signing Key SHA-256 Fingerprint
```powershell
keytool -list -v -keystore android-app\keystore\hackx-release.jks -alias hackx-release
```
Copy the `SHA256:` fingerprint (format `AA:BB:CC:...:FF`).

### Step 3: Remove the Browser URL Bar via Vercel Digital Asset Links
In **Vercel -> Project Settings -> Environment Variables (Production)**:
- `ANDROID_APP_PACKAGE_NAME` = `app.vercel.marvelzhack.twa`
- `ANDROID_APP_SHA256_FINGERPRINT` = `<your SHA-256 fingerprint>`

Redeploy Vercel and confirm `https://marvelzhack.vercel.app/.well-known/assetlinks.json` serves your package name and fingerprint.

### Step 4: Build the Signed APK (or Play Store AAB)
```powershell
pnpm run android:apk
```
Or directly via Gradle:
```powershell
cd android-app
.\gradlew.bat assembleRelease
# For Google Play Store (.aab):
.\gradlew.bat bundleRelease
```

The signed APK is output at `android-app/app/build/outputs/apk/release/app-release.apk`.

### Step 5: Publish on GitHub Releases & Link on the Website
1. Upload the signed APK to your GitHub Release (for example `HackX-2026-v2.2.0-release.apk`).
2. The website footer (**Download Android App**) and Android install banner (**Download APK**) link to `NEXT_PUBLIC_ANDROID_APK_URL`, defaulting to `https://github.com/Sargonitish/nextgenhackathonwebsite/releases/latest`.
3. Optionally set `NEXT_PUBLIC_ANDROID_APK_URL` in Vercel to the direct `.apk` asset download URL for one-tap downloads.
