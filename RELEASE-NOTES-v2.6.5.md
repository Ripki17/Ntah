# R,K,A CHAT v2.6.5 — Sticker Reactions (Web)

## Added
- Web Client can add sticker reactions to messages from the user's own sticker packs.
- A message can receive up to 20 sticker reactions. Repeated stickers are allowed.
- Users can remove only their own sticker reaction by selecting it.
- Sticker reactions are broadcast through the existing `message:reactions` event and persisted with the message.
- Existing emoji reactions remain independent and no longer overwrite sticker reactions.
- View-once and deleted messages reject sticker reactions.
- Android native protocol deliberately omits sticker reactions from its legacy emoji-only reaction map; Android still supports existing emoji reactions.

## Validation
- `npm run check`: passed.
- `npm run test:unit`: 30/30 passed.
- Browser/device integration and Android APK build: not run in this environment.
