# Android app

The Android app is the same web app wrapped with Capacitor 8. Everything in `src/` runs inside it. The `android/` folder is the native project (target API 36, minimum Android 7).

## Install the test app on your phone (no Android Studio needed)

Every push builds a test APK on GitHub.

1. Open the repo on GitHub, go to **Actions**, then **Android**, and open the latest green run.
2. Under **Artifacts**, download `cut-to-90-debug-apk` and unzip it on your phone (or download on your computer and copy `app-debug.apk` across).
3. Open `app-debug.apk` on the phone. Android asks to allow installs from that app (Files or Chrome): allow it once.

The test app is signed with a debug key, so you can't install the Play Store version over it later. Uninstall it first, which also deletes its data.

## Run it from Android Studio

1. Install Node 22 and Android Studio (any 2025 or later version), then open Android Studio once so it installs the Android SDK.
2. In a terminal:
   ```bash
   git clone https://github.com/Tejesh080/Cut-to-90.git
   cd Cut-to-90
   git checkout india-launch   # until the pull request is merged
   npm ci
   npm run android             # builds the web app and copies it into android/
   ```
3. In Android Studio choose **Open** and pick the `android` folder. Wait for Gradle sync to finish.
4. On the phone, turn on **Developer options** (Settings, About phone, tap Build number 7 times), then **USB debugging**. Connect by USB and accept the prompt.
5. Press **Run**. After changing code, run `npm run android` again and press Run.

## Create the upload key (once, before the first Play Store upload)

Google Play needs every release signed with your upload key. Create it on your own computer and keep it safe: if you lose it, Google can reset it, but that takes days.

```bash
keytool -genkeypair -v -keystore cut90-upload.jks -alias upload -keyalg RSA -keysize 4096 -validity 10000
```

Back the `.jks` file and both passwords up in your password manager. Never commit the file or paste the passwords into a chat.

Then add four secrets in GitHub (**Settings**, **Secrets and variables**, **Actions**, **New repository secret**):

| Secret | Value |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | output of `base64 -w0 cut90-upload.jks` (on Windows PowerShell: `[Convert]::ToBase64String([IO.File]::ReadAllBytes("cut90-upload.jks"))`) |
| `ANDROID_KEYSTORE_PASSWORD` | the keystore password |
| `ANDROID_KEY_ALIAS` | `upload` |
| `ANDROID_KEY_PASSWORD` | the key password |

From then on, every push to `main` also builds a signed `cut-to-90-release-aab`, ready to upload to Play Console.

## Before the first Play Store upload

- **App id.** `com.cutto90.app` in `capacitor.config.ts` and `android/app/build.gradle` is a placeholder. Change it once the name is final. After the first upload it can never change.
- **Version.** Raise `versionCode` in `android/app/build.gradle` by one for every upload, and keep `versionName` in step with `package.json`.
- **Icons.** `python3 scripts/make_android_icons.py` regenerates the launcher icons and splash from the barbell mark.

## What to check on a real phone

- The Android back button closes an open sheet first, then returns to Today, then leaves the app.
- The status bar and gesture bar never cover the header, tabs or the food sheet.
- Vibration on ticking a set, logging food, removing food and finishing a workout (Settings has an off switch).
- Barcode scanning asks for the camera only when you tap Scan.
- Technique videos play inside the app. They load through `https://cut-to-90.vercel.app/yt.html`, so they work once this branch is merged and deployed.
- Everything except videos and barcode lookups works in flight mode.

## Health Connect (steps)

The app reads the daily step count through `@capgo/capacitor-health`. The plugin's manifest declares every health permission it can use; `android/app/src/main/AndroidManifest.xml` removes all of them except `READ_STEPS`, and `scripts/check-permissions.mjs` fails the build if any other health permission is in the merged manifest. Health Connect needs Android 8 (API 26), so that is now the lowest Android version the app installs on (it was Android 7). On Android 14 and later Health Connect is part of the system and counts steps from the phone itself; on older versions the user needs the Health Connect app.
