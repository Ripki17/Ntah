# Release Notes — R,K,A CHAT v2.5.0

## Yang bertambah

### WhatsApp-style chat interactions (Web)
- Reply pesan melalui composer berikutnya.
- Reaction, star/simpan, forward, edit pesan sendiri, dan delete-for-everyone.
- Pencarian dalam daftar pesan yang sedang dimuat.
- Typing indicator berbasis event API/Socket.IO.
- Read receipt dan opsi mematikan read receipt untuk chat pribadi. Grup tetap mengirim read receipt.

### Stories
- Tampilan status teks/foto 24 jam di Web.
- Status dapat memuat judul artis dan tautan Apple Music/Spotify/YouTube Music.
- Pengguna dapat menyukai status, melihat jumlah views pada status sendiri, dan menghapus status.
- Audio tidak disalin atau di-host; UI hanya menyimpan metadata serta tautan layanan.

### Discord-style communities
- UI Android dan Web untuk workspace/server dan channel.
- Role dan channel permission tetap diputuskan backend.
- Android mendukung membuat/join server publik, membuat channel/role/invite, mengelola role anggota, membaca dan mengirim pesan channel, thread, polling, reaction, edit, dan delete.
- Thread reply memeriksa keanggotaan, viewChannel, readMessageHistory, dan sendInThreads.

### Voice channel SFU
- Voice channel workspace dapat membuat/menggunakan room LiveKit yang sama di Android dan Web.
- Akses dicek melalui membership dan izin channel `connectVoice` serta `speak`.
- Host atau pemilik/admin server dengan permission yang sesuai dapat mengakhiri room.
- Batas peserta dan TTL room mengikuti konfigurasi server.

### Android REST session fix
- Native device token ditukar melalui `/api/auth/native-exchange` menjadi JWT REST singkat.
- JWT cache dipisahkan menurut ID akun dan ditukar dengan mutex agar permintaan paralel tidak membuat banyak exchange.
- GroupCallActivity memakai helper REST yang sama.

## Yang belum selesai untuk parity luas

- Signal Protocol/Double Ratchet, verifikasi fingerprint, multi-device key sync/recovery, dan enkripsi lampiran untuk E2EE produksi.
- PostgreSQL schema relasional penuh, migrasi data deterministik, multi-writer, backup/restore staging.
- Pengujian real-device SFU, TURN, mobile network handoff, screen sharing saat group call, dan interop Android-Web teruji.
- Discord-grade voice moderation, presence/roster live, server events, scheduled events, advanced forum workflows, dan moderation automation.
- Telegram-grade bot sandbox/marketplace review, large channel scale, advanced media pipeline, dan public API stability.
- WhatsApp-grade multi-device guarantees, production push reliability, full backup/restore UX, dan broad device QA.

Release source ini tidak berarti 100% parity atau build release tersertifikasi.
