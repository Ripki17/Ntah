# Build validation v3.0.8

- `backend/npm run check`: PASS.
- `backend/npm run test:unit`: 143/143 PASS.
- `hawiya-native/npm run check`: PASS.
- `hawiya-native/npm test`: 10/10 PASS.
- All Android resource XML files were parsed with Python `xml.etree.ElementTree`: 156/156 valid.
- The local container has no installed `gradle` command and no cached Gradle 8.13 wrapper distribution, so a Kotlin/Gradle compile cannot be truthfully claimed here. No APK is included.

Run the release build in the user's GitHub Actions environment (Java 17 + Android SDK):

```bash
cd client-android
chmod +x ./gradlew
./gradlew assembleRelease --no-daemon --stacktrace
```

Then install the produced APK on at least one physical Android device. Verify the list screen, chats, dialogs/sheets, profile/settings, auth/recovery, workspace/channel, media studio, and one-to-one/group audio/video calls.

For the specific TLS failure from the submitted screenshots, check the actual server-side `LIVEKIT_URL`. It must be `wss://` and the TLS certificate SAN must cover the exact host. Never bypass certificate verification.
