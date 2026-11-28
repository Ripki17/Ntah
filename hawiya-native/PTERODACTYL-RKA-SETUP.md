# HAWIYA Native — Deployment Pterodactyl

HAWIYA pada paket ini adalah **bot native R,K,A CHAT**. Runtime memakai R,K,A CHAT Bot API. Tidak ada proses pairing perangkat telepon, tidak ada sesi WhatsApp, dan tidak ada transport Baileys.

## Cara kerja pairing

1. Login ke aplikasi R,K,A CHAT menggunakan akun pemilik bot.
2. Buka **Bot Saya**, pilih bot yang ingin dijalankan (atau buat bot terlebih dahulu).
3. Pilih **Pair ke Pterodactyl**. Backend membuat kode acak 10 karakter heksadesimal, berlaku 10 menit dan hanya sekali pakai.
4. Jalankan HAWIYA di console Pterodactyl. Jika token belum tersimpan, bot akan memeriksa API lalu menampilkan prompt `Masukkan kode pairing`.
5. Tempel kode dari aplikasi R,K,A CHAT ke console dan tekan Enter. Tidak perlu mengisi variable `RKA_PAIRING_CODE`.
6. Bot menukar kode melalui `POST /api/bot/v1/pair`, lalu menyimpan token terenkripsi ke `data/rka-bot-token.enc`.
7. Setelah pairing berhasil, restart berikutnya tidak meminta kode lagi selama token vault dan secret tetap tersedia.

Bot adalah identitas terpisah yang dimiliki akun pemilik melalui Bot Saya. Akun pribadi pemilik tidak diubah menjadi bot.

## Persyaratan Pterodactyl

- Egg Node.js 20 atau lebih baru.
- Storage persisten untuk folder `data/`.
- Outbound HTTPS menuju `rkachat.rkadesignpanel.my.id`.
- RAM/disk sesuai kebutuhan plugin media yang diaktifkan.

Upload isi ZIP standalone HAWIYA v1.4.0 ini ke direktori kerja server. Startup command: `npm start`.

Install dependency: `npm install --omit=dev`.

## Variables

Atur di **Pterodactyl → Startup → Variables**:

```env
NODE_ENV=production
RKA_CHAT_API=https://rkachat.rkadesignpanel.my.id
RKA_TOKEN_VAULT_SECRET=SECRET_RANDOM_MINIMAL_32_KARAKTER
RKA_TOKEN_FILE=./data/rka-bot-token.enc
RKA_POLL_INTERVAL_MS=1000
BOT_NAME=HAWIYA RKA
BOT_OWNER_NAME=Nama Owner
```

Secret dapat dibuat dengan `openssl rand -hex 32`. Simpan secret itu sebagai variable private dan jangan kirim ke chat. Jangan isi `RKA_PAIRING_CODE`; kode dimasukkan langsung di console saat diminta.

**Penting:** jika variable `RKA_CHAT_API` lama masih berisi domain `appchat.rkadesign.my.id`, ubah menjadi `https://rkachat.rkadesignpanel.my.id`. Variable Pterodactyl yang sudah terisi akan mengalahkan default dalam source.

## Langkah pemasangan pertama kali

1. Stop server, backup folder `data/` dan `.env` bila ada.
2. Upload/extract ZIP v1.1.2 ke `/home/container`, pastikan `rka-native-index.js` dan `package.json` ada di root.
3. Atur variables sesuai bagian di atas dan pastikan volume `data/` persisten.
4. Jalankan `npm install --omit=dev` bila dependency belum terpasang atau `package.json` berubah.
5. Jalankan `npm run check:api`. Harus tampil `OK — backend R,K,A CHAT dapat dijangkau`.
6. Start server dengan `npm start`.
7. Console menampilkan instruksi dan prompt kode. Buka R,K,A CHAT → Bot Saya → pilih bot → Pair ke Pterodactyl.
8. Tempel kode 10 karakter yang baru dibuat ke console, lalu Enter.
9. Tunggu pesan `Pairing berhasil` dan `Menunggu pesan R,K,A CHAT`.
10. Kirim `/start` atau `.menu` ke profil bot di R,K,A CHAT.

## Pemeriksaan koneksi

Sebelum meminta kode, bot mengakses `GET https://rkachat.rkadesignpanel.my.id/api/health`. Respons harus HTTP 200 dan JSON `ok: true`, `brand: \"R,K,A CHAT\"`. Setelah itu baru kode ditukar di `/api/bot/v1/pair`. POST pairing tidak diulang otomatis karena kode hanya bisa digunakan sekali.

Tes langsung dari container:

```bash
npm run check:api
curl -i --max-time 15 https://rkachat.rkadesignpanel.my.id/api/health
```

Jika `ENOTFOUND` / `EAI_AGAIN`, periksa DNS container. `ECONNREFUSED` berarti host menolak koneksi. `ETIMEDOUT` berarti periksa outbound HTTPS/firewall/tunnel/proxy. `HTTP 404` menunjukkan URL bukan base URL backend yang memiliki route health.

## Penyimpanan token

- `data/rka-bot-token.enc` berisi token terenkripsi; jangan dibagikan.
- Jangan hapus folder `data/` ketika restart atau update.
- Jangan ganti `RKA_TOKEN_VAULT_SECRET` tanpa memigrasikan token vault. Jika token vault hilang/tidak dapat dibuka, buat pairing code baru dari Bot Saya.
- Kode pairing tidak dicetak ke log dan tidak disimpan ke environment.

## Fitur HAWIYA v1.4.0

Runtime memiliki polling update, offset persisten, private DM, text/media reply, quoted message metadata, Rich Message/Rich Card, carousel, structured send untuk 109 tipe publik yang diizinkan backend, pairing sekali pakai, token rotation, token vault AES-256-GCM, `.menu` bergambar, dan 7 kelompok perintah native AI/media.

Status schema-only/internal tidak berarti bisa dikirim oleh bot. Belum tersedia lewat Bot API native: bot di grup/community, moderasi grup, channel/newsletter, story/status bot, presence/typing bot, reaksi sebagai bot, dan pengelolaan anggota.

## Troubleshooting

- `Format salah`: masukkan tepat 10 karakter A-F dan 0-9; boleh menggunakan tanda hubung.
- `Kode pairing tidak valid`: buat kode baru dari Bot Saya; kode sebelumnya mungkin kedaluwarsa atau sudah digunakan.
- `Token vault tidak dapat dibuka`: pastikan `RKA_TOKEN_VAULT_SECRET` sama seperti saat token disimpan.
- Bot online tetapi diam: pastikan user mengirim pesan pribadi ke profil bot, bukan ke akun pemilik.
