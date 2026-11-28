# R,K,A CHAT v3.3.0 — Media reliability, rich chat, calls & profile

## Android Client 3.3.0
- Memisahkan OkHttp WebSocket dengan HTTP media. REST media sekarang memiliki connect timeout 12s, read/write timeout 35s, dan call timeout 45s.
- Upload resumable 2 MiB menggunakan retry terbatas dan idempotent; progress, error yang terlihat, retry otomatis, dan retry manual ditambahkan.
- Download media menggunakan file sementara/atomic rename dan dapat diambil saat pengguna mengetuk media yang belum tersimpan.
- Pengaturan unduh otomatis via Wi-Fi/data seluler serta pratinjau tautan.
- Reaksi mendukung emoji keyboard sistem selain enam pilihan cepat.
- Profil kontak/grup memakai cover + avatar overlap, galeri grid, action share/call/video/search, info akun, dan pintasan layar utama.
- Akses panggilan grup audio/video tersedia dari header chat dan halaman profil grup. Tampilan panggilan personal diperbarui agar sejalan dengan visual group-call RKA.
- Menambahkan pesan `html_app` dan runner mini-app HTML offline dengan batas 28 KB dan jaringan dinonaktifkan.

## Backend 3.3.0
- Registry publik menjadi 80 tipe sendable dari total 136 schema type.
- Tipe tambahan: `template`, `document_with_caption`, dan `html_app` (dua yang terakhir dilengkapi renderer/transport terkait).
- AI assistant mode `rotate` mencoba Gemini, Unlimited AI, Claude, dan PublicAI per pengguna, dengan fallback saat provider gagal.
- Validasi `html_app` membatasi ukuran, external resources, iframe, forms, plugin, dan redirect.

## HAWIYA Native 1.3.0
- Transport whitelist disamakan persis dengan 80 message types publik pada backend.
- Adapter menjaga tipe asli, payload, media ID, dan quote context.
- `.menu` bergambar hanya menampilkan 18 perintah yang benar-benar dipetakan ke runtime native.

## Yang tetap dibatasi
- 38 tipe masih schema-only; beberapa merupakan event/state yang harus dibuat lewat endpoint khusus (misalnya reactions, poll updates, group membership, payment status, dan lifecycle story), bukan dikirim sebagai pesan bebas.
- 17 tipe internal tetap bukan konten bot publik (misalnya receipt, key distribution, E2EE envelope, dan call signaling). `form_response` tetap server-only agar jawaban privat tidak dibroadcast.
- HTML mini-app hanya offline. Tidak ada akses jaringan, file, bridge native, iframe, form submission, atau external navigation.
- Venice AI uncensored tidak diaktifkan. YouTube search menampilkan metadata/link resmi, bukan downloader audio.

## Komponen
- Backend 3.3.0
- Android Client source 3.3.0 (versionCode 330)
- Admin Console source 2.6.4 (versionCode 264)
- HAWIYA Native 1.3.0

Tidak ada APK baru yang diklaim dalam rilis source ini karena Gradle 8.13 tidak dapat diunduh di lingkungan build.
