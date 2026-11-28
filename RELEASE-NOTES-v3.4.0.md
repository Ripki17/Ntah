# R,K,A CHAT v3.4.0 — Proto-inspired Message Expansion

Tanggal: 27 November 2026

## Ringkasan

Rilis ini memperluas pesan interaktif untuk developer bot, web, dan Android dengan delapan tipe konten publik tambahan yang terinspirasi keluarga struktur WhatsApp Web protobuf. RKA memakai kontrak JSON dan protobuf miliknya sendiri; tidak kompatibel secara wire dengan WhatsApp.

## Delapan tipe baru

| Type | Fungsi | Validasi / perilaku |
|---|---|---|
| `carousel_message` | Kartu pilihan bergambar dengan aksi | 2–10 kartu, ID aksi unik, URL HTTPS |
| `flow_message` | Form bertahap dengan beberapa field | 1–20 field; jawaban privat per anggota; text, textarea, number, select, multiple, date, boolean |
| `contact_bundle` | Berbagi beberapa kontak | 1–20 kontak, nomor unik dan valid |
| `game_card` | Mini-game HTML offline | Maksimum 28 KiB; sandbox terisolasi; puzzle/quiz/memory/learning/arcade |
| `poll_snapshot` | Snapshot hasil polling | 2–12 opsi; hanya jumlah suara, tanpa identitas pemilih |
| `sticker_pack_message` | Berbagi kumpulan stiker | 1–30 media; kepemilikan setiap media diverifikasi |
| `event_invitation` | Undangan event dan RSVP | Rentang waktu valid; RSVP per anggota |
| `route_card` | Kartu rute multi-stop | 2–10 titik; alamat atau koordinat divalidasi |

## Registry

- Definisi schema: 163
- Sendable publik: 109
- Schema-only: 36
- Internal: 17
- Server-only: 1

Angka diambil dari runtime registry `backend/lib/message-types.js` dan file `backend/public/developers/message-schema.json`.

## SDK bot

SDK package version: `1.1.0`. HAWIYA Native Bot: `1.4.0`, using the same 109-type public allowlist.

Helper baru pada SDK `rka-chat-bot`:

- `replyWithCarousel(payload)`
- `replyWithFlow(payload)`
- `replyWithContactBundle(payload)`
- `replyWithGameCard(payload)`
- `replyWithPollSnapshot(payload)`
- `replyWithStickerPack(payload)`
- `replyWithEventInvitation(payload)`
- `replyWithRouteCard(payload)`

Semua helper mempertahankan chat tujuan dan tipe yang ditetapkan helper; nilai opsi tidak boleh mengganti keduanya.

## Implementasi client

- Web renderer: carousel cards, form multi-field, contact bundle, offline game sandbox, poll snapshot, sticker pack, event RSVP, route card.
- Android renderer: komponen rich message yang sesuai, field multiple/boolean, tampilan media pack, dan buka rute melalui Maps.
- Backend rich interaction aliases mengarahkan flow/event/carousel ke engine form, RSVP, dan card action yang sudah ada.
- Media di carousel dan sticker pack diverifikasi kepemilikannya sebelum dikirim.

## Batasan dan keamanan

- WAProto hanya menjadi referensi keluarga fitur; RKA tidak mengirim byte yang berpura-pura sebagai protokol WhatsApp.
- Event receipt, E2EE key distribution, device sync, call signaling, dan control-plane tetap bukan pesan bot publik.
- `game_card` tidak mendapat akses jaringan, navigasi, iframe, form, plugin, atau storage browser. Game yang sesuai adalah puzzle/quiz/memory/learning/arcade offline.
- `poll_snapshot` bersifat read-only dan tidak mengekspos identitas pemilih.
- Jawaban `flow_message` bersifat privat untuk anggota yang menjawab.
- Referensi media dicek terhadap pemilik/pengirim.
- `route_card` hanya menampilkan rute yang dikirim oleh pembuat pesan; bukan pelacakan lokasi otomatis.

## Validasi

- `npm run check`: PASS.
- `npm run test:unit`: 160/160 PASS.
- Android XML parse: 161/161 PASS (client + admin).
- Registry parity dan schema JSON: 109 sendable / 163 total.
- Kedua file `.proto` (backend dan public copy) identik.
- `protoc` belum tersedia pada mesin validasi, jadi compile protobuf belum diklaim.
- Android Gradle compile belum selesai karena wrapper gagal mengunduh Gradle 8.13: DNS `services.gradle.org` tidak tersedia.
- Native integration test tidak dijalankan pada server produksi; skrip memerlukan staging server terpisah dan `ALLOW_NATIVE_INTEGRATION_TESTS=yes` karena membuat akun dan percakapan uji.

