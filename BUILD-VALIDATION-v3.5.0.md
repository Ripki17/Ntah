# Build Validation — v3.5.0

## PASS

- Backend `npm run check`.
- Backend `npm run test:unit`: **162/162 PASS**.
- HAWIYA `npm run check`.
- HAWIYA `npm test`: **23/23 PASS**.
- Backend sendable type count: **121**.
- HAWIYA sendable type count: **121**; exact parity test passes.
- Machine-readable schema: **175 definitions** (121 sendable, 36 schema-only, 17 internal, 1 server-only).
- Android Client + Admin XML parse: **163/163 PASS**.
- JavaScript syntax checks for backend, web renderer, SDK, and HAWIYA.
- Website docs scan: **no HTML links to `.md` files found**.
- ZIP contents scanned for active `.env`, token vault, signing key and session artifacts before release packaging.

## Android build limitation

The Android Gradle compile was attempted with `./gradlew :app:compileDebugKotlin --no-daemon --stacktrace`. The Gradle 8.13 wrapper failed before compilation because `services.gradle.org` could not be resolved (`java.net.UnknownHostException`). Consequently, **no APK is claimed as built**. The Android source is included; compile/release APK must be run in a network-enabled CI/Android environment.

## Protobuf compiler limitation

`protoc` is not installed in this environment. The `rka-message.proto` source was reviewed for unique extension enum values, message payload declarations and `Message.oneof` fields, but it was **not compiled with protoc** here.

## Deployment limitations

- No live VPS/Pterodactyl deployment or service restart was performed.
- No staging end-to-end message delivery against a production backend was performed.
- External media players and client-side behavior require device/browser validation.
