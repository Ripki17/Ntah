# Build validation v3.9.1

## Passed

- Backend `npm run check`: passed.
- Backend `npm run test:unit`: 182/182 passed.
- HAWIYA `npm run check`: passed.
- HAWIYA `npm test`: 24/24 passed.
- Android/Admin XML validation: 163/163 files parsed successfully.
- Backend/HawiYA public message registry parity: 151/151 types match.
- Generated developer schema: 205 definitions, 151 public sendable types; all 14 v3.9.0/v3.9.1 rich families present.

## Not verified in this environment

- Android APK / Kotlin compile: not completed. The wrapper requires Gradle 8.13 from `services.gradle.org`, but DNS resolution failed (`UnknownHostException`). No APK is included or claimed.
- Protobuf compilation: `protoc` is not installed. The RKA `.proto` source and field numbers were updated, but generated bindings were not rebuilt here.
- End-to-end staging test: `npm run test:integration` intentionally stopped at its guard because it requires a dedicated staging server and `ALLOW_NATIVE_INTEGRATION_TESTS=yes`. No production server, real Android device, or two-account live session was modified or tested.

## Notes

The active `.env` and runtime data were not changed by the update. The distributable archive excludes the active `.env`; it includes `.env.example` with placeholders. Preserve the production `.env`, data directory, media storage, signing configuration, and HAWIYA token vault during deployment.
