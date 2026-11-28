# Deploy quick start — R,K,A CHAT v2.8.3

## Before deployment
1. Back up the existing database/state directory, media volume, `.env`, Firebase service-account credential, TURN secrets, and Android signing keys.
2. Deploy to a staging copy first; preserve the configured `DATA_DIR` and `MEDIA_DIR`.
3. Install backend production dependencies using the repository's existing lockfile/deployment method.
4. Run `npm run check` and `npm run test:unit` from `backend/`.
5. Restart the backend using the existing process manager.

## FCM
- The existing native-protocol FCM worker remains the single delivery queue/worker.
- Configure `FCM_SERVICE_ACCOUNT_FILE` with a path readable by the service and make sure it points to a valid Firebase service-account JSON. The Firebase project is resolved by Google credentials unless the existing runtime configuration provides it.
- Do not commit or upload service-account keys into this archive.
- Register real Android push tokens and test disabled notifications, hidden previews, invalid-token cleanup, retries, and offline delivery.

## Android
1. Open `client-android/` in Android Studio with JDK 17 and the Gradle version declared in `gradle/wrapper/gradle-wrapper.properties`.
2. Run `:app:assembleRelease` where the Gradle distribution host is reachable.
3. Install on two staging accounts/devices and verify Inbox, thread, drafts, advanced search, album upload, and push delivery.
4. No new APK is included in this source archive because Android compilation was blocked in the current build environment.

## Important
- Roll out database changes only after backup. The new arrays are additive in the current JSON-backed state.
- The resumable upload API uses `DATA_DIR/uploads`; ensure that path is writable and protected with restrictive filesystem permissions.
- Do not switch production traffic until the two-account parity checklist passes.
