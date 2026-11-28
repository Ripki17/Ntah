# R,K,A CHAT v2.4.0 — implementation boundaries

| Area | Source included | Not yet proven / not implemented |
|---|---|---|
| PostgreSQL | Runtime `pg` adapter, JSONB state migration/import, migration marker, single-writer advisory lock | Normalized relational schema, multi-writer, transaction-per-message design, PITR test |
| E2EE | Opaque ciphertext envelope validator, per-device public-bundle registry, ciphertext storage/relay field | Client-side Signal Protocol, Double Ratchet sessions, prekey signature verification, encrypted attachments, recovery/key verification, independent audit |
| Group calling | LiveKit token routes, Web LiveKit client, native Android LiveKit Activity, per-group room membership checks | SFU deployment, device QA, large-room capacity tests, network/TURN matrix, crash/performance certification |
| One-to-one calls | Socket.IO/native WebSocket signaling bridge in source | Media-level interoperability certification on real Android/browser devices |
| Live location | Android foreground service with visible notification and stop action; browser location UI; server expiry | OEM-specific background behavior tests and Android permission UX audit |
| Bot platform | Owner-controlled public listing, install catalog, curated inline results, SDK helpers, webhook signature support | Full bot marketplace moderation/curation operations, billing, broader app-store review process |
| Moderation | User-submitted evidence, report review, reviewed tags, appeals, audit log | Covert access to private chats (intentionally excluded) |
| Feature parity | Original cross-platform chat feature set | 100% parity with proprietary WhatsApp/Telegram/Discord protocols, code, or full feature inventory |

A source-level feature is not a release-ready feature until it passes backend integration tests, Android builds, device tests, Web browser tests, security review, and restore tests. Keep this table current when release scope changes.
