# Build Validation — R,K,A CHAT 3.9.3

## Source and registry

- Backend package: 3.9.3
- Android client: versionCode 393, versionName 3.9.3
- Admin Android: versionCode 265, versionName 2.6.5 (unchanged)
- HAWIYA Native: 1.11.0
- Node.js Bot SDK: 1.6.1
- Public sendable types: 166
- Machine-readable schema definitions: 220 (166 sendable, 36 schema-only, 17 internal, 1 server-only)

## Checks executed

| Check | Result |
|---|---|
| Backend `npm run check` | PASS |
| Backend `npm run test:unit` | PASS — 188/188 |
| HAWIYA `npm run check` | PASS |
| HAWIYA `npm test` | PASS — 25/25 |
| Backend/HAWIYA message registry parity | PASS — 166/166 |
| Android/Admin XML parsing | PASS — 163 files |
| WAProto/RKA proto source copy comparison | PASS — public mirror matches source |
| ZIP archive integrity | PASS — archive CRC check completed; SHA-256 generated |

## Not verified / environment limits

- Android Gradle compilation was attempted with `:app:compileDebugKotlin --no-daemon`; Gradle 8.13 download failed because `services.gradle.org` could not resolve (`UnknownHostException`). No APK is included or claimed.
- `protoc` is not installed, so `.proto` edits were not compiled by protobuf compiler.
- No real two-account staging test or production deployment was performed.
- Standalone `kotlinc` could not compile Android source without the Android/AndroidX project classpath; no Kotlin parser diagnostics were detected, but this is not a substitute for Gradle compilation.

The source checks above are local automated checks only. They do not prove live server operation or device behavior.
