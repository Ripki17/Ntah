# Status v2.7.9

## Local source verification

| Area | Source status | Verification boundary |
|---|---|---|
| Typing/presence | Implemented privacy policy, sender/receiver checks, throttle, Web and native event paths, Android UI and stop-event handling | Unit tests and syntax pass; live reconnect/two-device behavior still needs staging |
| Stories | Audience policy, media kind, view/like event, `story_reply` REST action; Android/Web path changes | Unit policy tests and syntax pass; media upload and cross-client flows need staging |
| Pin/star | Conversation permission, pin state response/events, native/Web sync; Web star/unstar toggle now uses the per-user starred list | Existing route/client changes plus unit policy tests; device parity needs staging |
| Push | Persisted queue, FCM provider adapter, retry, notification categories/settings, token cleanup | Mock/provider-independent unit tests only; no credentials or live FCM delivery verified |
| Community/workspace | Join approval, manager decisions, role-limited removals, audit and room cleanup | Membership/permission unit tests pass; live moderator/removed-member multi-tab tests need staging |
| WebRTC | Shared ICE helper on native and REST/Web, ephemeral TURN credentials, Android bounded ICE restart, Web LiveKit reconnect status | ICE helper tests pass; no real TURN server, media devices, or cross-network test run |
| E2EE | Not production-ready | Envelope validation is not a cryptographic messaging protocol; independent security work remains |
| Payment | Not implemented as a live payment processor | Current order/invoice records are not settlement or payment authorization |

## Test results

- Backend `npm run check`: passed.
- Backend `npm run test:unit`: **80 passed, 0 failed**.
- Android `:app:compileDebugKotlin`: not completed because the Gradle 8.13 wrapper download failed with `UnknownHostException: services.gradle.org`.
- `npm run test:integration`: intentionally not run because it requires an explicit staging URL and opt-in environment flag; it creates test users and data.

## Deployment gate

Do not deploy and announce all-proto production parity yet. Configure FCM and TURN, deploy to an isolated staging database, then run the existing `backend/tests/native-integration.mjs` with two test accounts plus a real Android/Web device pair. E2EE and payments need separate provider/library decisions and security review before activation.
