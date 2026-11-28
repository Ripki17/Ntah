# v3.0.5 implementation status

## Implemented in this source package

- Shared Rich presentation contract is generated for public user-visible message types and legacy messages can be normalized without changing their semantic type.
- Ordinary plaintext messages automatically use the Web Rich text renderer and Android Rich text binder.
- Web rich text formatting escapes user input before emitting markup, supports inline styles, headings, quotes, bullet lists, URL linking, and existing handle lookup.
- Android message rows show one shared `RKA · KIND` header while keeping purpose-built media, interactive, and structured content renderers.
- REST message history responses and generic realtime message events strip view-once text from the recipient's duplicate Rich presentation metadata.
- Encrypted messages receive no plaintext Rich presentation; Web displays an opaque secure-message placeholder.
- Server runtime schema, static developer schema, backend `.env.example`, and release documentation are updated for the active backend origin.
- Android `server.properties` contains the supplied HTTPS base URL.

## Carried forward from v3.0.0

Messaging, recurring scheduling, edit revisions, multiple pinning, folders, unread filters, privacy-aware forwarding, drafts, transcription routes; public handles, mutual discovery, channel discovery, events, RSVPs, LiveKit audio-room foundations; sticker packs, GIF/FFmpeg tools, media albums, document preview/version APIs; HAWIYA native runtime.

## Not verified / still external

- Gradle/Kotlin compilation and signed APK: blocked because Gradle 8.13 could not be downloaded (`UnknownHostException: services.gradle.org`).
- Live backend health endpoint, CORS and WebSocket: DNS to `rkachat.rkadesignpanel.my.id` could not be resolved from this environment. Do not interpret this as proof the host is down.
- Two-account Android/Web staging and real device tests.
- E2EE full client protocol (Signal Protocol/Double Ratchet), encrypted backup/recovery, independent security audit.
- PostgreSQL relational migration and multi-writer deployment; object storage/CDN; production TURN/SFU; FCM sender credentials; third-party Tenor/transcription integrations.
- Some advanced Proto types still rely on a safe generic renderer where a dedicated control-specific UI is not present.

## Compatibility note

Presentation metadata is additive. The semantic message type and existing native wire codes remain unchanged. Existing records are normalized in memory; this release does not rewrite the user's message database.
