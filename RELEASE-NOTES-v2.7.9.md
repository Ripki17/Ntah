# R,K,A CHAT v2.7.9 — Runtime Implementation Pass

This release makes targeted runtime changes on top of v2.7.8. It does not mark every WAProto/RKA schema entry as a public or complete feature.

## Implemented in source

- Typing and presence: shared visibility policy, sender/recipient typing preferences, throttling, Web Socket.IO presence integration, native privacy settings, Android preference controls, and immediate handling of `typing:false`.
- Stories/statuses: `everyone`, `contacts`, `selected`, and `only_me` audience enforcement in the shared policy; native status posting persists audience; story media can be image/video; views and likes notify the owner; story replies create a real `story_reply` message on the shared conversation timeline. Android and Web composer/settings can set common audience modes.
- Pin/star: server-side direct/group permission checks, pinned state in message/conversation responses, Web events and Android message persistence/sync; Web star/unstar now toggles against the per-account starred list and follows native state events.
- Community/workspaces: approval-based membership requests, manager-only request review and member removal, role hierarchy checks, audit events, and socket-room revocation.
- Push: persistent queue in the existing database state, scheduled worker, FCM HTTP v1 provider adapter, exponential bounded retry, disabled-category filtering, current-preference recheck, invalid/revoked token cleanup, account-deletion queue cleanup, per-account notification settings in Android and Web.
- Calls: REST/Web and native ICE configuration use the same tested helper; TURN credentials are short-lived and HMAC-derived from `TURN_SHARED_SECRET` (minimum 32 characters), with no static TURN password fallback; Android caller attempts up to two ICE restarts; Web LiveKit UI reports reconnect/reconnected events.

## Configuration notes

- FCM requires `FCM_SERVICE_ACCOUNT_FILE` pointing to a Firebase service-account JSON file and a valid Firebase project ID (or service-account project metadata). No real FCM delivery was possible in this environment.
- TURN requires `TURN_URLS` and `TURN_SHARED_SECRET` (at least 32 characters). TURN still needs a correctly configured and reachable TURN server/firewall. Static TURN username/password fallback is intentionally not advertised to clients.
- The FCM queue is persisted in the application's existing database state. Monitor dead jobs and provider errors after deployment; do not interpret `queued` as provider delivery success.

## Verification

- `npm run check`: passed.
- `npm run test:unit`: 80/80 passed, including push queue/retry/cleanup and ICE credential tests.
- Android Gradle/Kotlin build: not verified. Gradle 8.13 wrapper could not download because `services.gradle.org` was unresolved in this runtime.
- Two-account Android–Web staging: not run; no staging endpoint or device pair was provided to this environment.

## Remaining production blockers

- WebRTC media quality, ICE/TURN reachability, reconnect behavior, permissions, and cross-network/device matrix still require live staging tests.
- E2EE remains envelope/device-bundle scaffolding only. A vetted, interoperable cryptographic protocol/library integration, key lifecycle, multi-device identity, recovery UX, and independent security audit are still required. Do not label the current app end-to-end encrypted.
- Payment remains message/order/invoice data only. There is no connected payment processor, settlement, signed webhook workflow, or transaction reconciliation.
- Full production push delivery requires Firebase credentials, Android Firebase configuration, device permission checks, and observed delivery metrics.
- The full Proto catalog still requires per-family runtime ownership, tests, and device parity. Internal receipts, sync cursors, key distribution, and call signaling remain internal protocol events, not public message bubbles.
