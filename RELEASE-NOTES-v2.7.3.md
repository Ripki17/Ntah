# RKA CHAT v2.7.3 — Unified Message Protocol

- Expanded the single canonical `backend/protocol/rka-message.proto` with typed message payloads across messaging, media, stories, groups, channels, communities, bots, commerce, forms, sync, security metadata, presence and WebRTC call signaling.
- Extended the message capability catalog; all new entries remain schema-only or internal until end-to-end implementation and tests are complete.
- Kept the RKA schema independently designed and explicitly not wire-compatible with WhatsApp.
- Mirrored the canonical proto to the public developer protocol path.
- Version: backend 2.7.3; Android versionCode 273 / versionName 2.7.3.
