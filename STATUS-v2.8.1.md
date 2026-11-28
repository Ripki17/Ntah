# Status v2.8.1 — Native HAWIYA

## Current architecture

`hawiya-native/` is the standalone Pterodactyl package. It uses the RKA Bot API, not WhatsApp/Baileys. A personal RKA user owns a separate `*_bot` identity created in Bot Saya; the user account itself is not converted into a bot.

## Capability status

| Area | Status | Notes |
|---|---|---|
| Bot Saya identity | Implemented | Create/manage separate `*_bot` identity |
| Pair to Pterodactyl | Implemented in source | Single-use code, 10-minute expiry, owner checks, IP rate limit |
| Token persistence | Implemented | AES-256-GCM vault; requires persistent `data/` volume and stable secret |
| Private DM receive | Implemented | Bot API polling + persisted offset |
| Text replies | Implemented | Outbound replies use the bot identity |
| Quote metadata | Implemented | Incoming quoted sender/text/type/payload/media ID |
| Media | Implemented | Image/video/audio/document/sticker upload and download through RKA API |
| Rich Card/carousel | Implemented | Native structured/Rich endpoints |
| `/start`, `.menu`, `.ping` | Implemented | Automated command response |
| AI | Partial | Requires configured provider API keys and adapter compatibility |
| Downloader / media maker / sticker | Partial | External dependencies and provider availability vary; sticker output is native WebP |
| Local utility / private games | Partial | Each command depends on native-safe command policy and storage adapter |
| Group/community messages | Unsupported | Bot API updates currently deliver private DMs only |
| Channel / Story / presence / typing / reaction as bot | Unsupported | No corresponding bot endpoint in this release |
| E2EE direct messages | Unsupported for bot delivery | Encrypted user messages are not queued to the Bot API |
| WhatsApp JID / phone / newsletter commands | Unsupported | No WhatsApp runtime exists |
| Shell/eval/remote plugin changes | Disabled | Security boundary |
| Broadcast/mass outreach | Disabled | No unsolicited or bulk sending |
| Gambling / slots / betting | Disabled | Excluded from native bot runtime |

## Automated validation

- Backend `npm run check`: pass.
- Backend `npm run test:unit`: 94/94 pass.
- HAWIYA `npm run check`: pass.
- HAWIYA recursive syntax check: 211 JavaScript files, 0 failures.
- HAWIYA `npm test`: 10/10 pass.

## Not yet proven

- Real pairing from an Android device into a live Pterodactyl instance.
- End-to-end message round trip on the deployed RKA server.
- APK build for the Android client after Bot Saya UI changes.
- Multi-process bot operation or horizontal scaling. Run one process per bot identity for now.
