# Laporan update R,K,A CHAT v3.4.0

Tanggal: 27 November 2026

## Pembaruan

Rilis ini menambahkan delapan tipe pesan publik yang terinspirasi keluarga fitur di WAProto: carousel, flow/form, contact bundle, game card HTML offline, poll snapshot, sticker pack, event invitation, dan route card.

Implementasi tersedia di backend validator, rich interaction engine, native protocol, Bot SDK, HAWIYA Native, Web renderer, Android renderer, machine-readable schema JSON, dokumentasi HTML developer, dan skema protobuf RKA.

## Registry

- 163 definisi schema
- 109 tipe sendable publik
- 36 schema-only
- 17 internal
- 1 server-only

HAWIYA v1.4.0 memuat daftar sendable yang sama dari `hawiya-native/lib/rka-message-types.json`; tes full-source menguji equality terhadap backend.

## Paket

1. Full source: backend + data backup/media, Client Android, Admin Android, HAWIYA, docs, SDK.
2. Backend source + data backup/media.
3. HAWIYA Native standalone untuk Pterodactyl.
4. Developer docs HTML/schema/proto.
5. Bot SDK Node.js standalone.

Tidak ada `.env` aktif, signing key Android, service-account credential, token vault aktif, token offset/runtime, atau APK yang disertakan.

## Validasi

- Backend syntax check: PASS.
- Backend unit tests: 160/160 PASS.
- HAWIYA syntax check: PASS.
- HAWIYA unit tests: 23/23 PASS.
- Android XML: 161/161 PASS.
- Registry backend ↔ HAWIYA: 109/109 parity.
- Schema JSON: 163 entries; 109/36/17/1 status counts.
- Public/private protobuf mirror: identical.
- HTML links to `.md`: 0.

## Belum dapat dikonfirmasi

- APK Android tidak dibangun: Gradle 8.13 wrapper gagal mengunduh karena DNS `services.gradle.org` tidak tersedia di environment build.
- `.proto` belum dikompilasi oleh `protoc`, karena compiler tidak terpasang.
- Native integration test tidak dijalankan; skrip membuat akun dan percakapan test sehingga harus memakai server staging terpisah.
- Belum ada uji manual pada perangkat fisik atau server produksi.
