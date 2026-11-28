# RKA unified master protocol — v2.7.4

## Canonical source

`backend/protocol/RKA-CHAT-MASTER.proto` is the combined master source. A byte-identical public copy is served at:

- `/protocol/RKA-CHAT-MASTER.proto`

It contains two layers in one `proto3` file:

1. The supplied WPPConnect `WAProto.proto` snapshot, retained in its original `waproto` package and source order.
2. R,K,A CHAT-owned extension definitions appended under `RKA_`-prefixed message and enum type names.

The uploaded upstream snapshot comment identifies WhatsApp Web version `2.3000.1056008220`. The supplied file is 7,700 lines / 250,915 bytes (SHA-256: `42b353007d3cebe003f74f0f48a1e04d92ad32138b45e645e13b575d0e975aea`). This is a snapshot, not a promise of compatibility with every WhatsApp version.

An untouched copy of the supplied source is retained at `backend/protocol/third_party/wppconnect/WAProto.proto` for future diffs. The combined master is 8,015 lines / 272,122 bytes (SHA-256: `aaaec3ba457e652f8fe3b6b30e94fc56899d53e676ac4b7d4c81194e7cefe2c4`). It contains 936 upstream message/enum declarations and 124 RKA extension message/enum declarations.

## Namespace and compatibility decisions

The master keeps `package waproto;` so the upstream fully-qualified symbols remain in their original namespace. RKA-owned declarations are renamed with the `RKA_` prefix to avoid name collisions (for example, `RKA_Message`, `RKA_MessageKey`, and `RKA_MessageType`). The original RKA schema is preserved separately at `backend/protocol/rka-message.proto` for existing RKA code and API compatibility during migration.

Do not silently change upstream field numbers, field types, `oneof` membership, or enum numeric values. When updating the upstream snapshot, compare the new upstream file first and review compatibility before replacing this master. Keep the upstream license and attribution files with every redistribution.

## Important limitations

- The WAProto schema describes message structures; it does not implement WhatsApp Web's login, pairing, transport, device identity, cryptographic handshake, session management, or media upload services.
- Including the upstream definitions does not make RKA wire-compatible with WhatsApp. RKA's own message envelope and services remain separate.
- The RKA extension definitions are schema declarations. Existing backend send API support, database persistence, authorization, Android rendering, Web rendering, and bot SDK support must be implemented and tested separately.
- No claim is made that every upstream message structure can be sent through RKA or that the schema can be used to access a WhatsApp account.

## Validation status

The merge preserves the uploaded upstream file byte-for-byte as the prefix of the master (before the RKA extension separator). Structural validation passed: balanced braces, one `proto3` syntax declaration, one `waproto` package declaration, no imports, and no duplicate top-level declarations. The public copy is byte-identical to the backend master. A `protoc` compiler was not available in the build environment, so formal compiler validation remains pending.

## v2.7.5 runtime integration addendum

A later application release (v2.7.5) activates a bounded subset of user-facing message types through one shared validator used by REST and native WebSocket delivery, plus a structured Bot API endpoint and SDK helper. Structured payloads are persisted inside the existing JSON/JSONB state snapshot; Android reuses its existing message body column and Web uses escaped structured previews. The exact active set and status are generated at `/api/bot/v1/schema` and `/developers/message-schema.json`. This is partial runtime activation, not automatic support for every WAProto or RKA master-schema declaration. Stateful workflows and protocol/control-plane types remain separately gated.
