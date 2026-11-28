# R,K,A CHAT v2.7.2 — Message Protocol Expansion

- Expanded the RKA-owned Protobuf schema to 53 message enum variants and associated payload structures.
- Added a machine-readable schema catalog with status and capability metadata.
- Added an interactive developer schema explorer and protocol coverage mapping against the WAProto feature taxonomy.
- Added safe generic Web previews for several structured payload families.
- Expanded RKA linked native companion-device cap from two to four; retained primary-device approval, short-lived pairing code, and per-device revoke.
- Documented shared backend + realtime event synchronization model.
- Bumped Android version to 2.7.2.

Important boundaries:
- Schema coverage is not the same as server/API implementation. Only text, image, video, audio, document, and sticker remain enabled for public bot sending.
- Existing RKA QR pairing links RKA Android/native accounts to RKA Web. It does not pair WhatsApp accounts.
- WhatsApp Bridge remains unimplemented; no fake WhatsApp QR or session import was added. A supported provider adapter and owner-consented pairing flow must be implemented separately.
- The RKA schema is independently designed and is not wire-compatible with WAProto.
- Android APK build and real multi-device/browser QA have not been run in this environment.
