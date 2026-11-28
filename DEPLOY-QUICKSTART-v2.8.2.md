# Deploy quick start — R,K,A CHAT v2.8.2

## Backend/Web

1. Back up the current application directory and database/state files.
2. Deploy the `backend/` source using the existing production environment configuration.
3. Preserve the existing persistent data directory and media volume.
4. Install production dependencies with `npm ci --omit=dev` when a lockfile is present, otherwise follow the repository's existing dependency procedure.
5. Run `npm run check` and `npm run test:unit` before starting the service.
6. Start the service using the existing process manager.
7. Open Web and verify filters, chat preferences, shared themes, and Story viewer with two staging users.

## Android

1. Open `client-android/` in Android Studio using JDK 17 and the Gradle wrapper version specified in `gradle/wrapper/gradle-wrapper.properties`.
2. Resolve dependencies and run `:app:assembleRelease` in an environment that can access the Gradle distribution host.
3. Install the release build on two test devices/accounts before production rollout.

## Important

- The Android APK is not included because compilation could not be completed in the current environment.
- Do not replace a production service until staging verifies preference sync, unread state, Rich interactions, media, Story, and reconnect behavior.
- Existing secrets, Firebase credentials, TURN secrets, and signing keys must remain in the deployment secret store; do not put them in the ZIP or source control.
