# R,K,A CHAT v2.9.0 — Unified production-foundations update

This is one consolidated source update that rolls the planned v2.8.4–v2.9.0 work into a single package. It preserves the v2.8.3 codebase and adds the security, device-management, and Android media-transfer work that could be implemented and validated in this source environment.

## Added in the consolidated update

### Session and device security
- New server-side sessions with seven-day expiry, a maximum of 20 active sessions per account, bounded retention of revoked records, device metadata normalization, and activity timestamps.
- JWTs issued by the updated login flows carry a session ID. REST and Socket.IO authentication reject revoked/expired session IDs; when the 20-session cap evicts an older session, its already-open Socket.IO connections are disconnected too.
- New `GET /api/sessions`, `DELETE /api/sessions/:id`, `POST /api/auth/logout`, and `POST /api/auth/logout-all` routes.
- The Web security panel now lists browser sessions and linked Android devices; either can be revoked individually. Logout-all invalidates REST sessions, native device credentials, push tokens, E2EE public-device bundles, Socket.IO connections, and live native WebSockets.
- Password recovery also invalidates prior sessions and device credentials. Revocation and session lifecycle events are audit logged.
- Legacy JWTs without a session ID remain accepted until their existing expiry/auth-version checks reject them. They are marked as legacy in the sessions API rather than being falsely shown as tracked sessions.

### Android resumable uploads
- Android native media transfer now uses authenticated upload sessions and ordered 2 MiB chunks instead of one whole-file PUT.
- Upload init is idempotent by media ID; retry resumes at the server's `nextIndex`.
- Repeated chunks are accepted only when their bytes match the stored chunk. A conflicting retry is rejected.
- Completion verifies all chunk indexes and the exact combined file size, then commits the media record once.
- Upload sessions are owner-scoped, expire after 24 hours, and temporary chunk directories are cleaned up. The old `/media/:id` endpoint remains for older installed clients.

### E2EE key-directory lifecycle hardening
- Bundle listing no longer discloses the full one-time-prekey pool; it returns the public identity/signed-prekey material and remaining count.
- A new per-device claim endpoint consumes a single one-time prekey and requires the requester to have an active published E2EE device bundle.
- Claims use a caller-supplied stable request ID, return the same key on an idempotent retry, reject request-ID reuse by another device, and are rate-limited to 30 claims per minute per requester device.
- Re-publishing a bundle cannot resurrect already-consumed prekey IDs. Signed-prekey IDs and one-time-prekey IDs are range-checked.

### Integration and continuity
- The two-account integration harness now includes cases for device/session listing, native resumable upload with a duplicate-chunk retry, individual device revocation, and logout-all token invalidation.
- Existing RKA Inbox, threads, drafts, search, rich messages, community/workspace, group-call signaling, bot marketplace, HAWIYA, backup tooling, and FCM worker are retained from previous releases rather than duplicated.
- Android `versionCode` is 290 and `versionName` is `2.9.0`.

## API additions / behavior changes

- `GET /api/sessions` now returns `{ sessions, devices, legacyTokenActive }`.
- `DELETE /api/devices/:id` now also revokes associated server sessions and closes matching native WebSockets.
- `GET /api/e2ee/bundles/:userId` no longer returns the complete `oneTimePreKeys` array. Clients must use `POST /api/e2ee/bundles/:userId/:deviceId/claim` with `requestId` and `requesterDeviceId`.
- Android native uploads use `POST /media/uploads/init`, `PUT /media/uploads/:id/chunks/:index`, `POST /media/uploads/:id/complete`, and `DELETE /media/uploads/:id`.

## Validation summary

- Backend syntax/check script: PASS.
- Backend unit tests: 119/119 PASS.
- HAWIYA syntax/check: PASS; HAWIYA tests: 10/10 PASS.
- Android resource XML parsing: 144/144 PASS.
- Updated native integration harness syntax: PASS; live staging execution: NOT RUN.
- Android Gradle compile: BLOCKED before project configuration because the Gradle 8.13 wrapper download failed with `UnknownHostException: services.gradle.org`.
- APK: NOT BUILT / NOT INCLUDED.

## Important production boundaries

This release does **not** claim that all roadmap items are production-complete. Client-side Signal Protocol integration (X3DH/PQXDH, Double Ratchet, identity verification, encrypted attachments and recovery) is still incomplete; do not advertise the chats as end-to-end encrypted. PostgreSQL remains a single-writer JSONB snapshot bridge, not a normalized relational migration. Media is still stored on local disk, not a CDN/object store. Payment intents/provider webhooks/refunds/settlement are not integrated. LiveKit group calls require a deployed SFU and physical-device/network validation. HAWIYA is a separate bot runtime, not an OS/process-isolated plugin sandbox; the native Bot API remains limited compared with the full legacy plugin tree. Mini Apps runtime and full Android/Web renderer parity are not certified.

See `STATUS-v2.9.0.md`, `PARITY-MATRIX-v2.9.0.md`, `MIGRATION-v2.9.0.md`, `TEST-RESULTS-v2.9.0.md`, `BUILD-VALIDATION-v2.9.0.md`, and `DEPLOY-QUICKSTART-v2.9.0.md`.
