# Build Validation — R,K,A CHAT v3.8.0

## Passed checks

- Backend `npm run check`: passed.
- Backend `npm run test:unit`: **169/169 passed**.
- HAWIYA `npm run check`: passed.
- HAWIYA `npm test`: **23/23 passed**.
- Backend public schema: **191 definitions** (`137 sendable`, `36 schema_only`, `17 internal`, `1 server_only`).
- Backend ↔ HAWIYA registry parity: **137/137 exact match**; no missing or extra type.
- Android XML parse: **161/161 valid**, zero parse errors.
- `backend/protocol/rka-message.proto` and `backend/public/protocol/rka-message.proto`: byte-identical copies.
- Release ZIP integrity and SHA-256: verified after packaging.

## Not claimed / environment limitations

- Android APK compilation was attempted with Gradle 8.13 but could not proceed because the build environment could not resolve `services.gradle.org` (`UnknownHostException`). No APK is claimed as produced.
- `protoc` is not installed in the environment. The RKA `.proto` source was inspected and mirrored, but protobuf compiler validation is not claimed.
- Native end-to-end tests require a separate staging server and test accounts; they were not run against production.
- Production deployment, VPS changes, and Pterodactyl restart were not performed.

## Source contract

`backend/protocol/rka-message.proto` and `backend/public/protocol/rka-message.proto` are RKA-owned schema definitions. WAProto is used as a community-extracted feature reference, not as a wire-format compatibility promise.
