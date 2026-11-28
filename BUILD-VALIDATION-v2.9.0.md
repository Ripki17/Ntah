# Build and validation — v2.9.0

| Check | Result |
|---|---|
| Backend `npm run check` | PASS |
| Backend `npm run test:unit` | PASS — 119/119 |
| HAWIYA `npm run check` | PASS |
| HAWIYA `npm test` | PASS — 10/10 |
| Native integration harness `node --check` | PASS |
| Android resource XML parse | PASS — 144/144 |
| Kotlin source parser probe for updated `Net.kt` | No Kotlin grammar/parse diagnostics; full type resolution not established |
| Android Gradle `:app:compileReleaseKotlin` | BLOCKED before project configuration |
| APK | NOT BUILT / NOT INCLUDED |
| Live two-account Android–Web staging | NOT RUN |
| Physical-device resumable upload | NOT RUN |
| FCM real-device delivery | NOT RUN |
| LiveKit/SFU network/media QA | NOT RUN |

## Android build blocker

The Gradle wrapper attempted to download `https://services.gradle.org/distributions/gradle-8.13-bin.zip` and failed with:

`java.net.UnknownHostException: services.gradle.org`

This occurs before Gradle configures the project. It does not establish whether the app source compiles. Run the release compile in Android Studio or CI with Gradle 8.13 and dependencies available, then sign with the existing release keystore. Do not distribute an APK from this source package.
