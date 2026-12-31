# NETBANK X — Android Build, PC Bridge & Test Guide

This repository contains the complete **NETBANK X** web/PWA application by **ANSH APPS** plus a Capacitor configuration (`capacitor.config.ts`) and GitHub Actions workflow (`.github/workflows/android-debug-apk.yml`).

> **Important Note on Environments**
> The cloud sandbox used to build this web app does **not** include the Android SDK or Gradle, so a compiled `.apk` binary cannot be produced directly inside the browser preview. Push this project to GitHub to let GitHub Actions compile `app-debug.apk`, or open the synced `android/` folder in Android Studio.

## Option 1 — Build Debug APK on GitHub Actions (No Local Android Studio Required)
1. Push or sync this repository to GitHub.
2. Open the **Actions** tab and run **Build Android Debug APK**.
3. When it finishes, download the **`netbank-x-debug-apk`** artifact (`app-debug.apk`).

## Option 2 — Build Locally in Android Studio
```bash
npm install
npm run build
npm install --no-save @capacitor/core @capacitor/cli @capacitor/android
npx cap add android
npx cap sync android
npx cap open android
```
Inside Android Studio, run **Build → Build Bundle(s) / APK(s) → Build APK(s)**.

## Release Signing (Never Commit Passwords)
For Google Play release bundles (`.aab`), configure signing **only** using Android Studio's keystore wizard or GitHub repository secrets:
- `ANDROID_KEYSTORE_BASE64`
- `ANDROID_KEYSTORE_PASSWORD`
- `ANDROID_KEY_ALIAS`
- `ANDROID_KEY_PASSWORD`

## Android Permissions (Only When Adding Native Radio Plugins)
- `INTERNET`, `ACCESS_NETWORK_STATE` (WebRTC / room signaling)
- `RECORD_AUDIO` (optional — Walkie-Talkie PTT)
- `CAMERA` (optional — QR pairing scanner)
- `BLUETOOTH_SCAN`, `BLUETOOTH_CONNECT`, `NEARBY_WIFI_DEVICES`, `NFC` (only if native Bluetooth / Wi-Fi Direct / NFC plugins are added)

## Option 3 — Windows PC Bridge (Local Network Companion)
1. Open **PC Bridge** inside **NETBANK X**, approve shared folder access, and download **`netbank_pc_bridge.py`**.
2. On Windows with Python 3.8+ installed, run:
   ```bash
   python netbank_pc_bridge.py
   ```
3. The script serves only `./netbank_shared` on your local network and authenticates requests with your pairing token (no cloud server required).

## Two-Device Verification Checklist
- [ ] Open the app on Device A and Device B using the same Room ID (or scan QR).
- [ ] Verify both devices appear in **Nearby Devices**.
- [ ] Send a file via **Transfers** and confirm SHA-256 verification badge.
- [ ] Test **AI Assistant** local search, summarizer, and folder suggestions (and toggle it off/on).
- [ ] Translate a core English/Hindi phrase in **Translator** and confirm unmatched-word warning for non-dictionary words.
- [ ] Run the live RTT ping check and permission status scan in **Network Doctor**.
- [ ] Create and run a rule in **Automation** (verify confirm prompt on sensitive cleanup actions).
- [ ] Capture a voluntary location pin in **Explorer**, stop sharing immediately, and export/import the JSON pack.
- [ ] Export an AES-256-GCM encrypted backup in **Smart Backup** and test restoring it with the passphrase.
- [ ] Pair with Windows using **PC Bridge** (`netbank_pc_bridge.py`).
- [ ] Play a live **Tic-Tac-Toe** round in **Arcade** and verify sync in **Live Studio**.
- [ ] Test **Slideshow**, **Metadata Viewer**, **Image Compressor**, and **ZIP Archive Builder** in **Creative Studio X**.
