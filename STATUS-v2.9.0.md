# R,K,A CHAT v2.9.0 — Implementation status

## Implemented in this source package

- Server-side account sessions with expiry, active-session cap, revocation, audit events, and JWT session binding for updated login flows.
- Web security dialog for browser sessions and native Android device inventory; individual revoke and account-wide logout.
- Password recovery, device revoke, and logout-all invalidate related credentials; native WebSockets are closed when a device/account is revoked.
- Native Android media upload uses resumable 2 MiB chunks; old raw native media endpoint remains compatible.
- E2EE public-key directory one-time-prekey claims: authenticated requester device, idempotent request IDs, bounded claim history, requester rate limit, and no resurrection of consumed key IDs.
- Prior v2.8.3 Personal Inbox, threads, message info, advanced search, server-backed drafts, Web resumable uploads, and Android gallery album sending retained.
- Existing community/workspace membership, events, AutoMod, stage voice permissions, rich interaction families, group-call/LiveKit adapter, FCM queue, bot tools and HAWIYA native runtime retained.

## Validation

- `backend/npm run check`: PASS.
- `backend/npm run test:unit`: 119/119 PASS.
- `hawiya-native/npm run check`: PASS.
- `hawiya-native/npm test`: 10/10 PASS.
- `backend/tests/native-integration.mjs` syntax check: PASS. It has expanded two-account cases, but it was not run against a live staging server.
- Android resource XML parsing: 144/144 PASS.
- `Net.kt` parser probe: no Kotlin syntax/grammar diagnostics were reported; Android type resolution and app compilation remain unverified because Gradle distribution/dependencies were not available.
- Gradle 8.13 download: BLOCKED by DNS resolution failure for `services.gradle.org`.
- Release APK: NOT BUILT.

## Partial / needs real infrastructure or clients

- E2EE server primitives now support one-time-prekey claiming, but Android/Web clients do not yet run a complete, reviewed Signal Protocol session lifecycle. This is not production E2EE.
- Session management APIs and Web UI are implemented; native Android UI for managing every Web session is not verified. Android device revoke is exposed through existing device controls and backend APIs.
- Native resumable upload server/client code is present, but no physical-device upload/resume test has run.
- Community and Rich features have broad existing coverage, but custom renderers and interactions for every public message type are not complete.
- The codebase has a LiveKit/group-call adapter and clients, but SFU deployment, connectivity, media quality, TURN fallback, and Android-Web call QA remain deployment tasks.
- FCM requires Firebase credentials and real-device verification.

## Not completed / not production-certified

- Production Signal Protocol client integration, identity verification, Double Ratchet/PQXDH lifecycle, encrypted attachments, and E2EE backup/recovery.
- Normalized PostgreSQL schema migration, multiple backend writers, transactional domain writes, and tested cutover/rollback. Current PostgreSQL driver stores one JSONB runtime snapshot with a single-writer advisory lock.
- Production object storage/CDN, malware scanning, upload transcoding pipeline, and lifecycle/retention controls.
- Payment provider, payment webhook authentication, settlement, refunds, chargebacks, and reconciliation. Existing catalog/cart/order interactions are not a payment system.
- Full HAWIYA process/plugin sandbox, bot-to-bot and community/group API, and complete coverage of legacy WhatsApp-specific plugins.
- Mini Apps runtime, scoped app OAuth/permission prompts, iframe/native sandbox, and marketplace review/publishing flow.
- Full Video Note/Dual Camera/Sound Sticker capture/editor pipeline.
- Real two-account Android-Web staging and signed release APK.

## Deployment warning

Treat this package as a tested source update, not a production-certified APK. Back up `DATA_DIR` and keep `.env`, Firebase configuration, and the existing Android signing key outside the source replacement. Use a staging deployment before production rollout.
