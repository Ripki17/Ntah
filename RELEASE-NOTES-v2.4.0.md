# R,K,A CHAT v2.4.0 — release notes

## Added
- PostgreSQL runtime state adapter with import-on-empty and advisory lock for a single backend writer.
- LiveKit SFU group-call routes, Web group-call UI, and Android native group-call screen.
- WebSocket/Socket.IO call signaling bridge for native/browser one-to-one call events.
- Bot marketplace list/install and curated inline results in Web UI; bot SDK publishing helpers.
- Native live-location service and Web live-location flow carried forward.
- E2EE envelope and device-bundle validation scaffolding.

## Security and privacy
- No hidden developer/bot endpoint for browsing private chats. Moderation evidence is scoped to a user-submitted report, with admin actions audit-logged.
- E2EE is not active. The backend validates opaque envelope shapes but clients do not yet run a production Signal Protocol implementation.
- PostgreSQL is currently a JSONB single-writer compatibility store, not a normalized relational migration.

## Deployment requirements
- Node.js 20+, SMTP, HTTPS/WSS, strong secrets.
- PostgreSQL database and `DATABASE_URL` for PG mode.
- A separately deployed LiveKit SFU and server-only API secret for group calls.
- Android Studio/Gradle dependency resolution and real-device QA.

## Known limitations
- No verified 100% WhatsApp/Telegram/Discord parity.
- No production E2EE or encrypted attachment/key-recovery flow.
- Android/Web media interoperability and group-call capacity require integration/device testing.
- No APK build/signing or zero-critical-crash certification performed in this environment.
