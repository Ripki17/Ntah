# R,K,A CHAT v2.7.0 — Major Feature Update

## Added

- Web Client can schedule plain-text messages for direct and group conversations.
- Scheduled messages are stored in the existing persistent `nativeSchedules` queue and delivered by the native-protocol background worker. The REST endpoints are `GET /api/scheduled-messages`, `POST /api/conversations/:id/scheduled-messages`, and `DELETE /api/scheduled-messages/:id`.
- Scheduling accepts timestamps from 30 seconds to one year in the future. Only the owner can list/cancel their pending schedules. Attachments, encrypted envelopes, and view-once text are not supported by this first Web scheduling flow.
- Added authenticated message search endpoint `GET /api/messages/search?q=...`, restricted to conversations where the requester is a member. Encrypted and view-once text messages are excluded from search results.
- Web composer now has a scheduling dialog.
- Android version metadata bumped to 2.7.0 / versionCode 270.

## Existing capabilities retained

The v2.6.5 feature set remains included: group capacity up to 1,500 (server-side cap), Web sticker reactions, community workspaces, channel polls, AutoMod, workspace voice/stage foundations, device registry, E2EE envelope scaffolding, and encrypted backup scripts.

## Not claimed as complete

- Production E2EE / Signal Protocol interoperability.
- Encrypted cloud backup with verified end-to-end key recovery.
- Dual Camera capture, shared themes, full recent-media suggestions.
- Android UI parity for Web sticker reactions and scheduled messages.
- Production-grade group calls across Android and Web.
- Browser integration, Android APK build, device QA, and load testing.

E2EE envelope handling and backup scripts are scaffolding/utilities, not proof that the complete messaging system is end-to-end encrypted. Do not advertise chats as E2EE until cryptographic protocol, key lifecycle, multi-device behavior, and independent security review are complete.
