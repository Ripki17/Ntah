# Delivery Report — R,K,A CHAT 3.9.3

## Delivered source

`RKA-CHAT-FULL-v3.9.3-WAPROTO-SENDABLE-EXPANSION.zip`

Includes R,K,A CHAT backend, browser client, Android client/admin source, Bot SDK, HAWIYA Native, protocol/schema, developer portal, documentation, and the project data/media present in the supplied 3.9.2 source tree (subject to removal of environment secrets, keys, token vaults, and build/dependency output).

## Implemented

- Eight new public sendable message types: instant image/video, group mention card, bot-forwarded attribution card, newsletter admin profile/invite, scheduled-call update, event cover.
- Poll option thumbnail support with `mediaId` and `altText`.
- Android and Web renderer branches for the new message families.
- SDK and HAWIYA helpers for all eight types.
- Bot API and REST ownership checks for poll thumbnails, event cover media, and admin avatar media.
- Version compatibility gate for client build 393 with per-recipient fallback; original stored payload remains intact.
- RKA protobuf enum/message payload extensions and matching public copies.

## Registry

166 sendable message types from 220 definitions: 36 schema-only, 17 internal and 1 server-only. HAWIYA/backend registry parity is tested exactly.

## Validation

Backend checks and 188/188 unit tests passed. HAWIYA checks and 25/25 tests passed. 163 Android/Admin XML files parsed successfully. The Gradle compile and protoc compile could not be completed in this environment; no APK is delivered. No staging two-account integration or live deployment is claimed.

## Distribution safety

Active `.env` files, Android signing keys/keystores, and HAWIYA token vault files are excluded. Keep the ZIP private because project source and data/media are included. Preserve your production `.env`, database, media, signing keys, and token vault outside the source replacement and back them up before deployment.
