# R,K,A CHAT v2.8.3 — Messenger Ecosystem Foundations

## Release focus

v2.8.3 expands the account-level productivity and conversation workflows, improves media delivery, and adds native Android entry points. It reuses capabilities that were already present in v2.8.2 instead of duplicating them. This is a source release; it is not a claim that every roadmap item is production-complete.

## Newly implemented

### Personal Inbox
- Added account-scoped Personal Inbox storage for notes, HTTPS links, saved messages, and files.
- Added create/list/update/delete operations.
- Added mark-done state and collection labels.
- Added Web Inbox dialog and Android Inbox sheet.
- Added save-message action in Android and Web message menus.
- Encrypted, view-once, deleted, and inaccessible messages are not copied into Inbox.

### Threads and message information
- Added conversation-member-scoped thread replies stored separately from the main timeline.
- Added thread list and reply endpoints with bounded replies and membership validation.
- Added Web and Android thread viewers and send-reply actions.
- Added participant-scoped message delivery information, respecting read-receipt settings.

### Advanced search and drafts
- Extended server-side message search with type, conversation, sender, and date filters.
- Added Web global search dialog and Android advanced search for the current conversation.
- Added server-side per-account draft synchronization between Web and Android.
- Draft references are validated against the same conversation.
- Search excludes inaccessible, deleted, encrypted, and view-once content.

### Media
- Added chunked resumable media upload sessions with ordered 2 MiB chunks, owner checks, expiry, cancellation, and final-size verification.
- Web upload now uses resumable chunks and shows overall album progress.
- Added Web multi-select media sending as album (photos) or file bundle (mixed media).
- Added Android multi-select gallery/album flow for 2–10 photos/videos and sends one album/file-bundle Rich message.
- Existing server MIME allowlist and media ownership validation remain authoritative.

### Notifications
- Reuses the existing single native-protocol FCM queue/worker for offline Android delivery; no second competing worker was added.
- Existing notification settings, preview privacy, retries, and invalid-token cleanup remain in place.
- FCM delivery requires a valid `FCM_SERVICE_ACCOUNT_FILE` and Firebase project resolution. Provider delivery is not certified without deployment credentials and real devices.

### Bot and ecosystem reuse
- Existing HAWIYA runtime, Bot API, marketplace, scheduled messages, reminders, communities, roles, forum, ICE configuration, push queue, and Proto registry are preserved.
- This release does not claim to complete Bot Group API, plugin sandbox, production E2EE, payment settlement, or Mini Apps runtime.

## Reused from v2.8.2 (not newly introduced here)
- Chat filters and per-account conversation preferences.
- Shared conversation themes and disappearing-message settings.
- Existing specialized Rich renderers and structured fallback.
- Existing Stories, sticker picker, voice note, native media viewer, group-call entry points, chat lock, and HAWIYA native integration.

## Known limitations
- Android Gradle compilation is not verified in this environment: the wrapper could not resolve `services.gradle.org` (`UnknownHostException`). No new APK is included.
- Live Android/Web two-account staging was not run.
- Android multi-select album currently accepts 2–10 images/videos. Uploads are bounded by the native client media-size limit; a failed album can leave already-uploaded media objects available until normal media cleanup.
- Android advanced-search results can identify server-side messages, but jumping to an older message still requires that message to be present in the local timeline cache.
- Web and Android Inbox/thread/draft flows need staging verification for reconnects and simultaneous edits.
- The existing FCM adapter is provider-dependent. No Firebase credentials are shipped in this source archive.
- Full-screen-share calls, TURN/SFU network-matrix certification, production E2EE/recovery, secure backup, normalized PostgreSQL migration, payment provider/settlement, CDN, and plugin sandbox remain separate workstreams.
- Rich renderer coverage is expanded but still not a bespoke native interactive component for every public Proto type.

## Validation
- Backend `npm run check`: PASS.
- Backend `npm run test:unit`: 104/104 PASS.
- Android layout XML parsing: all checked resource layouts parse.
- Android Gradle compile: BLOCKED before project configuration because `services.gradle.org` could not be resolved.
- APK: NOT BUILT.
- Two-account staging: NOT RUN.
