# R,K,A CHAT 3.9.5 — Build Validation

## Hasil lokal

- Backend `npm run check`: PASS.
- Backend `npm run test:unit`: 195/195 PASS.
- HAWIYA `npm run check`: PASS.
- HAWIYA `npm test`: 26/26 PASS.
- Backend ↔ HAWIYA public bubble registry: 168/168 exact match.
- Machine-readable schema: 220 definitions; 168 sendable, 3 action-sendable, 5 specialized-sendable, 19 schema-only, 17 internal, 8 server-only.
- XML resources: 163/163 Android/Admin XML files parse successfully.
- JSON schema parses and reports client version code 395.
- Full source ZIP CRC/integrity and SHA-256 are checked during packaging.
- New regression tests cover early route registration, pin authorization/limits, rejection of private message classes, and authenticated-only specialized operations.

## Tidak terverifikasi dalam lingkungan ini

- Android APK/AAB belum dibangun. Gradle 8.13 distribution tidak dapat diunduh karena DNS untuk `services.gradle.org` tidak tersedia pada lingkungan build.
- `protoc` belum tersedia; `.proto` source and public copy were updated and inspected, but not compiled by the protobuf compiler.
- No live staging test with two user accounts, push provider, or deployment to production was run.
- Unit tests use local/mock fixtures and do not prove production runtime availability.

## Kesimpulan

Source, Node.js syntax checks, focused backend/HAWIYA unit suites, registry parity, and XML parsing passed. Treat this deliverable as a full source package; it is not a signed APK or a production deployment.
