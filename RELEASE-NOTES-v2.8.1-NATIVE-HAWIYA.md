# R,K,A CHAT v2.8.1 — Native HAWIYA Runtime

## Main change

HAWIYA has been converted from its previous platform-specific transport assumptions to the native R,K,A CHAT Bot API. It is a Pterodactyl-hosted process that logs into a separate bot identity created by the owner's RKA account under **Bot Saya**.

There is no WhatsApp login, Baileys session, phone-number pairing, linked device, or WhatsApp↔RKA relay in this release.

## Pairing lifecycle

- A signed-in RKA user creates a `*_bot` identity in Bot Saya.
- The owner requests a one-time 10-character pairing code from the bot management screen.
- The code expires in 10 minutes, is stored server-side only as SHA-256, is rate-limited, and can be consumed once.
- The server validates that the bot identity still exists, is enabled, is not banned, and is owned by the requesting account.
- Successful pairing rotates the Bot API token. The raw token is returned once to the Pterodactyl runtime.
- HAWIYA stores that token in an AES-256-GCM encrypted vault on the persistent Pterodactyl volume; file permissions are restricted to the process owner.

## Native runtime

The standalone package lives at `hawiya-native/` and can also be deployed independently. It uses polling with persistent update offsets and supports private direct messages, text replies, quote metadata, media transfer, native structured messages, Rich Cards and carousels. Its sticker image builder emits WebP media for RKA without WhatsApp-specific sticker-pack metadata.

The common HAWIYA command dispatcher is reused through an adapter that maps RKA user IDs, private chat IDs, incoming media, quote metadata, and reply transport. Unsupported WhatsApp-specific or not-yet-exposed RKA capabilities are blocked with an explicit explanation rather than emulated.

## Other changes

- Removed the previous `wa-hawiya/` bridge package from the full release; replaced it with `hawiya-native/`.
- Removed Baileys and WhatsApp sticker formatter runtime dependencies from the native HAWIYA package.
- Updated RKA Bot Saya pairing sheet and display.
- Hardened pairing against malformed codes, expired/reused codes, disabled/missing/banned bot identities, and repeated IP attempts.
- Preserved Rich Message semantics: message type remains distinct while sharing the `rka.rich.v1` presentation envelope.

## Tests

- Backend syntax check: pass.
- Backend unit tests: 94/94 pass.
- HAWIYA syntax check: 211 JavaScript files checked, 0 failures.
- HAWIYA unit/mock tests: 10/10 pass, including automatic handling of a private RKA update and sending a bot reply.

These are local automated tests. They do not prove live account pairing or production runtime behavior.

## Explicit limitations

- Bot API updates currently support private direct messages only. Group/community Bot API delivery is not implemented.
- E2EE messages are not delivered to bot runtimes.
- Reaction sending, typing/presence as bot, Story publishing, group moderation, channel management, and other platform-only primitives are not exposed through this Bot API yet.
- Some legacy HAWIYA plugins are partially compatible and need external API credentials or additional adapters; the presence of a plugin source file does not mean it is activated.
- Bulk/unsolicited messaging, chat-triggered shell or JavaScript execution, remote source/plugin modification, view-once bypass, and gambling commands are disabled.
- Android APK build and live Pterodactyl pairing were not verified in this environment.
