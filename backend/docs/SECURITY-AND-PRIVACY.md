# Security and privacy notes

## Account separation

- Native profile bootstrap is based on explicit contact, conversation/group, and relevant channel relationships; it no longer returns the global user directory.
- Exact ID/username lookup is required. A lookup adds the target only to the requesting user's contact book; it is not reciprocal.
- Android stores preferences per account namespace and uses separate SQLite files by user ID. Media and avatar files are stored in account-specific directories.
- JWTs, native device tokens, and bot tokens are separate credentials. New v2.9.0 user JWTs are bound to a server-side seven-day session ID; HTTP and Socket.IO check the session record on each connection/request. Single-session revocation and account-wide logout are available. Native device revocation is checked on native HTTP and WebSocket authentication; active native sockets are also closed on revocation. Legacy JWTs without a session ID remain valid until their previous expiration or account auth-version change, so they are not individually revocable.

## Email OTP

- Configure SMTP before enabling permanent email accounts.
- Never commit `.env`, SMTP credentials, Firebase service account JSON, JWT secrets, database backups, or bot tokens.
- Use a mailbox app password where supported. Require TLS at the SMTP provider.
- Use a strong random `JWT_SECRET` (at least 32 characters; 64+ random hex chars recommended).
- Set reverse proxy rate limits and keep Node.js updated.

## Moderation privacy

The server currently stores ordinary message content in a form the service can process. TLS/WSS is transport protection, not E2EE; an operator with privileged access to the server/database may technically access stored content. The application does not provide a covert endpoint or developer bot scope for staff to browse every private chat. Moderation evidence is attached only when a user submits a report referencing a message they can access. Keep this boundary, restrict admin access, audit moderation actions, publish a clear privacy policy, and define retention periods before production.

## Encryption and backups

TLS protects data in transit; v2.9.0 hardens the public key directory with requester-authenticated, idempotent, rate-limited one-time-prekey claims and consumed-key preservation, but the clients still do **not** implement production end-to-end encryption. The server continues to store normal chat messages in application-readable form. Do not advertise E2EE until cryptographic protocol integration, key lifecycle, multi-device sync, encrypted attachments, recovery, interoperability tests, and independent review have been completed. Backups must be encrypted at rest, access-controlled, and restore-tested. Email recovery restores account access, not an E2EE recovery key.

## Limits

- The v2.9.0 key-directory claim endpoint is only a server primitive. It does not implement X3DH/PQXDH, Double Ratchet, authenticated identity verification, encrypted attachments, secure key backup/recovery, or a complete cryptographic client. The existing server can still process ordinary message content.
- Native Android uploads use owner-scoped 2 MiB resumable chunks, but media is still committed to local disk. Object storage/CDN, malware scanning, transcoding, and production retention pipelines are separate work.

The JSON database is a single-process, small-deployment store. PostgreSQL mode now provides runtime persistence through a single-writer JSONB compatibility snapshot; it is not yet normalized or multi-writer. Back up before upgrading. For production scale, finish the normalized PostgreSQL migration and object storage with migrations, transactions, retention controls, and tested restore procedures.

The web client is a functional browser client, not a feature-complete replacement for Android or feature parity with WhatsApp/Telegram/Discord. LiveKit SFU group calls need an independently deployed SFU; WebRTC signaling is not itself a media relay. Push notifications require owner-managed Firebase configuration. The app updater still requires a signed release APK and a published version manifest.
