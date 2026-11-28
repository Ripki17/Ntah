# HAWIYA Native v1.4.0

- Public message type allowlist dipindahkan ke `lib/rka-message-types.json`.
- Whitelist HAWIYA diperluas dari 80 menjadi 109 tipe publik dan dibandingkan langsung dengan backend pada test full-source.
- Delapan keluarga baru yang tersedia: `carousel_message`, `flow_message`, `contact_bundle`, `game_card`, `poll_snapshot`, `sticker_pack_message`, `event_invitation`, `route_card`.
- `sendStructuredMessage` tetap meneruskan tipe dan payload asli ke Bot API; server tetap menjadi validator final.
- Schema-only, internal/control-plane, call signaling, receipt, dan E2EE key distribution tetap tidak tersedia untuk generic bot sends.
- Tes standalone HAWIYA: 23/23 lulus.
