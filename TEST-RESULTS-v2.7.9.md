# Test results — R,K,A CHAT v2.7.9

Executed in the provided build environment on 2026-11-25.

| Check | Result |
|---|---|
| Backend `npm run check` | PASS |
| Backend `npm run test:unit` | PASS — 80 tests, 0 failures |
| Web client JavaScript syntax (`node --check backend/public/web/app.js`) | PASS (also included in `npm run check`) |
| Android `:app:compileDebugKotlin` | NOT VERIFIED — Gradle 8.13 wrapper download failed because `services.gradle.org` could not be resolved (`UnknownHostException`) |
| Native/API staging integration | NOT RUN — no staging URL/device pair was available; the integration script requires explicit opt-in |
| Live FCM delivery | NOT RUN — requires Firebase service account and real registered devices |
| Live TURN/WebRTC media matrix | NOT RUN — requires a reachable TURN service and multiple real devices/networks |

The 80 unit tests include policy and helper-level coverage for presence privacy, typing throttling, community membership decisions, pin permissions, story audience rules, FCM queue/retry/token cleanup, and ephemeral TURN credential generation. They do not replace cross-device staging tests.
