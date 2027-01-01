# Android build

The Android app is a thin native shell (`android/app/src/main/java/.../MainActivity.java`) around the exact web game in `web/index.html`.
All game logic stays in the tested JavaScript engine; the shell adds only: a locked-down WebView, native vibration, and Back-button handling.

## Build
    npm run build:web      # refresh web/index.html (the APK bundles this file)
    npm run build:apk      # = python3 -I android/build_apk.py  ->  android/build/right-of-way-debug.apk

Needs `python3`, a JDK 17+ (`javac`, `keytool`) and network access to Maven Central on the first run (about 150 MB, cached in `android/.cache`).
It does **not** need the Android SDK: the official SDK host is blocked in some environments, so the script assembles the toolchain from
Maven Central artifacts (aapt2 + framework resources from `org.apktool:apktool-lib`, `dalvik-dx`, `apksig`, Robolectric `android-all` as compile classpath).
Every download is SHA-1 verified against Central. Each build ends with an automatic audit (see below).

## Install on a phone
1. Copy `right-of-way-debug.apk` to the phone (or `adb install -r right-of-way-debug.apk`).
2. Open it; allow "Install unknown apps" for the app you opened it from when Android asks.
3. Launch "Right of Way". Progress and settings are stored on the device only. The app has no internet permission.

## What the build checks (every run)
VIBRATE is the only permission (no INTERNET) - version name/code from `package.json` (e.g. 0.6.0 -> code 600) - minSdk 24 / targetSdk 34 - launcher activity declared -
zip integrity - bundled `assets/index.html` is byte-identical to the browser-tested `web/index.html` - dex checksums valid and contains `MainActivity` + the `RowNative` bridge -
stored entries 4-byte aligned (required to load `resources.arsc` on Android 11+) - APK signature verifies (v2).
`npm test` additionally guards the sources (manifest permissions, WebView lock-down, bridge surface, no Java 8 language features) and `tools/e2e-web.cjs` exercises the
bridge contract (`RowNative.vibrate`, `__rowBack`) in a real browser.

## Signing and release
- The default key is an auto-generated **debug** key (in `android/.cache`, never committed). It is fine for sideloading and testing.
- For a real release create your own key and keep it safe (losing it means you cannot update the app):
      keytool -genkeypair -keystore release.p12 -storetype PKCS12 -alias row -keyalg RSA -keysize 2048 -validity 10000
      python3 -I android/build_apk.py --keystore release.p12 --alias row --storepass '<password>'
- **Google Play requires an Android App Bundle (.aab) for new apps**, not an APK. This script produces an APK only. An AAB needs bundletool
  (not available from the hosts reachable here) or the standard Gradle/Android Studio toolchain; the app is simple enough that this is a mechanical port.
- Before publishing: change the application id `app.rightofway.game` if you want your own namespace, add a privacy statement (the app collects nothing),
  and complete store listing/content-rating requirements.

## Not verified (be aware)
- **The APK has never been run.** There is no emulator or device in the build environment. Everything above is static/structural verification plus the
  browser-tested game. First launch on a real phone is the real test: check that the game loads, saves progress after closing the app, vibrates, and that Back behaves.
- Behaviour depends on the phone's Android System WebView version (Android 7.0+ is the floor; update WebView on old phones).
- Signed with the v2 scheme only (valid for Android 7.0+, which is minSdk). The bundled old `apksig` cannot produce v1 signatures on JDK 21.
- Launcher icon is a legacy square icon (no adaptive/themed icon yet). No tablet-specific or foldable testing. No Play-style crash reporting (by design: no telemetry).

## Quality-gate status (0.18.0, 2027-01-01)
| Brief item | Status | Evidence / reason |
|---|---|---|
| Application ID | `app.rightofway.game` (set in `AndroidManifest.xml`); whether it is the final production identity is an owner decision | not verified as deliberate by the owner |
| Version name/code | 0.18.0 / 1800 | build self-audit |
| Permissions | exactly VIBRATE; no INTERNET | build self-audit, `tests/android_static.test.js` |
| Back button on every screen and dialog | wired: `MainActivity.onBackPressed` calls `window.__rowBack()`; order dialog, targeting, running, screen, Home; e2e covers the function | covered in the browser, NOT VERIFIED on a device |
| Launcher icon | adaptive icon (vector: navy background, road crossing with amber priority diamond, inside the safe zone) plus legacy PNG fallback for API 24-25; packaged (`aapt2 dump badging` shows `mipmap-anydpi-v26/ic_launcher.xml`); rendered in circle, squircle and rounded masks in `docs/mockups/icon-preview.png` | not seen on a real launcher |
| Launch screen | navy window background and matching system-bar colours (`AppTheme`), so launch shows the game's colour instead of a white flash; no custom animated splash | Android 12+ shows its system splash using the icon; NOT VERIFIED on a device |
| Offline launch and gameplay | verified in headless Chromium (`tools/pwa-check.cjs`) and the page makes 0 network requests (e2e) | NOT VERIFIED on a device |
| Pause/resume, process recreation | saves are written at each result; recovery tested in the browser | NOT VERIFIED on a device |
| Signed release build | NOT AVAILABLE: no signing configuration supplied. The APK is debug-signed and for testing only | next action: owner supplies a keystore via the documented command |
| Physical-device test and device performance | NOT VERIFIED | no hardware here |

## What each kind of Android evidence does and does not prove (revised brief 15)
| Level | Meaning | Status |
|---|---|---|
| (a) Unsigned or release-variant compilation | the project compiles as a release variant | **NOT AVAILABLE**: the SDK-free builder produces one debug-signed variant only; there is no release variant to compile |
| (b) Signed release artifact verification | a release APK or bundle signed with the owner's key passes signature and audit | **NOT AVAILABLE**: no signing configuration supplied; never commit keys |
| (c) Physical-device installation and runtime verification | installed and exercised on a named device | **NOT RUN**: procedure in `docs/DEVICE_VERIFICATION.md` |
| (d) Store submission readiness | listing, policy, support contact, data-safety form, target API rules | **NOT ASSESSED**; the About screen says a support contact and store listing are still to be added |
What exists today is a debug-signed APK that builds, passes a static self-audit (permissions, version, alignment, dex, bundle identity) and is **not** evidence for (a) to (d).

