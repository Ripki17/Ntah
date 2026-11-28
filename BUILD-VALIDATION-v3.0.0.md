# Build validation v3.0.0

## Passed

- `cd backend && npm run check`
- `cd backend && npm run test:unit` — 129 passed, 0 failed.
- `cd hawiya-native && npm run check`
- `cd hawiya-native && npm test` — 10 passed, 0 failed.
- XML parse for all 145 Android XML files — 0 parse errors.
- `node --check` for Web app and backend/integration JavaScript is included in backend checks.
- Release ZIP integrity (`unzip -t`) and SHA-256 verification passed.

## Blocked / not executed

- `./gradlew :app:compileReleaseKotlin --no-daemon --stacktrace` was attempted. Gradle wrapper needed Gradle 8.13 from `services.gradle.org`, but DNS lookup failed with `java.net.UnknownHostException`. The task stopped before Android project configuration; Kotlin compilation is therefore unverified and no APK was created.
- `backend/tests/native-integration.mjs` syntax is checked, but its live two-account test needs a staging URL and credentials and was not executed.
- FCM actual delivery, Android document viewer, LiveKit/ TURN media paths, GIF provider and speech-transcription provider were not tested against production services.
