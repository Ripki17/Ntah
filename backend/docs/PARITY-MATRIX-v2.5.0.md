# Parity Matrix — R,K,A CHAT v2.5.0

Status menunjukkan ketersediaan source/UI saat ini, bukan sertifikasi atau kesamaan penuh dengan platform acuan.

## WhatsApp-inspired

| Area | Status v2.5.0 | Catatan |
|---|---|---|
| Direct & group chat | Ada | Basis pesan native/Web dari versi terdahulu. |
| Reply, edit, delete, forward | Ada | Kontrol tambahan Web; Android memiliki dukungan reply/edit/delete sesuai komponen chat yang tersedia. |
| Reaction & saved/starred message | Ada | Kontrol Web dan fitur native yang sudah ada. |
| Read receipts & typing | Ada | Web mengirim read receipt/typing; preferensi read receipt untuk chat pribadi. |
| Media dan preview | Parsial | Image/PDF/link preview; dukungan format dan ukuran tetap tergantung server/perangkat. |
| Stories/status | Ada | Native viewer telah ada; Web composer/viewer teks/foto dengan music-link metadata. |
| Live location | Parsial | Native foreground service dan Web geolocation ada; ketahanan background, peta, akurasi, dan lifecycle perlu uji device. |
| Account recovery/multi-device | Parsial | Sistem akun dan QR pairing tersedia; belum memiliki semua jaminan multi-device WhatsApp. |
| Production E2EE | Belum | Envelope/device-key scaffold bukan implementasi Signal Protocol. |

## Telegram-inspired

| Area | Status v2.5.0 | Catatan |
|---|---|---|
| Channels | Ada | Sistem channel dan posting dari versi sebelumnya. |
| Status/story + music link | Ada | Link ke layanan musik; audio tidak di-host. |
| Chat folders | Ada | Pengelompokan percakapan. |
| Bots & SDK | Parsial | Bot API/SDK, webhook, inline-result catalogue; belum sandbox/marketplace dengan skala Telegram. |
| Rich media pipeline | Parsial | Upload dan preview inti; transcoding/CDN/large-file delivery belum setara. |
| Public discovery and scale | Belum | Perlu abuse prevention, indexing, distributed storage, dan capacity planning. |

## Discord-inspired

| Area | Status v2.5.0 | Catatan |
|---|---|---|
| Servers/workspaces | Ada | Membuat/join server publik atau invite. |
| Roles & hierarchy | Ada | Backend validates hierarchy and permissions. |
| Channel permissions | Ada | Permission overrides per channel. |
| Text/announcement/forum channels | Ada | Server route + Android/Web UI. |
| Threads and polls | Ada | Android/Web UI, vote, reactions. |
| Voice channels | Ada, butuh SFU | LiveKit; `connectVoice` dan `speak` dicek. |
| Screen share in group voice | Belum | One-to-one Web screen share sebelumnya tidak membuktikan group SFU screen share. |
| Live presence/voice roster | Parsial | LiveKit participant feed pada UI panggilan; belum panel channel presence lengkap. |
| Events, stage channels, moderation automations | Belum | Perlu workflow khusus. |

## Platform parity & QA

- Android dan Web kini menggunakan flow workspace voice yang sama pada API backend.
- Admin Android tetap panel pengelolaan; bukan replika Discord/Telegram/WhatsApp end-user client.
- Build Android belum terverifikasi pada environment ini.
- LiveKit SFU, SMTP, push provider, PostgreSQL staging, dan WebRTC antarperangkat belum menjalani integration test menyeluruh.
- Tidak ada klaim “100% parity”; cakupan ini akan berkembang per release.
