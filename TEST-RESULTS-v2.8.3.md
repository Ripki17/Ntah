# Test results — v2.8.3

## Backend
- `npm run check` — PASS.
- `npm run test:unit` — **104 passed, 0 failed**.
- Coverage includes Personal Inbox validation, thread reply policy, resumable upload chunk sizing/ordering, message schema, Rich interaction authorization, privacy, conversation preferences, notification queue policy, FCM/ICE-related policy, scheduled messages, communities, bot pairing, and related modules.

## Static source checks
- Web `app.js` is included in `npm run check` — PASS.
- Modified Android layouts and existing app XML resources were parsed with Python XML parser — see `BUILD-VALIDATION-v2.8.3.md`.
- Release metadata: backend package version 2.8.3; Android client versionName 2.8.3 / versionCode 284.

## Android build
- Attempted: `./gradlew :app:compileReleaseKotlin --no-daemon --stacktrace`.
- Result: BLOCKED at wrapper download because `services.gradle.org` resolves to `UnknownHostException` in this environment.
- Android compilation: NOT VERIFIED.
- APK: NOT PRODUCED.

## Integration / staging
- Live two-account Android/Web test: NOT RUN.
- Real FCM device delivery: NOT RUN; Firebase credentials are not bundled.
- TURN/SFU multi-network call test: NOT RUN.
