# R,K,A CHAT v3.4.0 — Proto-inspired Rich Message Families

## Registry snapshot

- Schema definitions: 163
- Public sendable: 109
- Schema-only: 36
- Internal: 17
- Server-only: 1

## Added public types

| Type | Purpose | Key behavior |
|---|---|---|
| `carousel_message` | Cards with declared actions | 2–10 cards; safe action IDs/HTTPS URL checks |
| `flow_message` | Typed multi-field flow | Private per-member answers; seven field styles |
| `contact_bundle` | Multiple contact cards | 1–20 unique valid phone numbers |
| `game_card` | Offline HTML activity | 28 KiB cap, sandbox, puzzle/quiz/memory/learning/arcade only |
| `poll_snapshot` | Read-only poll outcome | Vote counts only; no voter identity |
| `sticker_pack_message` | Share sticker collection | 1–30 media IDs; sender ownership enforced |
| `event_invitation` | Event invitation | Valid start/end and RSVP per member |
| `route_card` | Multi-stop route | 2–10 stops with address/coordinates |

## Developers

The Bot SDK adds `replyWithCarousel`, `replyWithFlow`, `replyWithContactBundle`, `replyWithGameCard`, `replyWithPollSnapshot`, `replyWithStickerPack`, `replyWithEventInvitation`, and `replyWithRouteCard`. REST can send any of these through `POST /api/bot/v1/sendStructuredMessage` after the user has started a conversation with the bot.

## Safety and compatibility

- RKA owns its schema; this does not impersonate or reproduce WhatsApp wire protocol.
- Never expose private form answers or voter identities in a shared message snapshot.
- Media references are checked against sender ownership before storage/delivery.
- Game HTML runs in an isolated offline sandbox; no network, forms, iframe, plugins, or navigation.
- Internal call, E2EE, receipt, key distribution and device sync messages remain unavailable to generic bot send APIs.
