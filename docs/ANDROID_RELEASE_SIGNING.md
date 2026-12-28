# Merit Android Release Signing Guide

> **CRITICAL:** Never regenerate or replace `merit-release.jks`. Every future Android update must be signed with this exact keystore and alias, or Android will reject updates over existing installations.

## Signing Identity
- **Application ID / Package Name:** `com.deshbook.app`
- **Keystore Filename:** `merit-release.jks`
- **Secure Storage Location:** `~/.android/keystores/merit-release.jks`
- **Backup Location:** `~/.android/keystores/backup/merit-release.jks.bak`
- **Key Alias:** `merit-release`
- **Algorithm & Key Size:** RSA 2048-bit
- **Validity:** 10,000 days
- **Current Version:** `1.0.9` (`versionCode 10`)

## Gradle Configuration
`android/app/build.gradle` reads release signing credentials from `android/keystore.properties` (git-ignored).
Store the keystore password in a password manager; never commit it to Git or plaintext docs.

## Building a Future Signed Release APK
1. Ensure `android/keystore.properties` exists with `storeFile`, `storePassword`, `keyAlias`, and `keyPassword`.
2. Increment `versionCode` and `versionName` in `android/app/build.gradle`.
3. Run:
   ```bash
   cd android && ./gradlew assembleRelease
   ```
4. Verify the APK signature before publishing:
   ```bash
   apksigner verify --print-certs android/app/build/outputs/apk/release/app-release.apk
   ```

## Recovery Procedure
If the development machine changes, restore `~/.android/keystores/merit-release.jks` from the encrypted backup, verify its SHA-256 checksum, and recreate `android/keystore.properties`.
