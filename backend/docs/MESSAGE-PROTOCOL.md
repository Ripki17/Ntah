# R,K,A CHAT Message Protocol v1

R,K,A CHAT defines its own versioned message envelope in `protocol/rka-message.proto` (`package rka.chat.v2`). It uses familiar messaging concepts and is informed by public protocol research, including WPPConnect's WA-Proto, but it is **not wire-compatible with WhatsApp** and does not reproduce WhatsApp's private transport or authentication protocol.

## Message envelope

```json
{
  "type": "text",
  "chat_id": "user_123",
  "text": "Halo dari bot!",
  "context": {
    "quoted_message_id": null,
    "mentions": []
  },
  "view_once": false
}
```

## Message types and current send support

The authoritative, machine-readable capability matrix is `GET /api/bot/v1/schema`. The registry distinguishes `sendable` bubbles (168), `action_sendable` domain actions (3), `specialized_sendable` authenticated user operations (5), `server_only` generated records (8), `schema_only` reservations (19), and `internal` control-plane entries (17), across 220 schema definitions. Only the 168 bubble types are ordinary Bot API sends. Action and specialized types have explicit authenticated endpoints and are not arbitrary bot-authored bubbles.

The current cross-client sendable families include text/media (`text`, `image`, `video`, `audio`, `document`, `sticker`, `file`), location/contact cards, polls/events, interactive and rich cards, carousel, code/table/map/LaTeX content, tasks/checklists/reminders/forms/surveys, story/channel/group/community metadata cards, bot metadata cards, and selected commerce metadata. Structured messages use a bounded JSON `payload` object (64 KiB maximum). `poll` requires a question and 2–12 options; `location` requires valid latitude/longitude; `carousel` requires 1–10 cards; `album` requires 2–10 items; code blocks require a string `code` field.

`schema_only`, `internal`, and `server_only` types remain blocked from public send routes. Server-generated records (including pin/star/story-view/payment status and membership decisions) can only be emitted after authorized domain operations. In particular, protocol/crypto key material, device/history sync, call signaling, presence, receipts, and raw encrypted payloads are not enabled by the generic message sender. Those require dedicated permission, lifecycle, cryptographic, or transport implementations.

Android stores the structured JSON in the existing message body column and routes enabled types to their supported renderer families. Web uses the corresponding escaped structured-message renderers. Version code 395 enables the 3.9.5 additions; older clients receive a per-recipient text fallback while the original stored payload remains unchanged. Specialized actions such as poll voting, form submission, payment, task state synchronization, and live-location updates still require their dedicated feature APIs; a sendable card is not proof those workflows are implemented.

## Bot API

- `GET /api/bot/v1/me`
- `GET /api/bot/v1/schema`
- `GET /api/bot/v1/updates?offset=0&limit=100`
- `POST /api/bot/v1/sendMessage` with `{ "chat_id": "...", "text": "..." }`
- `POST /api/bot/v1/media` (raw bytes)
- `POST /api/bot/v1/sendMedia` for legacy media upload flow
- `POST /api/bot/v1/sendStructuredMessage` with `{ "chat_id": "...", "type": "poll", "payload": { "question": "...", "options": ["...", "..."] } }`

Bots can only reply to a user who has started the bot conversation. The SDK's `sendStructuredMessage`, `ctx.replyWithStructuredMessage`, and `ctx.sendStructuredMessage` use the same server validator as REST and native sends. Never request passwords, OTPs, pairing codes, or session files from users.

## Compatibility policy

- Additive fields are allowed within a major schema version.
- Never reuse a field number in the protobuf schema.
- Breaking field meaning or wire changes require `rka.chat.v2`.
- Clients must ignore unknown optional fields and unknown enum values safely.
- A type is not marked API-supported until Android, Web, storage, permissions, and rendering are all implemented and tested.

## WhatsApp reference

WPPConnect's `WAProto.proto` is a community-maintained schema extracted from WhatsApp Web. It is useful as a reference for message categories and metadata patterns; it does not connect or authenticate a WhatsApp account. See the upstream README and license before redistributing upstream material. RKA ships an independent schema, not a copy of that 7,800-line file.

## Upstream research reference

The design was informed by the community-maintained [WPPConnect WA-Proto repository](https://github.com/wppconnect-team/wa-proto), which describes its `.proto` definitions as extracted from WhatsApp Web and lists Apache-2.0 licensing. RKA does not bundle or copy the upstream `WAProto.proto`; it maintains the independent `rka.chat.v2` schema above. Review the upstream repository's current license and notices before reusing any upstream source files.


## RKA schema v2.7.5

The full RKA-owned type catalog is published at `/developers/message-schema.json`; interactive explorer: `/developers/#explorer`; Protocol Buffers: `/protocol/rka-message.proto`. The catalog includes core media, location, contact, poll, interactive, commerce metadata, events, rich responses, bot metadata, receipts, and device/system events. Only types marked `sendable` are accepted by the public bot send API. Other types are schema reservations and must not be assumed to work on every client.


## Unified protocol expansion v2.7.3

`protocol/rka-message.proto` is the canonical RKA-owned schema. It now includes typed payload families for edits/revokes, threads, forwarding and link previews, rich text/code/tables/maps, polls/quizzes/tasks/forms, stories/channels/groups/communities, bot commands and inline results, contact/device/history sync, security metadata, WebRTC call signaling/quality, presence/typing, commerce/invoices/shipping, receipts and forward-compatible extensions. This is a schema catalog; public send support remains limited to the explicitly enabled API types.


## Unified protocol expansion v2.7.3

`protocol/rka-message.proto` is the canonical RKA-owned schema. It now includes typed payload families for edits/revokes, threads, forwarding and link previews, rich text/code/tables/maps, polls/quizzes/tasks/forms, stories/channels/groups/communities, bot commands and inline results, contact/device/history sync, security metadata, WebRTC call signaling/quality, presence/typing, commerce/invoices/shipping, receipts and forward-compatible extensions. This is a schema catalog; public send support remains limited to the explicitly enabled API types.


## Unified master schema (v2.7.4)

The expanded combined source is `protocol/RKA-CHAT-MASTER.proto`, with a public copy at `/protocol/RKA-CHAT-MASTER.proto`. It retains the supplied WPPConnect WAProto snapshot in `package waproto` and appends RKA-owned message definitions using the `RKA_` prefix. See `UNIFIED-MASTER-PROTOCOL-v2.7.4.md`, `NOTICE-WA-PROTO`, and `LICENSE-THIRD-PARTY-WA-PROTO` for provenance and redistribution terms.

This master schema is not a WhatsApp login or transport implementation. The v2.7.5 capability matrix now enables a defined subset of user-facing types through shared validation and structured JSON persistence. Adding a declaration to the master file still does not automatically enable sending, specialized interactions, or dedicated workflows.


## Interactive message workflows (v2.7.7)

The `poll`, `event`, and `form` envelopes now have dedicated interaction endpoints rather than remaining display-only payloads. Poll votes are replaceable and support single/multiple selection; event invitations store one RSVP state per member; forms validate their declared fields and accept one submission per member. Aggregate updates are pushed to the conversation using `message:interaction`. The REST/Web renderer and Android native rich renderer consume these interactions. `contact` messages render actionable phone/email controls; contact actions are local client actions and do not create a server-side address-book entry.

This is a staged runtime activation, not a claim that every protobuf/schema type has a complete workflow. Internal protocol frames, cryptographic envelopes, payments, calling signals, sync metadata and other schema-only families still require their own domain workflows and cross-client tests.


### Rich card, quiz, task and commerce interactions (v2.7.7)

`GET /api/messages/:id/interaction` returns a member-specific snapshot for `rich_card`, `carousel`, `quiz`, `task`, `task_update`, `checklist`, `tasks`, `catalog_message`, `product_catalog`, `product`, `product_variant`, and `order`. `POST /api/messages/:id/actions` accepts server-validated actions: `button`, `select_card`, `quiz_submit`, `task_add`, `task_toggle`, `task_assign`, `task_delete`, `task_close`, `cart_add`, `cart_remove`, `order_create`, and `order_status`.

Card actions are resolved by their declared action IDs; clients cannot submit executable code. URL actions require HTTPS without embedded credentials. Quiz scores are computed server-side and are private to the submitting member. Task/checklist state is shared. Carts are private per member; order prices are copied from the canonical catalog payload and order state is shared with buyer and seller under role-checked transitions.

REST actions are persisted before Socket.IO `message:interaction` broadcasts. Native `/native` clients use the same action engine and receive per-member `rich` state snapshots; private quiz submissions and other members’ carts are excluded from those snapshots. `album` and `file_bundle` messages also validate embedded media ownership and recipient access.


## Universal Rich presentation (v3.0.5)

Every user-visible message receives a shared presentation descriptor without changing its semantic `type` or native wire code. The descriptor advertises `contract: rka.universal-message-card.v1`, `schema: rka.rich.v1`, `version: 2`, and `layout: message-card`. The kind-specific renderer remains selected from `text-card`, `media`, `interactive`, `location`, `story`, `community`, or `structured`. This is a presentation contract, not a content-type rewrite: ordinary text remains `text` for editing and compatibility, but is automatically rendered as a Rich text card.

Clients should never render opaque E2EE ciphertext, once-view content after opening, or internal protocol/control-plane messages as plaintext Rich content. Missing/unknown presentation metadata must fall back to a safe generic message card while keeping the original message type.


## RKA rich content expansion v3.4.0

The public message registry is now 109 sendable types across 163 schema definitions. It marks 36 schema-only, 17 internal, and 1 server-only entries separately. New RKA-owned types inspired by familiar WhatsApp message families include:

- `carousel_message`: 2–10 cards with up to three declared, server-validated actions per card.
- `flow_message`: 1–20 typed form fields; supports text, textarea, number, select, multiple-choice, date and boolean; responses stay private per member.
- `contact_bundle`: up to 20 validated contact cards.
- `game_card`: offline HTML mini-app constrained to puzzle, quiz, memory, learning or arcade; 28 KiB cap and isolated sandbox.
- `poll_snapshot`: read-only counts without exposing voter identities.
- `sticker_pack_message`: 1–30 media references, with sender ownership checks.
- `event_invitation`: event details and per-member RSVP.
- `route_card`: 2–10 labelled/coordinate stops and a map route link.

All eight are validated by `validateMessageEnvelope`, documented in `/developers/message-schema.json`, and have dedicated Web/Android renderers. Actionable types reuse existing server-validated interaction routes. File-backed references must be owned by the sender. A schema entry does not grant access to another user's private media.

RKA's protobuf file adds fields 185–192 and enum identifiers 139–146 without reusing existing field numbers. These are RKA-owned JSON/API and protobuf contracts, not wire-compatible WhatsApp protobuf values. WhatsApp's extracted WAProto is used only as a taxonomy/reference; authentication, transport, end-to-end encryption, call signaling and control-plane frames remain separate features.
