# Build Validation — R,K,A CHAT v3.9.2

## PASS

- Backend `npm run check` — PASS.
- Backend `npm run test:unit` — **185/185 PASS**, 0 failed.
- HAWIYA `npm run check` — PASS.
- HAWIYA `npm test` — **25/25 PASS**, 0 failed.
- Registry parity — backend and HAWIYA both expose **158/158** public sendable types; exact list comparison PASS.
- Machine-readable schema — **212** definitions: 158 sendable, 36 schema-only, 17 internal, 1 server-only.
- XML validation — **163/163** Android/Admin XML files parsed successfully.
- RKA protobuf public mirror — exact file match PASS.
- Secret-file scan — no `.env` active file, Android signing key (`.jks`/`.keystore`), `.pem`, `.p12`, `adc-credentials.json`, or `service-account*.json` found in the release source tree.
- Release source ZIP integrity and SHA-256 — checked after packaging.

## Not verified / blockers

- Android APK was **not built**. Gradle 8.13 distribution is not available in the local Gradle cache; downloading the wrapper distribution from `services.gradle.org` failed because the build environment could not resolve the host. Android source is included, but this archive is not an APK.
- `protoc` is not installed. `backend/protocol/rka-message.proto` and its public mirror were reviewed for text-level consistency and exact mirror parity, but generated protobuf bindings were not compiled here.
- No real two-account Android/Web staging test was run. Per-recipient version fallback is unit-tested at backend level, not live-device verified.
- No VPS, DirectAdmin, or Pterodactyl deployment or service restart was performed.

## Test commands

```bash
cd backend
npm run check
npm run test:unit

cd ../hawiya-native
npm run check
npm test
```

A passing unit suite does not replace Android device tests, a protobuf compiler run, or a staging deployment.
