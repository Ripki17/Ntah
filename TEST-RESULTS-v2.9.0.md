# Test results — v2.9.0

## Automated checks completed

- Backend syntax/check: PASS.
- Backend unit tests: **119 passed, 0 failed**.
- HAWIYA syntax/check: PASS.
- HAWIYA unit tests: **10 passed, 0 failed**.
- Integration harness syntax: PASS.
- Android resource XML parsing: **144 valid XML files**.
- Updated `Net.kt` Kotlin grammar probe: no parser diagnostics; Android SDK, OkHttp/AndroidX dependencies and project type checking are not available from this probe.

## Integration cases added but not executed

- Two native users + Web JWT session list.
- Native 2 MiB resumable upload over multiple chunks.
- Repeated identical chunk is accepted idempotently.
- Media can be opened by the other conversation member after upload completion.
- Individual device revocation closes the native socket immediately.
- Logout-all invalidates the Web JWT and all remaining sessions.

These cases are in `backend/tests/native-integration.mjs`. They require a disposable staging environment and explicit `ALLOW_NATIVE_INTEGRATION_TESTS=yes`; the harness was not run against production or a live staging server in this session.

## Unavailable checks

- Android release Kotlin compilation and APK build (Gradle distribution DNS failure).
- Two physical Android devices and a browser doing real-time message/media interoperability.
- FCM provider sends with a valid service-account key and device push tokens.
- LiveKit SFU audio/video quality, TURN fallback and screen sharing on real networks.
- Payment provider webhooks, refunds and settlement (no provider integration exists in this source package).

Do not infer live integration success from unit tests or source inspection.
