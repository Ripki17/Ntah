# R,K,A CHAT v2.1.0 — source foundation release notes

## Added
- Per-account Android SharedPreferences, SQLite, media, avatar, interactive-message cache, and channel notification/read-state namespaces.
- Guest-to-email account upgrade with OTP; permanent account registration/login and email OTP recovery.
- Account session versioning and native device reactivation after a successful email/password re-login.
- Browser Web Client with email auth, exact user lookup, direct chats, media uploads, image/PDF previews, basic location sharing, `@username`/`@user-id` profile previews, invite links and reporting.
- Native Android mention links that show a profile preview and ask before adding a contact.
- Hashed group invite codes with expiry, usage limits, revocation and admin-only creation.
- Moderation categories in Android, Web and native protocol, limited submitted-message evidence, moderator-controlled user tags and appeal endpoints.
- R,K,A-specific bot SDK/template documentation.
- Admin Android moderation tag editor.
- SHA-256 validation in Android APK updater when a checksum is provided.
- AES-256-GCM encrypted backup/restore scripts for backend data and media.

## Security notes
- No covert admin endpoint for browsing all private message history.
- No automatic accusation tags based solely on report volume.
- E2EE is not implemented; do not claim it is.
- Web browser QR linking is not implemented yet; users can sign in with their permanent email account.

## Validation
- Backend JavaScript syntax checks passed.
- Android compilation, device runtime QA, SMTP integration, and full server integration test remain unverified in the available environment.
