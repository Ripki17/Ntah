# Test results — v2.8.2

## Backend

Command: `npm run check`

Result: PASS.

Command: `npm run test:unit`

Result: **97 tests passed, 0 failed**.

The new conversation preference policy tests cover safe defaults, rejection of invalid fields/themes, and merge behavior. Existing tests continue to cover pairing, permissions, message envelopes, Rich interactions, privacy, push queue policy, Story audience, live location policy, and related backend modules.

## Android resources

Python `xml.etree.ElementTree` parsed the modified layout files:
- `fragment_list.xml` — PASS
- `item_chat.xml` — PASS
- `activity_main.xml` — PASS
- `activity_chat.xml` — PASS

## JavaScript

The backend `npm run check` command validates `server.js`, the new preference policy, Web `app.js`, and the existing listed JS modules — PASS.

## Android Gradle

Command attempted: `./gradlew :app:compileReleaseKotlin --no-daemon --stacktrace`

Result: BLOCKED before Gradle can configure the project. The wrapper attempted to download `https://services.gradle.org/distributions/gradle-8.13-bin.zip`, then failed with `java.net.UnknownHostException: services.gradle.org`.

No claim of Android compilation or APK creation is made. The release ZIP does not include a newly built APK.

## Staging

No live server endpoint or two test accounts were available in this execution. REST/WebSocket behavior across real Android/Web sessions, FCM, media upload/playback, and Story visibility still require staging verification.
