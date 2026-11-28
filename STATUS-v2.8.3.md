# R,K,A CHAT v2.8.3 — Status

## Implemented in source
- Account-scoped Personal Inbox REST APIs and storage.
- Web Personal Inbox UI and Android Inbox sheet.
- Save message to Inbox actions on both clients.
- Member-scoped thread reply API and Web/Android thread workflows.
- Message delivery-info API and Web dialog; Android retains native receipt information UI.
- Extended server-side search filters (text, type, conversation, sender, date).
- Web global search dialog and Android in-conversation advanced search.
- Per-account draft storage and Web/Android draft synchronization.
- Chunked resumable upload API with 2 MiB chunk validation, ordered upload, owner checks, cancellation, expiry, final size verification.
- Web resumable uploads, album/file-bundle selection, and aggregate progress.
- Android gallery multi-select for 2–10 images/videos and Rich album/file-bundle sending.
- Existing FCM worker retained as the single queue/worker; provider credentials remain external.

## Validation
- Backend syntax check: PASS.
- Backend unit tests: 104/104 PASS.
- Android Gradle compile: BLOCKED on Gradle wrapper download (`UnknownHostException: services.gradle.org`).
- Android APK: NOT PRODUCED.
- Android/Web two-account staging: NOT RUN.

## Partial / not production-certified
- Android advanced search can locate recent locally cached messages; older server-only results are not automatically loaded into the local timeline.
- Draft and thread realtime/reconnect behavior require staging.
- Album sending exists for 2–10 selected images/videos; no full video editor, trimming, Dual Camera, sound sticker capture, or complete video-note capture is certified.
- Existing Story/Status tools are reused; full Story editor/viewer parity and audience workflows need staging.
- Rich type support still uses specialized renderer families plus structured fallbacks. It is not a bespoke UI/interactions implementation for every Proto type.
- FCM provider delivery needs `FCM_SERVICE_ACCOUNT_FILE`, valid Firebase configuration, device tokens, and real-device verification.
- Android–Web feature parity remains partial.

## Not implemented / not certified
- Production E2EE lifecycle and audited multi-device key management.
- Secure backup/recovery.
- Production payment processor, chargeback/refund lifecycle, and settlement.
- Relational PostgreSQL migration with tested rollback/cutover.
- Media CDN and production object storage.
- TURN/SFU call quality certification and screen sharing.
- Full HAWIYA plugin sandbox, bot-to-bot/group APIs, and full Mini Apps runtime.

## Safety and privacy
- Personal Inbox is private to its owning account.
- Thread replies require conversation membership.
- Search is scoped to conversations the requesting account can access.
- Encrypted and view-once content is excluded from search and saved-message copying.
- No hidden developer access or private-chat monitoring backdoor is introduced.
