'use strict';

const MESSAGE_CAPABILITIES = Object.freeze({
  text: { apiSupported: true, internal: false, description: "Text biasa, formatting, mention, quote" },
  file: { apiSupported: true, internal: false, description: "Berkas generik untuk kompatibilitas klien lama" },
  rich: { apiSupported: true, internal: false, description: "Konten kaya RKA" },
  image: { apiSupported: true, internal: false, description: "Gambar, caption, thumbnail, metadata ukuran" },
  video: { apiSupported: true, internal: false, description: "Video, caption, durasi, thumbnail" },
  audio: { apiSupported: true, internal: false, description: "Audio dan voice note" },
  document: { apiSupported: true, internal: false, description: "Dokumen, nama file, MIME, ukuran" },
  sticker: { apiSupported: true, internal: false, description: "Stiker statis/animasi" },
  location: { apiSupported: false, internal: false, description: "Lokasi satu kali" },
  live_location: { apiSupported: true, internal: false, apiScope: 'user_rest_surface', description: "Sesi lokasi realtime melalui endpoint pengguna khusus; bukan pesan bebas Bot API" },
  contact: { apiSupported: false, internal: false, description: "Satu kartu kontak" },
  contacts: { apiSupported: false, internal: false, description: "Beberapa kartu kontak" },
  poll: { apiSupported: false, internal: false, description: "Polling dan opsi" },
  poll_update: { apiSupported: true, internal: false, apiScope: 'bot_action', description: "Aksi vote/update pada polling yang sudah ada; bukan bubble pesan" },
  reaction: { apiSupported: true, internal: false, apiScope: 'bot_action', description: "Aksi reaksi emoji pada pesan yang sudah ada; bukan bubble pesan" },
  interactive: { apiSupported: false, internal: false, description: "Pesan interaktif generik" },
  button_reply: { apiSupported: false, internal: false, description: "Balasan tombol" },
  list_reply: { apiSupported: false, internal: false, description: "Balasan daftar pilihan" },
  template: { apiSupported: true, internal: false, description: "Template interaktif dengan judul, isi, dan tombol aksi" },
  product: { apiSupported: false, internal: false, description: "Kartu produk" },
  product_catalog: { apiSupported: false, internal: false, description: "Katalog produk" },
  order: { apiSupported: false, internal: false, description: "Pesanan dan item" },
  payment_request: { apiSupported: true, internal: false, apiScope: 'chat_message', description: "Kartu permintaan pembayaran informasional; tidak memproses atau memverifikasi transaksi" },
  payment_status: { apiSupported: false, internal: false, description: "Status transaksi terverifikasi yang hanya boleh dibuat integrasi server/provider" },
  event: { apiSupported: false, internal: false, description: "Undangan/jadwal acara" },
  group_invite: { apiSupported: false, internal: false, description: "Undangan grup" },
  channel_invite: { apiSupported: false, internal: false, description: "Undangan channel" },
  newsletter_admin_invite: { apiSupported: false, internal: false, description: "Undangan admin channel" },
  call_event: { apiSupported: false, internal: true, description: "Peristiwa panggilan" },
  system: { apiSupported: false, internal: true, description: "Peristiwa sistem" },
  protocol: { apiSupported: false, internal: true, description: "Kontrol protokol" },
  ephemeral_setting: { apiSupported: true, internal: false, apiScope: 'user_rest_surface', description: "Aksi pengaturan masa berlaku pesan melalui endpoint pengaturan percakapan; bukan bubble Bot API" },
  view_once_image: { apiSupported: false, internal: false, description: "Gambar sekali lihat" },
  view_once_video: { apiSupported: false, internal: false, description: "Video sekali lihat" },
  view_once_audio: { apiSupported: false, internal: false, description: "Audio sekali lihat" },
  album: { apiSupported: false, internal: false, description: "Kumpulan media dalam satu pesan" },
  ptv: { apiSupported: false, internal: false, description: "Video pendek bergaya pesan video" },
  document_with_caption: { apiSupported: true, internal: false, description: "Dokumen yang membawa caption dan metadata file" },
  rich_response: { apiSupported: false, internal: false, description: "Konten kaya: teks, tabel, gambar, kode, peta" },
  rich_card: { apiSupported: false, internal: false, description: "Kartu konten dengan aksi" },
  carousel: { apiSupported: false, internal: false, description: "Carousel kartu" },
  code_block: { apiSupported: false, internal: false, description: "Blok kode" },
  table: { apiSupported: false, internal: false, description: "Tabel terstruktur" },
  map: { apiSupported: false, internal: false, description: "Peta dan anotasi" },
  latex: { apiSupported: false, internal: false, description: "Ekspresi matematika" },
  bot_command: { apiSupported: false, internal: false, description: "Perintah bot" },
  bot_feedback: { apiSupported: false, internal: false, description: "Feedback bot" },
  bot_progress: { apiSupported: false, internal: false, description: "Status progres bot" },
  bot_linked_account: { apiSupported: false, internal: false, description: "Metadata akun tertaut bot" },
  story_reply: { apiSupported: false, internal: false, description: "Balasan status/story" },
  status_mention: { apiSupported: false, internal: false, description: "Mention pada status" },
  key_distribution: { apiSupported: false, internal: true, description: "Metadata distribusi kunci; bukan implementasi E2EE" },
  device_sync: { apiSupported: false, internal: true, description: "Metadata sinkronisasi perangkat" },
  history_sync: { apiSupported: false, internal: true, description: "Metadata sinkronisasi riwayat" },
  receipt: { apiSupported: false, internal: true, description: "Status terkirim/diterima/dibaca" },
  sender_key_distribution: { apiSupported: false, internal: true, description: "Metadata key distribution" },
  encrypted_payload: { apiSupported: false, internal: true, description: "Envelope terenkripsi opaque; perlu implementasi kriptografi terpisah" },
  message_edit: { apiSupported: false, internal: false, description: "Edit pesan dengan target dan timestamp" },
  message_revoke: { apiSupported: false, internal: false, description: "Pencabutan pesan" },
  thread_info: { apiSupported: false, internal: false, description: "Metadata thread dan balasan" },
  pin_event: { apiSupported: false, internal: false, description: "Event sistem yang dibuat server saat pesan dipin/dilepas; tidak dapat dikirim langsung" },
  star_event: { apiSupported: false, internal: false, description: "Event sistem yang dibuat server saat pesan disimpan/dihapus dari pesan berbintang" },
  forward_info: { apiSupported: false, internal: false, description: "Asal dan jejak forward" },
  link_preview: { apiSupported: false, internal: false, description: "Preview tautan" },
  rich_text: { apiSupported: false, internal: false, description: "Teks kaya dengan entitas" },
  code_block_v2: { apiSupported: false, internal: false, description: "Blok kode bertipe bahasa" },
  table_data: { apiSupported: false, internal: false, description: "Tabel terstruktur" },
  map_data: { apiSupported: false, internal: false, description: "Peta dengan marker" },
  poll_result: { apiSupported: false, internal: false, description: "Ringkasan hasil polling" },
  poll_end: { apiSupported: false, internal: false, description: "Penutupan polling" },
  quiz: { apiSupported: false, internal: false, description: "Kuis dengan jawaban benar" },
  task: { apiSupported: false, internal: false, description: "Kartu tugas dan penanggung jawab" },
  task_update: { apiSupported: false, internal: false, description: "Pembaruan status tugas" },
  reminder: { apiSupported: false, internal: false, description: "Pengingat terjadwal" },
  checklist: { apiSupported: false, internal: false, description: "Daftar periksa" },
  file_bundle: { apiSupported: false, internal: false, description: "Paket beberapa file" },
  audio_transcript: { apiSupported: false, internal: false, description: "Transkrip audio" },
  audio_stream: { apiSupported: false, internal: false, description: "Metadata stream audio" },
  video_clip: { apiSupported: false, internal: false, description: "Potongan video" },
  gif_media: { apiSupported: false, internal: false, description: "GIF animasi" },
  lottie_sticker: { apiSupported: false, internal: false, description: "Stiker Lottie" },
  sticker_pack: { apiSupported: false, internal: false, description: "Paket stiker" },
  story: { apiSupported: true, internal: false, apiScope: 'user_rest_surface', description: "Publikasi status 24 jam melalui endpoint status khusus; bukan pesan chat Bot API" },
  story_view: { apiSupported: false, internal: false, description: "Event view story yang dibuat server setelah pemeriksaan audience" },
  story_reaction: { apiSupported: true, internal: false, apiScope: 'user_action', description: "Aksi like/unlike status melalui endpoint pengguna dengan pemeriksaan audience; bukan bubble Bot API" },
  channel_post: { apiSupported: false, internal: false, description: "Posting channel" },
  channel_admin_event: { apiSupported: false, internal: false, description: "Event administratif channel yang dibuat server dari operasi berizin" },
  group_event: { apiSupported: false, internal: false, description: "Event keanggotaan grup yang dibuat server setelah perubahan anggota tervalidasi" },
  group_description: { apiSupported: true, internal: false, apiScope: 'user_rest_surface', description: "Perubahan deskripsi grup melalui endpoint admin grup; tidak dikirim sebagai pesan bebas" },
  group_announcement: { apiSupported: false, internal: false, description: "Pengumuman grup" },
  community_invite: { apiSupported: false, internal: false, description: "Undangan komunitas" },
  community_event: { apiSupported: false, internal: false, description: "Event komunitas" },
  membership_request: { apiSupported: true, internal: false, apiScope: 'user_rest_surface', description: "Permintaan bergabung ke workspace publik melalui endpoint join dengan validasi kebijakan keanggotaan" },
  membership_decision: { apiSupported: false, internal: false, description: "Keputusan permintaan anggota yang dibuat server setelah pemeriksaan kewenangan" },
  bot_app_card: { apiSupported: false, internal: false, description: "Kartu aplikasi bot" },
  bot_inline_query: { apiSupported: false, internal: false, description: "Inline query bot" },
  bot_inline_result: { apiSupported: false, internal: false, description: "Hasil inline bot" },
  bot_webhook_event: { apiSupported: false, internal: false, description: "Event webhook bot" },
  bot_menu: { apiSupported: false, internal: false, description: "Menu perintah bot" },
  bot_permission: { apiSupported: false, internal: false, description: "Izin dan scope bot" },
  contact_sync: { apiSupported: false, internal: false, description: "Sinkronisasi kontak" },
  device_info: { apiSupported: false, internal: false, description: "Informasi perangkat" },
  device_link_event: { apiSupported: false, internal: false, description: "Event tautan perangkat" },
  sync_cursor: { apiSupported: false, internal: false, description: "Cursor sinkronisasi" },
  history_sync_chunk: { apiSupported: false, internal: true, description: "Chunk sinkronisasi riwayat terenkripsi" },
  key_envelope: { apiSupported: false, internal: true, description: "Envelope distribusi kunci" },
  security_event: { apiSupported: false, internal: true, description: "Event keamanan" },
  call_offer: { apiSupported: false, internal: false, description: "Penawaran panggilan WebRTC" },
  call_answer: { apiSupported: false, internal: false, description: "Jawaban panggilan WebRTC" },
  ice_candidate: { apiSupported: false, internal: false, description: "Kandidat ICE WebRTC" },
  call_participant: { apiSupported: false, internal: false, description: "Status peserta panggilan" },
  call_group_state: { apiSupported: false, internal: false, description: "Status panggilan grup" },
  call_quality: { apiSupported: false, internal: false, description: "Metrik kualitas panggilan" },
  presence: { apiSupported: false, internal: false, description: "Status online pengguna" },
  typing: { apiSupported: false, internal: false, description: "Indikator sedang mengetik" },
  user_profile_card: { apiSupported: false, internal: false, description: "Kartu profil pengguna" },
  shared_profile: { apiSupported: false, internal: false, description: "Profil yang dibagikan" },
  business_profile: { apiSupported: false, internal: false, description: "Profil bisnis" },
  catalog_message: { apiSupported: false, internal: false, description: "Pesan katalog" },
  product_variant: { apiSupported: false, internal: false, description: "Varian produk" },
  shipping_update: { apiSupported: false, internal: false, description: "Pembaruan pengiriman" },
  invoice: { apiSupported: false, internal: false, description: "Metadata invoice" },
  payment_receipt: { apiSupported: false, internal: false, description: "Bukti status pembayaran" },
  form: { apiSupported: false, internal: false, description: "Formulir interaktif" },
  form_response: { apiSupported: false, internal: false, description: "Jawaban formulir privat; hanya dikirim melalui endpoint respons per anggota" },
  survey: { apiSupported: false, internal: false, description: "Survei" },
  location_request: { apiSupported: false, internal: false, description: "Permintaan berbagi lokasi" },
  location_share_end: { apiSupported: false, internal: false, description: "Akhir sesi berbagi lokasi" },
  read_receipt_batch: { apiSupported: false, internal: true, description: "Batch tanda baca" },
  delivery_receipt_batch: { apiSupported: false, internal: true, description: "Batch tanda terkirim" },
  reaction_summary: { apiSupported: false, internal: false, description: "Ringkasan reaksi" },
  message_acknowledge: { apiSupported: false, internal: true, description: "Acknowledgement pesan per perangkat" },
  protocol_control: { apiSupported: false, internal: true, description: "Kontrol versi protokol" },
  unknown_payload: { apiSupported: false, internal: true, description: "Payload asing untuk forward-compatibility" },
  html_app: { apiSupported: true, internal: false, description: "Mini-app HTML offline dalam sandbox untuk game dan pengalaman interaktif" },
  buttons_message: { apiSupported: false, internal: false, description: "Pesan dengan tombol aksi cepat dan callback tervalidasi" },
  buttons_response: { apiSupported: false, internal: false, description: "Balasan pilihan tombol interaktif" },
  list_message: { apiSupported: false, internal: false, description: "Pesan menu daftar berbagian dengan baris pilihan" },
  list_response: { apiSupported: false, internal: false, description: "Balasan pilihan dari menu daftar" },
  interactive_message: { apiSupported: false, internal: false, description: "Pesan interaktif gabungan header, body, tombol, daftar, atau kartu" },
  interactive_response: { apiSupported: false, internal: false, description: "Respons terstruktur dari pesan interaktif" },
  native_flow_message: { apiSupported: true, internal: false, description: "Alur tombol native dengan aksi balas, buka HTTPS, atau salin teks" },
  native_flow_response: { apiSupported: false, internal: false, description: "Respons bernama dari native flow" },
  poll_creation: { apiSupported: false, internal: false, description: "Pembuatan polling dengan opsi dan batas waktu" },
  product_collection: { apiSupported: false, internal: false, description: "Koleksi produk terstruktur dengan kartu dan keranjang" },
  shop_storefront: { apiSupported: false, internal: false, description: "Etalase toko dengan daftar produk" },
  scheduled_call_creation: { apiSupported: false, internal: false, description: "Kartu jadwal panggilan audio/video dengan RSVP" },
  generic_extension: { apiSupported: true, internal: false, description: "Ekstensi pesan deklaratif buatan developer dengan komponen yang divalidasi" },
  voice_note: { apiSupported: false, internal: false, description: "Voice note dengan waveform, durasi, dan transkrip opsional" },
  media_gallery: { apiSupported: false, internal: false, description: "Galeri campuran gambar, video, dan dokumen dalam satu pesan" },
  location_card: { apiSupported: false, internal: false, description: "Kartu tempat dengan koordinat atau alamat dan tautan peta" },
  rich_document: { apiSupported: false, internal: false, description: "Dokumen kaya dengan heading, paragraf, kutipan, daftar, dan tautan" },
  ai_rich_response: { apiSupported: false, internal: false, description: "Respons AI terstruktur berisi teks, tabel, kode, peta, gambar, dan sumber" },
  template_response: { apiSupported: false, internal: false, description: "Respons pilihan tombol dari pesan template" },
  carousel_response: { apiSupported: false, internal: false, description: "Respons pilihan kartu dari carousel interaktif" },
  carousel_message: { apiSupported: true, internal: false, description: "Carousel kartu media dan aksi yang dapat dipilih" },
  flow_message: { apiSupported: true, internal: false, description: "Form flow bertahap dengan field tervalidasi dan jawaban privat per anggota" },
  contact_bundle: { apiSupported: true, internal: false, description: "Bundel beberapa kartu kontak dalam satu pesan" },
  game_card: { apiSupported: true, internal: false, description: "Kartu mini-game HTML offline dalam sandbox tanpa jaringan atau taruhan" },
  poll_snapshot: { apiSupported: true, internal: false, description: "Snapshot hasil polling yang hanya-baca tanpa identitas pemilih" },
  sticker_pack_message: { apiSupported: true, internal: false, description: "Paket stiker bersama dengan pratinjau dan metadata item" },
  event_invitation: { apiSupported: true, internal: false, description: "Undangan event dengan waktu, lokasi opsional, dan RSVP" },
  route_card: { apiSupported: true, internal: false, description: "Kartu rute multi-stop berisi lokasi pilihan pengirim" },
  music_message: { apiSupported: true, internal: false, description: "Kartu musik dengan metadata track, artwork, pemutar audio opsional, dan lirik bertanda waktu" },
  audio_sticker_message: { apiSupported: true, internal: false, description: "Stiker visual dengan audio pendek terlampir" },
  conditional_reveal_message: { apiSupported: true, internal: false, description: "Pesan spoiler yang dibuka secara manual; efek tampilan RKA, bukan enkripsi" },
  question_message: { apiSupported: true, internal: false, description: "Pertanyaan pilihan cepat dengan 2–8 opsi dan aksi balasan" },
  comment_message: { apiSupported: true, internal: false, description: "Komentar yang tertaut ke pesan target dalam percakapan yang sama" },
  status_prompt_message: { apiSupported: true, internal: false, description: "Prompt kontribusi status bergaya Add Yours dengan aksi salin prompt" },
  motion_photo: { apiSupported: true, internal: false, description: "Foto bergerak dengan pasangan media foto diam dan klip gerak" },
  sticker_annotation: { apiSupported: true, internal: false, description: "Anotasi stiker, teks, atau emoji yang ditempel di atas media" },
  question_response_message: { apiSupported: true, internal: false, description: "Jawaban teks yang ditautkan ke pesan pertanyaan" },
  status_question_answer_message: { apiSupported: true, internal: false, description: "Jawaban untuk pertanyaan status yang ditautkan ke status asal" },
  status_quoted_message: { apiSupported: true, internal: false, description: "Kutipan status beserta jawaban atau teks dan pratinjau" },
  poll_add_option_message: { apiSupported: true, internal: false, description: "Usulan opsi baru untuk polling; perlu persetujuan pemilik polling" },
  ai_prompt_suggestions: { apiSupported: true, internal: false, description: "Saran prompt AI yang dapat dipilih untuk dikirim sebagai balasan" },
  ai_sources_card: { apiSupported: true, internal: false, description: "Kartu sumber dan sitasi yang mendukung jawaban AI" },
  ai_media_collection: { apiSupported: true, internal: false, description: "Koleksi media AI dengan urutan, caption global, dan metadata aset" },
  ai_reel_collection: { apiSupported: true, internal: false, description: "Koleksi reel/video dengan judul, pembuat, dan thumbnail" },
  ai_artifact_card: { apiSupported: true, internal: false, description: "Kartu artefak AI seperti kode, dokumen, tabel, grafik, atau diagram melalui media terdaftar" },
  ai_progress_plan: { apiSupported: true, internal: false, description: "Rencana progres AI dengan tahapan planned, executing, finished, atau failed" },
  ai_feedback_message: { apiSupported: true, internal: false, description: "Umpan balik terstruktur terhadap jawaban bot atau AI" },
  event_response: { apiSupported: true, internal: false, description: "Respons RSVP terhadap pesan acara dengan status dan jumlah tamu" },
  ai_rich_map: { apiSupported: true, internal: false, description: "Peta AI dengan pusat peta, rentang viewport, dan anotasi lokasi terstruktur" },
  ai_rich_table: { apiSupported: true, internal: false, description: "Tabel AI dengan header, baris, dan sel terstruktur" },
  ai_rich_code: { apiSupported: true, internal: false, description: "Kode AI dengan bahasa, blok kode, dan metadata highlight statis" },
  ai_rich_latex: { apiSupported: true, internal: false, description: "Ekspresi matematika LaTeX dengan fallback teks yang aman" },
  ai_image_grid: { apiSupported: true, internal: false, description: "Grid gambar respons AI dari media terdaftar milik pengirim" },
  ai_inline_image: { apiSupported: true, internal: false, description: "Gambar inline di dalam respons AI dengan alt dan caption" },
  ai_dynamic_chart: { apiSupported: true, internal: false, description: "Grafik AI bertipe bar, line, atau pie dengan data numerik tervalidasi" },
  study_quiz: { apiSupported: true, internal: false, description: "Kuis belajar interaktif dengan jawaban privat per peserta dan penjelasan" },
  bot_workflow_card: { apiSupported: true, internal: false, description: "Kartu alur bot dengan daftar langkah, status, dan tombol aksi." },
  approval_request: { apiSupported: true, internal: false, description: "Permintaan persetujuan dengan detail, batas waktu, dan pilihan." },
  approval_response: { apiSupported: true, internal: false, description: "Respons terhadap permintaan persetujuan yang tertaut." },
  workflow_step_update: { apiSupported: true, internal: false, description: "Pembaruan langkah alur kerja dengan status dan ringkasan." },
  code_diff_card: { apiSupported: true, internal: false, description: "Kartu perbandingan perubahan kode berupa teks diff, tanpa eksekusi." },
  voice_transcription_card: { apiSupported: true, internal: false, description: "Transkripsi audio dengan segmen dan penanda waktu." },
  collaborative_canvas_snapshot: { apiSupported: true, internal: false, description: "Snapshot canvas kolaboratif dengan elemen yang dibatasi." },
  automation_recipe_card: { apiSupported: true, internal: false, description: "Kartu resep otomatisasi yang menjelaskan trigger, langkah, dan izin." },
  spoiler_message: { apiSupported: true, internal: false, description: "Pesan teks spoiler yang hanya dibuka setelah tindakan penerima." },
  request_phone_number_message: { apiSupported: true, internal: false, description: "Permintaan berbagi nomor telepon secara sukarela; tidak membaca kontak otomatis." },
  request_location_message: { apiSupported: true, internal: false, description: "Permintaan berbagi lokasi satu kali dengan persetujuan eksplisit." },
  newsletter_follower_invite_message: { apiSupported: true, internal: false, description: "Undangan mengikuti channel/newsletter dengan tautan HTTPS opsional." },
  payment_reminder_message: { apiSupported: true, internal: false, description: "Pengingat informasi tagihan; tidak memproses pembayaran." },
  split_payment_summary_message: { apiSupported: true, internal: false, description: "Ringkasan pembagian biaya yang bersifat informatif, tanpa transaksi." },
  call_log_message: { apiSupported: true, internal: false, description: "Kartu riwayat panggilan; ringkasan saja tanpa signaling panggilan" },
  status_add_yours_message: { apiSupported: true, internal: false, description: "Prompt kontribusi status bergaya Add Yours" },
  status_notification_message: { apiSupported: true, internal: false, description: "Notifikasi aktivitas status seperti reshare atau jawaban" },
  status_sticker_interaction_message: { apiSupported: true, internal: false, description: "Reaksi stiker yang tertaut ke status" },
  request_location_update_message: { apiSupported: true, internal: false, description: "Pemberitahuan pembatalan permintaan lokasi; tidak membawa koordinat" },
  media_annotation_card: { apiSupported: true, internal: false, description: "Anotasi teks/emoji/stiker pada gambar atau video" },
  video_end_card: { apiSupported: true, internal: false, description: "Kartu penutup video dengan profil kreator dan media preview" },
  instant_image_message: { apiSupported: true, internal: false, description: "Varian gambar instan yang dirender sebagai foto biasa" },
  instant_video_message: { apiSupported: true, internal: false, description: "Varian video instan yang dirender sebagai video biasa" },
  group_mention_card: { apiSupported: true, internal: false, description: "Kartu daftar mention visual; tidak memicu notifikasi mention atau mengubah keanggotaan" },
  bot_forwarded_card: { apiSupported: true, internal: false, description: "Kartu atribusi ringkasan pesan yang diteruskan oleh bot tanpa membagikan identitas privat" },
  newsletter_admin_profile_card: { apiSupported: true, internal: false, description: "Kartu profil publik admin channel/newsletter" },
  newsletter_admin_invite_card: { apiSupported: true, internal: false, description: "Undangan tinjauan admin channel; tidak otomatis memberikan hak admin" },
  scheduled_call_update_card: { apiSupported: true, internal: false, description: "Kartu informasi pembatalan/perubahan jadwal panggilan tanpa signaling" },
  event_cover_card: { apiSupported: true, internal: false, description: "Kartu acara dengan gambar cover terdaftar" },
});

const SENDABLE_TYPES = new Set([
  'text', 'file', 'rich', 'image', 'video', 'audio', 'document', 'sticker', 'location', 'contact', 'contacts',
  'poll', 'event', 'interactive', 'button_reply', 'list_reply', 'product', 'product_catalog',
  'order', 'group_invite', 'channel_invite', 'story_reply', 'status_mention', 'album', 'ptv', 'template', 'document_with_caption',
  'rich_response', 'rich_card', 'carousel', 'code_block', 'table', 'map',
  'latex', 'bot_command', 'bot_feedback', 'bot_progress', 'message_edit', 'message_revoke',
  'thread_info', 'forward_info', 'link_preview', 'rich_text',
  'code_block_v2', 'table_data', 'map_data', 'poll_result', 'poll_end', 'quiz', 'task',
  'task_update', 'reminder', 'checklist', 'file_bundle', 'audio_transcript', 'video_clip',
  'gif_media', 'sticker_pack', 'channel_post', 'group_announcement', 'community_invite',
  'community_event', 'bot_app_card', 'bot_inline_result', 'bot_menu', 'user_profile_card',
  'shared_profile', 'business_profile', 'catalog_message', 'product_variant', 'shipping_update',
  'invoice', 'payment_receipt', 'form', 'survey', 'location_request',
  'location_share_end', 'reaction_summary', 'html_app', 'generic_extension',
  'buttons_message', 'buttons_response', 'list_message', 'list_response', 'interactive_message',
  'interactive_response', 'native_flow_message', 'native_flow_response', 'poll_creation',
  'product_collection', 'shop_storefront', 'scheduled_call_creation',
  'voice_note', 'lottie_sticker', 'media_gallery', 'location_card', 'rich_document',
  'ai_rich_response', 'template_response', 'carousel_response', 'audio_stream',
  'carousel_message', 'flow_message', 'contact_bundle', 'game_card', 'poll_snapshot',
  'sticker_pack_message', 'event_invitation', 'route_card',
  'music_message', 'audio_sticker_message', 'conditional_reveal_message', 'question_message', 'comment_message', 'status_prompt_message',
  'motion_photo', 'sticker_annotation', 'question_response_message', 'status_question_answer_message', 'status_quoted_message', 'poll_add_option_message',
  'ai_prompt_suggestions', 'ai_sources_card', 'ai_media_collection', 'ai_reel_collection', 'ai_artifact_card', 'ai_progress_plan', 'ai_feedback_message', 'event_response',
  'ai_rich_map', 'ai_rich_table', 'ai_rich_code', 'ai_rich_latex', 'ai_image_grid', 'ai_inline_image', 'ai_dynamic_chart', 'study_quiz',
  'bot_workflow_card', 'approval_request', 'approval_response', 'workflow_step_update', 'code_diff_card', 'voice_transcription_card', 'collaborative_canvas_snapshot', 'automation_recipe_card',
  'spoiler_message', 'request_phone_number_message', 'request_location_message', 'newsletter_follower_invite_message', 'payment_request', 'payment_reminder_message', 'split_payment_summary_message',
  'call_log_message', 'status_add_yours_message', 'status_notification_message', 'status_sticker_interaction_message', 'request_location_update_message', 'media_annotation_card', 'video_end_card',
  'instant_image_message', 'instant_video_message', 'group_mention_card', 'bot_forwarded_card', 'newsletter_admin_profile_card', 'newsletter_admin_invite_card', 'scheduled_call_update_card', 'event_cover_card', 'newsletter_admin_invite'
]);
const BOT_ACTION_TYPES = new Set(['reaction', 'poll_update']);
const USER_ACTION_TYPES = new Set(['story_reaction']);
const ACTION_SENDABLE_TYPES = new Set([...BOT_ACTION_TYPES, ...USER_ACTION_TYPES]);
const SPECIALIZED_SENDABLE_TYPES = new Set(['live_location', 'story', 'ephemeral_setting', 'group_description', 'membership_request']);
const SERVER_GENERATED_TYPES = new Set(['form_response', 'payment_status', 'pin_event', 'star_event', 'story_view', 'channel_admin_event', 'group_event', 'membership_decision']);
const MEDIA_TYPES = new Set(['image','video','instant_image_message','instant_video_message','audio','audio_stream','voice_note','document','document_with_caption','sticker','lottie_sticker','ptv','gif_media','video_clip','audio_sticker_message']);
const STRUCTURED_TYPES = new Set([...SENDABLE_TYPES].filter(t => !MEDIA_TYPES.has(t) && !['text','file'].includes(t)));
const MAX_PAYLOAD_BYTES = 64 * 1024;

function validateMessageEnvelope(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { ok: false, error: 'message harus berupa object.' };
  const type = String(input.type || '').trim().toLowerCase();
  const capability = MESSAGE_CAPABILITIES[type];
  if (!capability) return { ok: false, error: 'type pesan tidak dikenal.' };
  if (capability.internal || !SENDABLE_TYPES.has(type)) return { ok: false, error: `type ${type} terdaftar di schema, tetapi belum didukung untuk pengiriman publik lintas klien.` };
  if (type === 'text' && (typeof input.text !== 'string' || !input.text.trim())) return { ok: false, error: 'text wajib berupa string yang tidak kosong.' };
  if (MEDIA_TYPES.has(type) && typeof (input.media_id || input.mediaId) !== 'string') return { ok: false, error: `media_id wajib untuk tipe ${type}.` };
  if (input.context && (typeof input.context !== 'object' || Array.isArray(input.context))) return { ok: false, error: 'context harus berupa object.' };
  const payload = input.payload ?? input.data ?? null;
  if (STRUCTURED_TYPES.has(type) && (!payload || typeof payload !== 'object' || Array.isArray(payload))) return { ok: false, error: `payload object wajib untuk tipe ${type}.` };
  if (type === 'rich' && payload) {
    const richKind = String(payload._rkaType || payload.k || payload.type || '').toLowerCase();
    if (SERVER_GENERATED_TYPES.has(richKind)) return { ok: false, error: `Tipe ${richKind} hanya dapat dibuat oleh alur server privat.` };
    const richKinds = new Set([...SENDABLE_TYPES].filter(kind => !['rich','text','file', ...MEDIA_TYPES].includes(kind)));
    if (richKinds.has(richKind)) {
      const nested = validateMessageEnvelope({ type: richKind, text: input.text, media_id: input.media_id || input.mediaId, payload });
      if (!nested.ok) return nested;
    }
  }
  if (payload) {
    let bytes;
    try { bytes = Buffer.byteLength(JSON.stringify(payload), 'utf8'); } catch { return { ok: false, error: 'payload bukan JSON yang valid.' }; }
    if (bytes > MAX_PAYLOAD_BYTES) return { ok: false, error: `payload melebihi batas ${MAX_PAYLOAD_BYTES} byte.` };
  }
  if (type === 'location') {
    const p = payload || input;
    const lat = Number(p.latitude), lon = Number(p.longitude);
    if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lon) || lon < -180 || lon > 180) return { ok: false, error: 'latitude/longitude lokasi tidak valid.' };
  }
  if (type === 'map' || type === 'map_data') {
    const hasCoords = payload.latitude !== undefined || payload.longitude !== undefined;
    const hasAddress = String(payload.address || payload.name || payload.title || '').trim();
    if (hasCoords) {
      const lat = Number(payload.latitude), lon = Number(payload.longitude);
      if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lon) || lon < -180 || lon > 180) return { ok: false, error: 'Koordinat peta tidak valid.' };
    } else if (!hasAddress) return { ok: false, error: 'Peta membutuhkan koordinat atau alamat.' };
    const markers = payload.markers || payload.locations || [];
    if (!Array.isArray(markers) || markers.length > 50) return { ok: false, error: 'Peta maksimal 50 marker.' };
    for (const marker of markers) {
      const lat = Number(marker?.latitude), lon = Number(marker?.longitude);
      if ((marker?.latitude !== undefined || marker?.longitude !== undefined) && (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lon) || lon < -180 || lon > 180)) return { ok: false, error: 'Koordinat marker peta tidak valid.' };
    }
  }
  if (type === 'table' || type === 'table_data') {
    const columns = payload.columns || payload.headers || [];
    const rows = payload.rows || payload.data || [];
    if (!Array.isArray(columns) || columns.length > 12 || !Array.isArray(rows) || rows.length > 30) return { ok: false, error: 'Tabel maksimal 12 kolom dan 30 baris.' };
    if (rows.some(row => !Array.isArray(row) && (!row || typeof row !== 'object'))) return { ok: false, error: 'Setiap baris tabel harus berupa array atau object.' };
    if (rows.some(row => Array.isArray(row) && row.length > 12)) return { ok: false, error: 'Setiap baris tabel maksimal 12 sel.' };
  }
  if (type === 'link_preview' && payload.url) {
    try { const url = new URL(String(payload.url)); if (url.protocol !== 'https:' || url.username || url.password) return { ok: false, error: 'Pratinjau tautan hanya menerima URL HTTPS tanpa kredensial.' }; }
    catch { return { ok: false, error: 'URL pratinjau tidak valid.' }; }
  }
  if (type === 'rich_text' && payload.segments !== undefined) {
    if (!Array.isArray(payload.segments) || payload.segments.length > 100 || payload.segments.some(segment => !(typeof segment === 'string' || (segment && typeof segment === 'object' && typeof (segment.text || segment.value || '') === 'string')))) return { ok: false, error: 'Segmen rich-text tidak valid.' };
  }
  if (type === 'html_app') {
    const title = String(payload.title || '').trim();
    const html = typeof payload.html === 'string' ? payload.html : '';
    if (!title || title.length > 100) return { ok: false, error: 'html_app membutuhkan judul maksimal 100 karakter.' };
    if (!html.trim()) return { ok: false, error: 'html_app membutuhkan dokumen HTML.' };
    if (Buffer.byteLength(html, 'utf8') > 28 * 1024) return { ok: false, error: 'HTML mini-app maksimal 28 KB.' };
    // Inline HTML/CSS/JS is allowed for offline games. External navigation, frames,
    // forms, plugins, remote scripts and refresh redirects are never allowed.
    if (/<\s*(?:iframe|frame|frameset|object|embed|applet|portal|form|base)\b/i.test(html) ||
        /<\s*script\b[^>]*\bsrc\s*=/i.test(html) ||
        /<\s*link\b[^>]*\bhref\s*=/i.test(html) ||
        /<\s*meta\b[^>]*http-equiv\s*=\s*["']?refresh/i.test(html) ||
        /\b(?:src|href|srcset|action|formaction)\s*=\s*["']?\s*(?:https?:|\/\/|file:|javascript:|intent:|ftp:)/i.test(html)) {
      return { ok: false, error: 'HTML mini-app hanya boleh berjalan offline tanpa iframe, form, plugin, redirect, atau resource eksternal.' };
    }
  }
  if (type === 'poll' || type === 'poll_creation') {
    const p = payload;
    const question = String(p.question || p.q || '').trim();
    const options = p.options || p.opts;
    if (!question || !Array.isArray(options) || options.length < 2 || options.length > 12 || options.some(x => !(typeof x === 'string' ? x.trim() : String(x?.text || '').trim()))) return { ok: false, error: 'poll membutuhkan question dan 2–12 options yang valid.' };
    if (options.some(x => x && typeof x === 'object' && (String(x.mediaId || x.media_id || '').length > 120 || String(x.altText || '').length > 160))) return { ok: false, error: 'Poll option mediaId maksimal 120 karakter dan altText maksimal 160 karakter.' };
  }
  if (type === 'contact') {
    if (!String(payload.displayName || payload.name || '').trim()) return { ok: false, error: 'contact membutuhkan displayName atau name.' };
    if (!String(payload.phone || payload.phone_e164 || payload.email || '').trim()) return { ok: false, error: 'contact membutuhkan nomor telepon atau email.' };
  }
  if (type === 'event') {
    if (!String(payload.title || '').trim()) return { ok: false, error: 'event membutuhkan title.' };
    if (payload.startsAt && !Number.isFinite(Date.parse(payload.startsAt))) return { ok: false, error: 'event.startsAt tidak valid.' };
    if (payload.endsAt && !Number.isFinite(Date.parse(payload.endsAt))) return { ok: false, error: 'event.endsAt tidak valid.' };
    if (payload.startsAt && payload.endsAt && Date.parse(payload.endsAt) < Date.parse(payload.startsAt)) return { ok: false, error: 'event.endsAt tidak boleh sebelum startsAt.' };
  }
  if (type === 'form') {
    if (!String(payload.title || '').trim() || !Array.isArray(payload.fields) || payload.fields.length < 1 || payload.fields.length > 20) return { ok: false, error: 'form membutuhkan title dan 1–20 fields.' };
    const keys = new Set();
    for (const field of payload.fields) {
      const key = String(field?.id || field?.name || '').trim();
      if (!key || key.length > 64 || keys.has(key)) return { ok: false, error: 'Setiap field formulir harus memiliki id unik maksimal 64 karakter.' };
      keys.add(key);
      if (!String(field.label || field.name || '').trim()) return { ok: false, error: 'Setiap field formulir membutuhkan label.' };
      if (!['text','textarea','email','number','date','select'].includes(field.type || 'text')) return { ok: false, error: 'Tipe field formulir tidak didukung.' };
      if (field.type === 'select' && (!Array.isArray(field.options) || field.options.length < 1 || field.options.length > 20)) return { ok: false, error: 'Field select membutuhkan 1–20 options.' };
    }
  }
  if (type === 'contacts' && (!Array.isArray(payload.contacts) || payload.contacts.length < 1 || payload.contacts.length > 20 || payload.contacts.some(c => !c || typeof c !== 'object' || Array.isArray(c)))) return { ok: false, error: 'contacts.payload.contacts harus berisi 1–20 object kontak.' };
  if (['carousel','interactive','rich_response'].includes(type)) {
    if (!Array.isArray(payload.cards) || payload.cards.length < 1 || payload.cards.length > 10 || payload.cards.some(card => !card || typeof card !== 'object' || Array.isArray(card))) return { ok: false, error: `${type} membutuhkan 1–10 object cards.` };
  }
  if (type === 'rich_card' && !String(payload.title || payload.heading || '').trim() && !String(payload.body || payload.description || '').trim()) return { ok: false, error: 'rich_card membutuhkan judul atau isi.' };
  if (['quiz'].includes(type)) {
    const questions = payload.questions;
    if (!Array.isArray(questions) || questions.length < 1 || questions.length > 50) return { ok: false, error: 'quiz membutuhkan 1–50 questions.' };
    for (const q of questions) {
      if (!q || !Array.isArray(q.options) || q.options.length < 2 || q.options.length > 8) return { ok: false, error: 'Setiap soal quiz membutuhkan 2–8 options.' };
      const correct = Number(q.correctIndex ?? q.correctAnswerIndex);
      if (!Number.isInteger(correct) || correct < 0 || correct >= q.options.length) return { ok: false, error: 'Setiap soal quiz membutuhkan correctIndex yang valid.' };
    }
  }
  if (['task','task_update','checklist'].includes(type)) {
    if (!Array.isArray(payload.items) || payload.items.length < 1 || payload.items.length > 50 || payload.items.some(item => !(typeof item === 'string' ? item.trim() : String(item?.title || item?.text || item?.t || '').trim()))) return { ok: false, error: `${type} membutuhkan 1–50 item tugas yang valid.` };
  }
  if (type === 'template') {
    const title = String(payload.title || '').trim();
    const body = String(payload.body || payload.text || '').trim();
    const actions = Array.isArray(payload.actions) ? payload.actions : [];
    if (!title || title.length > 100 || body.length > 3000 || actions.length > 8) return { ok: false, error: 'template membutuhkan title, body maksimal 3000 karakter, dan maksimal 8 actions.' };
    for (const action of actions) {
      const id = String(action?.id || '').trim();
      const label = String(action?.label || action?.text || '').trim();
      const kind = String(action?.type || 'reply').toLowerCase();
      if (!id || id.length > 64 || !label || label.length > 80 || !['reply','url','open_url','copy','copy_text'].includes(kind)) return { ok: false, error: 'Action template tidak valid.' };
      if (['url','open_url'].includes(kind)) {
        try { const url = new URL(String(action.url || action.value || '')); if (url.protocol !== 'https:' || url.username || url.password) return { ok: false, error: 'Action URL template harus HTTPS tanpa kredensial.' }; }
        catch { return { ok: false, error: 'Action URL template tidak valid.' }; }
      }
    }
  }
  if (type === 'product') {
    const productId = String(payload.id || payload.productId || payload.sku || '').trim();
    const price = Number(payload.price ?? payload.unitPrice ?? payload.amount);
    if (!productId || !String(payload.title || payload.name || '').trim() || !Number.isFinite(price) || price < 0 || price > 1e12) return { ok: false, error: 'product membutuhkan id, nama, dan harga valid.' };
  }
  if (['catalog_message','product_catalog','product_collection','shop_storefront'].includes(type)) {
    const products = Array.isArray(payload.products) ? payload.products : payload.items;
    if (!Array.isArray(products) || products.length < 1 || products.length > 50) return { ok: false, error: `${type} membutuhkan 1–50 produk.` };
    const ids = new Set();
    for (const product of products) {
      const productId = String(product?.id || product?.productId || product?.sku || '').trim();
      const price = Number(product?.price ?? product?.unitPrice ?? product?.amount);
      if (!productId || ids.has(productId) || !String(product?.title || product?.name || '').trim() || !Number.isFinite(price) || price < 0 || price > 1e12) return { ok: false, error: 'Setiap produk membutuhkan id unik, nama, dan harga valid.' };
      ids.add(productId);
    }
  }
  if (['album','media_gallery'].includes(type) && (!Array.isArray(payload.items) || payload.items.length < 2 || payload.items.length > 10 || payload.items.some(item => !(typeof item === 'string' ? item : (item?.mediaId || item?.media_id))))) return { ok: false, error: `${type} membutuhkan 2–10 media items.` };
  if (type === 'file_bundle' && (!Array.isArray(payload.items) || payload.items.length < 1 || payload.items.length > 20 || payload.items.some(item => !(item?.mediaId || item?.media_id)))) return { ok: false, error: 'file_bundle membutuhkan 1–20 media items.' };
  if (type === 'audio_transcript' && !String(payload.transcript || payload.text || '').trim()) return { ok: false, error: 'audio_transcript membutuhkan transcript.' };
  if (type === 'survey') {
    if (!String(payload.title || '').trim() || !Array.isArray(payload.questions) || payload.questions.length < 1 || payload.questions.length > 20) return { ok: false, error: 'survey membutuhkan title dan 1–20 questions.' };
    const ids = new Set();
    for (const [index, question] of payload.questions.entries()) {
      const qid = String(question?.id || `q_${index + 1}`).trim();
      const kind = String(question?.type || 'single').toLowerCase();
      if (!qid || qid.length > 64 || ids.has(qid) || !String(question?.prompt || question?.question || '').trim()) return { ok: false, error: 'Setiap pertanyaan survey membutuhkan id unik dan prompt.' };
      ids.add(qid);
      if (!['single','multiple','text','textarea'].includes(kind)) return { ok: false, error: 'Tipe pertanyaan survey tidak didukung.' };
      if (['single','multiple'].includes(kind) && (!Array.isArray(question.options) || question.options.length < 2 || question.options.length > 12)) return { ok: false, error: 'Pilihan survey membutuhkan 2–12 opsi.' };
    }
  }
  if (type === 'bot_feedback') {
    if (!String(payload.title || payload.question || '').trim()) return { ok: false, error: 'bot_feedback membutuhkan title atau question.' };
  }
  if (type === 'reminder') {
    if (!String(payload.title || payload.text || '').trim()) return { ok: false, error: 'reminder membutuhkan title atau text.' };
    const due = payload.dueAt || payload.due_at || payload.remindAt;
    if (due && !Number.isFinite(Date.parse(due))) return { ok: false, error: 'Waktu reminder tidak valid.' };
  }
  if (type === 'buttons_message' || type === 'native_flow_message') {
    const buttons = Array.isArray(payload.buttons) ? payload.buttons : [];
    const max = type === 'buttons_message' ? 3 : 10;
    if (!String(payload.title || payload.body || '').trim() || buttons.length < 1 || buttons.length > max) return { ok: false, error: `${type} membutuhkan judul/isi dan 1–${max} tombol.` };
    const ids = new Set();
    for (const [index, button] of buttons.entries()) {
      const bid = String(button?.id || button?.name || '').trim();
      const label = String(button?.label || button?.title || button?.displayText || '').trim();
      const kind = String(button?.type || button?.action || 'reply').toLowerCase();
      if (!bid || bid.length > 64 || ids.has(bid) || !label || label.length > 80 || !['reply','url','open_url','copy','copy_text','callback'].includes(kind)) return { ok: false, error: `Tombol ${index + 1} tidak valid.` };
      ids.add(bid);
      if (['url','open_url'].includes(kind)) {
        try { const url = new URL(String(button.url || button.value || '')); if (url.protocol !== 'https:' || url.username || url.password) return { ok: false, error: 'Tombol tautan harus menggunakan HTTPS tanpa kredensial.' }; }
        catch { return { ok: false, error: 'URL tombol tidak valid.' }; }
      }
      if (['reply'].includes(kind) && !String(button.text || button.value || button.replyText || label).trim()) return { ok: false, error: `Tombol ${index + 1} membutuhkan teks balasan.` };
    }
  }
  if (type === 'list_message') {
    const sections = Array.isArray(payload.sections) ? payload.sections : [];
    if (!String(payload.title || '').trim() || sections.length < 1 || sections.length > 10) return { ok: false, error: 'list_message membutuhkan judul dan 1–10 sections.' };
    const ids = new Set(); let total = 0;
    for (const [sectionIndex, section] of sections.entries()) {
      const rows = Array.isArray(section?.rows) ? section.rows : [];
      if (rows.length < 1 || rows.length > 10) return { ok: false, error: `Section ${sectionIndex + 1} membutuhkan 1–10 rows.` };
      total += rows.length;
      for (const [rowIndex, row] of rows.entries()) {
        const rid = String(row?.id || '').trim(), title = String(row?.title || row?.label || '').trim();
        if (!rid || rid.length > 64 || ids.has(rid) || !title || title.length > 100 || String(row?.description || '').length > 240) return { ok: false, error: `Baris ${rowIndex + 1} pada section ${sectionIndex + 1} tidak valid.` };
        ids.add(rid);
      }
    }
    if (total > 50) return { ok: false, error: 'list_message maksimal 50 rows.' };
  }
  if (type === 'interactive_message') {
    const variants = ['buttons','sections','cards'].filter(key => Array.isArray(payload[key]) && payload[key].length > 0);
    if (variants.length !== 1 || !String(payload.body || payload.text || payload.header?.title || '').trim()) return { ok: false, error: 'interactive_message membutuhkan body/header dan tepat satu varian buttons, sections, atau cards.' };
    if (variants[0] === 'buttons') {
      const nested = validateMessageEnvelope({ type: 'buttons_message', payload: { title: payload.header?.title || payload.body || payload.text, buttons: payload.buttons } });
      if (!nested.ok) return nested;
    } else if (variants[0] === 'sections') {
      const nested = validateMessageEnvelope({ type: 'list_message', payload: { title: payload.header?.title || payload.body || payload.text, sections: payload.sections } });
      if (!nested.ok) return nested;
    } else if (payload.cards.length > 10 || payload.cards.some(card => !card || typeof card !== 'object' || !String(card.title || card.body || card.description || '').trim())) return { ok: false, error: 'interactive_message cards harus berisi 1–10 kartu berjudul.' };
  }
  if (type === 'buttons_response') {
    if (!String(payload.messageId || payload.message_id || '').trim() || !String(payload.buttonId || payload.selectedId || '').trim() || !String(payload.label || payload.selectedLabel || '').trim()) return { ok: false, error: 'buttons_response membutuhkan messageId, buttonId, dan label.' };
  }
  if (type === 'list_response') {
    if (!String(payload.messageId || payload.message_id || '').trim() || !String(payload.rowId || payload.selectedId || '').trim() || !String(payload.title || payload.selectedLabel || '').trim()) return { ok: false, error: 'list_response membutuhkan messageId, rowId, dan title.' };
  }
  if (type === 'interactive_response') {
    if (!String(payload.messageId || payload.message_id || '').trim() || !String(payload.responseId || payload.selectedId || payload.text || '').trim()) return { ok: false, error: 'interactive_response membutuhkan messageId dan responseId/selectedId/text.' };
  }
  if (type === 'native_flow_response') {
    if (!String(payload.messageId || payload.message_id || '').trim() || !String(payload.name || payload.flowName || '').trim()) return { ok: false, error: 'native_flow_response membutuhkan messageId dan name.' };
    const params = payload.params ?? payload.paramsJson ?? {};
    if (!(params && typeof params === 'object' && !Array.isArray(params)) && !(typeof params === 'string' && params.length <= 4000)) return { ok: false, error: 'native_flow_response params harus berupa object atau JSON string maksimal 4 KB.' };
  }
  if (type === 'scheduled_call_creation') {
    if (!String(payload.title || '').trim() || !payload.startsAt || !Number.isFinite(Date.parse(payload.startsAt))) return { ok: false, error: 'scheduled_call_creation membutuhkan title dan startsAt yang valid.' };
    if (!['audio','video'].includes(String(payload.callType || payload.call_type || 'video').toLowerCase())) return { ok: false, error: 'callType hanya boleh audio atau video.' };
    const duration = Number(payload.durationMinutes || 30);
    if (!Number.isInteger(duration) || duration < 5 || duration > 240) return { ok: false, error: 'durationMinutes harus 5–240 menit.' };
    if (payload.meetingUrl) {
      try { const url = new URL(String(payload.meetingUrl)); if (url.protocol !== 'https:' || url.username || url.password) return { ok: false, error: 'meetingUrl harus HTTPS tanpa kredensial.' }; }
      catch { return { ok: false, error: 'meetingUrl tidak valid.' }; }
    }
  }

  if (type === 'carousel_message') {
    const cards = Array.isArray(payload.cards) ? payload.cards : [];
    if (!String(payload.title || '').trim() || cards.length < 2 || cards.length > 10) return { ok: false, error: 'carousel_message membutuhkan judul dan 2–10 kartu.' };
    const ids = new Set();
    for (const [index, card] of cards.entries()) {
      const cardId = String(card?.id || card?.cardId || '').trim();
      if (!cardId || cardId.length > 64 || ids.has(cardId) || !String(card?.title || '').trim() || String(card?.description || card?.body || '').length > 800) return { ok: false, error: `Kartu carousel ${index + 1} tidak valid.` };
      ids.add(cardId);
      const actions = Array.isArray(card.actions) ? card.actions : [];
      if (actions.length > 3) return { ok: false, error: 'Setiap kartu carousel maksimal 3 aksi.' };
      const actionIds = new Set();
      for (const action of actions) {
        const aid = String(action?.id || action?.actionId || '').trim();
        const label = String(action?.label || action?.title || '').trim();
        const kind = String(action?.type || 'reply').toLowerCase();
        if (!aid || aid.length > 64 || actionIds.has(aid) || !label || label.length > 80 || !['reply','callback','url','open_url','copy','copy_text'].includes(kind)) return { ok: false, error: 'Aksi carousel tidak valid.' };
        actionIds.add(aid);
        if (['url','open_url'].includes(kind)) { try { const url = new URL(String(action.url || action.value || '')); if (url.protocol !== 'https:' || url.username || url.password) return { ok: false, error: 'Aksi carousel harus memakai HTTPS.' }; } catch { return { ok: false, error: 'URL aksi carousel tidak valid.' }; } }
      }
    }
  }
  if (type === 'flow_message') {
    const fields = Array.isArray(payload.fields) ? payload.fields : [];
    if (!String(payload.title || '').trim() || fields.length < 1 || fields.length > 20) return { ok: false, error: 'flow_message membutuhkan judul dan 1–20 field.' };
    const ids = new Set();
    for (const [index, field] of fields.entries()) {
      const fid = String(field?.id || field?.name || '').trim();
      const label = String(field?.label || field?.title || '').trim();
      const kind = String(field?.type || 'text').toLowerCase();
      if (!fid || fid.length > 64 || ids.has(fid) || !label || label.length > 100 || !['text','textarea','number','select','multiple','date','boolean'].includes(kind)) return { ok: false, error: `Field flow ${index + 1} tidak valid.` };
      ids.add(fid);
      if (['select','multiple'].includes(kind) && (!Array.isArray(field.options) || field.options.length < 2 || field.options.length > 10 || field.options.some(x => typeof x !== 'string' || !x.trim() || x.length > 120))) return { ok: false, error: `Pilihan field ${label} harus memiliki 2–10 opsi.` };
      if (field.required !== undefined && typeof field.required !== 'boolean') return { ok: false, error: `Flag required field ${label} tidak valid.` };
    }
    if (String(payload.submitLabel || 'Kirim').length > 40) return { ok: false, error: 'submitLabel maksimal 40 karakter.' };
  }
  if (type === 'contact_bundle') {
    const contacts = Array.isArray(payload.contacts) ? payload.contacts : [];
    if (contacts.length < 1 || contacts.length > 20) return { ok: false, error: 'contact_bundle membutuhkan 1–20 kontak.' };
    const phones = new Set();
    for (const contact of contacts) {
      const name = String(contact?.displayName || contact?.name || '').trim();
      const phone = String(contact?.phone || contact?.phone_e164 || '').replace(/[\s()-]/g, '');
      if (!name || name.length > 100 || !/^\+?[0-9]{7,18}$/.test(phone) || phones.has(phone)) return { ok: false, error: 'Setiap kontak harus memiliki nama dan nomor unik yang valid.' };
      phones.add(phone);
      if (contact.email && (String(contact.email).length > 160 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(contact.email)))) return { ok: false, error: 'Email kontak tidak valid.' };
    }
  }
  if (type === 'game_card') {
    const category = String(payload.category || 'puzzle').toLowerCase();
    if (!['puzzle','quiz','memory','learning','arcade'].includes(category)) return { ok: false, error: 'Kategori game yang didukung: puzzle, quiz, memory, learning, atau arcade.' };
    const nested = validateMessageEnvelope({ type: 'html_app', payload: { title: payload.title, description: payload.description, html: payload.html } });
    if (!nested.ok) return nested;
  }
  if (type === 'poll_snapshot') {
    const options = Array.isArray(payload.options) ? payload.options : [];
    const total = Number(payload.totalVotes || payload.totalVoters || 0);
    if (!String(payload.question || '').trim() || options.length < 2 || options.length > 12 || !Number.isInteger(total) || total < 0) return { ok: false, error: 'poll_snapshot membutuhkan pertanyaan, 2–12 opsi, dan totalVotes valid.' };
    let sum = 0;
    for (const option of options) {
      const count = Number(typeof option === 'object' ? option.votes : 0);
      if (!(typeof option === 'string' || String(option?.text || '').trim()) || !Number.isInteger(count) || count < 0) return { ok: false, error: 'Opsi hasil polling tidak valid.' };
      sum += count;
    }
    if (sum > total) return { ok: false, error: 'Jumlah suara opsi tidak boleh melebihi totalVotes.' };
  }
  if (type === 'sticker_pack_message') {
    const items = Array.isArray(payload.items) ? payload.items : [];
    if (!String(payload.title || payload.packName || '').trim() || items.length < 1 || items.length > 30) return { ok: false, error: 'sticker_pack_message membutuhkan nama paket dan 1–30 stiker.' };
    const ids = items.map(item => String(typeof item === 'string' ? item : (item?.mediaId || item?.media_id) || '').trim());
    if (ids.some(id => !id || id.length > 120) || new Set(ids).size !== ids.length) return { ok: false, error: 'ID stiker harus unik dan valid.' };
  }
  if (type === 'event_invitation') {
    const start = Date.parse(payload.startsAt || payload.startTime || '');
    const end = payload.endsAt || payload.endTime ? Date.parse(payload.endsAt || payload.endTime) : NaN;
    if (!String(payload.title || '').trim() || !Number.isFinite(start) || (Number.isFinite(end) && end <= start)) return { ok: false, error: 'event_invitation membutuhkan judul dan waktu mulai valid; waktu akhir harus setelah waktu mulai.' };
    if (String(payload.description || '').length > 2000 || String(payload.location || '').length > 200) return { ok: false, error: 'Deskripsi/lokasi event terlalu panjang.' };
  }
  if (type === 'route_card') {
    const stops = Array.isArray(payload.stops) ? payload.stops : [];
    if (!String(payload.title || '').trim() || stops.length < 2 || stops.length > 10) return { ok: false, error: 'route_card membutuhkan judul dan 2–10 titik rute.' };
    if (!['driving','walking','cycling','transit'].includes(String(payload.travelMode || 'driving').toLowerCase())) return { ok: false, error: 'travelMode rute tidak valid.' };
    for (const stop of stops) {
      const hasAddress = String(stop?.address || stop?.label || '').trim();
      const hasCoords = stop?.latitude !== undefined || stop?.longitude !== undefined;
      if (!hasAddress && !hasCoords) return { ok: false, error: 'Setiap titik rute membutuhkan label/alamat atau koordinat.' };
      if (hasCoords) { const lat = Number(stop.latitude), lon = Number(stop.longitude); if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lon) || lon < -180 || lon > 180) return { ok: false, error: 'Koordinat titik rute tidak valid.' }; }
    }
  }

  if (type === 'voice_note') {
    const duration = Number(payload.durationSeconds ?? payload.duration ?? 0);
    const waveform = payload.waveform;
    if (!Number.isFinite(duration) || duration < 0 || duration > 600) return { ok: false, error: 'voice_note.durationSeconds harus 0–600 detik.' };
    if (waveform !== undefined && (!Array.isArray(waveform) || waveform.length > 128 || waveform.some(x => !Number.isFinite(Number(x)) || Number(x) < 0 || Number(x) > 100))) return { ok: false, error: 'voice_note.waveform maksimal 128 nilai dari 0–100.' };
    if (payload.transcript !== undefined && (typeof payload.transcript !== 'string' || payload.transcript.length > 5000)) return { ok: false, error: 'Transkrip voice note maksimal 5000 karakter.' };
  }
  if (type === 'lottie_sticker') {
    const format = String(payload.format || 'tgs').toLowerCase();
    if (!['tgs','json','webp','webm'].includes(format)) return { ok: false, error: 'Format lottie_sticker harus tgs, json, webp, atau webm.' };
    if (payload.width !== undefined && (!Number.isInteger(Number(payload.width)) || Number(payload.width) < 1 || Number(payload.width) > 1024)) return { ok: false, error: 'Lebar stiker tidak valid.' };
    if (payload.height !== undefined && (!Number.isInteger(Number(payload.height)) || Number(payload.height) < 1 || Number(payload.height) > 1024)) return { ok: false, error: 'Tinggi stiker tidak valid.' };
  }
  if (type === 'location_card') {
    const hasCoords = payload.latitude !== undefined || payload.longitude !== undefined;
    const hasAddress = String(payload.address || payload.locationName || '').trim();
    if (!String(payload.title || payload.name || '').trim() || (!hasCoords && !hasAddress)) return { ok: false, error: 'location_card membutuhkan title dan koordinat atau alamat.' };
    if (hasCoords) { const lat = Number(payload.latitude), lon = Number(payload.longitude); if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lon) || lon < -180 || lon > 180) return { ok: false, error: 'Koordinat location_card tidak valid.' }; }
  }
  if (type === 'rich_document') {
    const blocks = Array.isArray(payload.blocks) ? payload.blocks : [];
    if (!String(payload.title || '').trim() || blocks.length < 1 || blocks.length > 30) return { ok: false, error: 'rich_document membutuhkan judul dan 1–30 blok.' };
    const allowed = new Set(['heading','text','paragraph','quote','list','code','link']);
    for (const block of blocks) {
      const kind = String(block?.type || 'text').toLowerCase();
      if (!allowed.has(kind) || (!String(block?.text || block?.value || block?.title || '').trim() && kind !== 'list')) return { ok: false, error: 'Blok rich_document tidak valid.' };
      if (kind === 'list' && (!Array.isArray(block.items) || block.items.length < 1 || block.items.length > 20 || block.items.some(x => typeof x !== 'string' || x.length > 500))) return { ok: false, error: 'Daftar rich_document harus berisi 1–20 item.' };
      if (kind === 'link') { try { const u = new URL(String(block.url || '')); if (u.protocol !== 'https:' || u.username || u.password) return { ok: false, error: 'Tautan rich_document harus HTTPS.' }; } catch { return { ok: false, error: 'URL rich_document tidak valid.' }; } }
      if (kind === 'code' && String(block.code || block.text || '').length > 12000) return { ok: false, error: 'Blok kode maksimal 12000 karakter.' };
    }
  }
  if (type === 'ai_rich_response') {
    const items = Array.isArray(payload.items) ? payload.items : [];
    if (items.length < 1 || items.length > 30) return { ok: false, error: 'ai_rich_response membutuhkan 1–30 komponen.' };
    const allowed = new Set(['text','heading','code','table','list','map','source','image']);
    for (const item of items) {
      if (!allowed.has(String(item?.type || '').toLowerCase())) return { ok: false, error: 'Komponen ai_rich_response tidak didukung.' };
      const kind = String(item.type || '').toLowerCase();
      if (kind === 'text' || kind === 'heading' || kind === 'source') if (!String(item.text || item.title || item.url || '').trim()) return { ok: false, error: 'Komponen teks/sumber AI kosong.' };
      if (kind === 'code' && (typeof item.code !== 'string' || item.code.length > 12000)) return { ok: false, error: 'Kode AI maksimal 12000 karakter.' };
      if (kind === 'table' && (!Array.isArray(item.columns) || item.columns.length > 12 || !Array.isArray(item.rows) || item.rows.length > 30)) return { ok: false, error: 'Tabel AI maksimal 12 kolom dan 30 baris.' };
      if (kind === 'list' && (!Array.isArray(item.items) || item.items.length > 30 || item.items.some(x => typeof x !== 'string' || x.length > 500))) return { ok: false, error: 'Daftar AI maksimal 30 item.' };
      if (kind === 'map') { const lat=Number(item.latitude), lon=Number(item.longitude); if (!Number.isFinite(lat)||lat < -90||lat > 90||!Number.isFinite(lon)||lon < -180||lon > 180) return { ok: false, error: 'Koordinat peta AI tidak valid.' }; }
      if (kind === 'image') { try { const u = new URL(String(item.url || '')); if (u.protocol !== 'https:' || u.username || u.password) return { ok: false, error: 'Gambar AI harus URL HTTPS.' }; } catch { return { ok: false, error: 'URL gambar AI tidak valid.' }; } }
    }
  }
  if (type === 'template_response') {
    if (!String(payload.messageId || '').trim() || !String(payload.buttonId || payload.selectedId || '').trim() || !String(payload.label || payload.text || '').trim()) return { ok: false, error: 'template_response membutuhkan messageId, buttonId, dan label.' };
  }
  if (type === 'carousel_response') {
    if (!String(payload.messageId || '').trim() || !String(payload.cardId || '').trim() || !String(payload.actionId || payload.selectedId || '').trim()) return { ok: false, error: 'carousel_response membutuhkan messageId, cardId, dan actionId.' };
  }
  if (type === 'media_gallery') {
    const ids = payload.items.map(item => String(typeof item === 'string' ? item : (item?.mediaId || item?.media_id) || '').trim());
    if (ids.some(x => !x || x.length > 120) || new Set(ids).size !== ids.length) return { ok: false, error: 'Setiap item media_gallery membutuhkan media ID unik.' };
    for (const item of payload.items) if (item && typeof item === 'object') {
      const kind = String(item.type || 'image').toLowerCase();
      if (!['image','video','document','sticker'].includes(kind) || String(item.caption || '').length > 500) return { ok: false, error: 'Jenis/caption media_gallery tidak valid.' };
    }
  }

  if (type === 'audio_stream') {
    const codec = String(payload.codec || 'opus').toLowerCase();
    const bitrate = Number(payload.bitrate || 0), sampleRate = Number(payload.sampleRate || payload.sample_rate || 0);
    if (!['opus','aac','mp3','pcm'].includes(codec) || (bitrate && (!Number.isInteger(bitrate) || bitrate < 8000 || bitrate > 512000)) || (sampleRate && (!Number.isInteger(sampleRate) || sampleRate < 8000 || sampleRate > 192000))) return { ok: false, error: 'Metadata audio_stream tidak valid.' };
  }
  if (type === 'poll_creation') {
    // Alias schema name from the WhatsApp Proto family; voting still uses RKA poll state.
    if (payload.closesAt && !Number.isFinite(Date.parse(payload.closesAt))) return { ok: false, error: 'poll_creation.closesAt tidak valid.' };
  }
  if (type === 'product_collection' || type === 'shop_storefront') {
    if (!String(payload.title || payload.name || '').trim()) return { ok: false, error: `${type} membutuhkan title.` };
    if (type === 'shop_storefront' && !String(payload.storeId || payload.shopId || '').trim()) return { ok: false, error: 'shop_storefront membutuhkan storeId.' };
  }
  if (type === 'music_message') {
    if (!String(payload.title || '').trim() || String(payload.title).length > 160) return { ok: false, error: 'music_message membutuhkan judul maksimal 160 karakter.' };
    if (String(payload.artist || '').length > 120 || String(payload.album || '').length > 120) return { ok: false, error: 'Metadata artis/album terlalu panjang.' };
    if (!String(payload.audioMediaId || payload.songUri || '').trim()) return { ok: false, error: 'music_message membutuhkan audioMediaId atau songUri.' };
    for (const key of ['songUri','artworkUri']) if (payload[key]) {
      try { const url = new URL(String(payload[key])); if (url.protocol !== 'https:' || url.username || url.password) return { ok: false, error: `${key} harus HTTPS tanpa kredensial.` }; }
      catch { return { ok: false, error: `${key} tidak valid.` }; }
    }
    if (payload.durationSeconds !== undefined && (!Number.isFinite(Number(payload.durationSeconds)) || Number(payload.durationSeconds) < 0 || Number(payload.durationSeconds) > 3600)) return { ok: false, error: 'Durasi musik harus 0–3600 detik.' };
    if (payload.style !== undefined && !['vinyl','bubble','lyrics'].includes(String(payload.style).toLowerCase())) return { ok: false, error: 'style musik harus vinyl, bubble, atau lyrics.' };
    if (payload.lyrics !== undefined) {
      if (!Array.isArray(payload.lyrics) || payload.lyrics.length > 100) return { ok: false, error: 'Lirik maksimal 100 baris.' };
      for (const line of payload.lyrics) {
        const start = Number(line?.startMs ?? line?.startTimeInMs ?? 0), end = Number(line?.endMs ?? line?.endTimeInMs ?? 0);
        if (!String(line?.text || '').trim() || String(line.text).length > 500 || !Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end < start || end > 3600000) return { ok: false, error: 'Baris lirik atau timestamp tidak valid.' };
      }
    }
  }
  if (type === 'audio_sticker_message') {
    if (!String(input.media_id || input.mediaId || '').trim()) return { ok: false, error: 'audio_sticker_message membutuhkan media_id visual stiker.' };
    if (!String(payload.audioMediaId || '').trim()) return { ok: false, error: 'audio_sticker_message membutuhkan audioMediaId.' };
    const duration = Number(payload.durationSeconds ?? payload.duration ?? 0);
    if (!Number.isFinite(duration) || duration < 0 || duration > 30) return { ok: false, error: 'Audio stiker maksimal 30 detik.' };
    if (payload.waveform !== undefined && (!Array.isArray(payload.waveform) || payload.waveform.length > 64 || payload.waveform.some(x => !Number.isFinite(Number(x)) || Number(x) < 0 || Number(x) > 100))) return { ok: false, error: 'Waveform audio stiker maksimal 64 nilai 0–100.' };
  }
  if (type === 'conditional_reveal_message') {
    const reveal = String(payload.revealText || payload.content || '').trim();
    if (!reveal || reveal.length > 5000) return { ok: false, error: 'conditional_reveal_message membutuhkan revealText maksimal 5000 karakter.' };
    if (String(payload.title || '').length > 100 || String(payload.preview || '').length > 200 || String(payload.revealLabel || 'Buka pesan').length > 48) return { ok: false, error: 'Judul, preview, atau label buka terlalu panjang.' };
  }
  if (type === 'question_message') {
    const question = String(payload.question || payload.title || '').trim();
    const options = Array.isArray(payload.options) ? payload.options : [];
    if (!question || question.length > 500 || options.length < 2 || options.length > 8) return { ok: false, error: 'question_message membutuhkan pertanyaan dan 2–8 opsi.' };
    const ids = new Set();
    for (const option of options) {
      const id = String(option?.id || '').trim(), label = String(option?.label || option?.text || '').trim();
      if (!id || id.length > 64 || ids.has(id) || !label || label.length > 100 || String(option?.replyText || option?.value || label).length > 500) return { ok: false, error: 'Setiap opsi pertanyaan harus memiliki ID unik, label, dan balasan maksimal 500 karakter.' };
      ids.add(id);
    }
  }
  if (type === 'comment_message') {
    if (!String(payload.targetMessageId || '').trim() || String(payload.targetMessageId).length > 120) return { ok: false, error: 'comment_message membutuhkan targetMessageId.' };
    if (!String(payload.text || payload.comment || '').trim() || String(payload.text || payload.comment).length > 3000) return { ok: false, error: 'Komentar wajib berisi teks maksimal 3000 karakter.' };
  }
  if (type === 'status_prompt_message') {
    if (!String(payload.prompt || '').trim() || String(payload.prompt).length > 500) return { ok: false, error: 'status_prompt_message membutuhkan prompt maksimal 500 karakter.' };
    if (String(payload.title || '').length > 100) return { ok: false, error: 'Judul prompt maksimal 100 karakter.' };
    if (payload.hashtag && !/^#[\p{L}\p{N}_]{1,40}$/u.test(String(payload.hashtag))) return { ok: false, error: 'Hashtag harus satu tag tanpa spasi.' };
    if (payload.expiresAt && !Number.isFinite(Date.parse(payload.expiresAt))) return { ok: false, error: 'expiresAt prompt status tidak valid.' };
    if (payload.sampleMediaId && String(payload.sampleMediaId).length > 120) return { ok: false, error: 'sampleMediaId tidak valid.' };
  }
  if (type === 'motion_photo') {
    const still = String(payload.stillMediaId || '').trim(), motion = String(payload.motionMediaId || '').trim();
    if (!still || !motion || still === motion || still.length > 120 || motion.length > 120) return { ok: false, error: 'motion_photo membutuhkan stillMediaId dan motionMediaId yang berbeda.' };
    const duration = Number(payload.durationSeconds ?? 3);
    const offset = Number(payload.presentationOffsetMs ?? 0);
    if (!Number.isFinite(duration) || duration < 0.5 || duration > 10 || !Number.isFinite(offset) || offset < 0 || offset > 10000) return { ok: false, error: 'Durasi motion photo harus 0,5–10 detik dan offset 0–10000 ms.' };
    if (String(payload.caption || '').length > 1000 || String(payload.altText || '').length > 300) return { ok: false, error: 'Caption/alt text motion photo terlalu panjang.' };
  }
  if (type === 'sticker_annotation') {
    const target = String(payload.targetMediaId || '').trim(), annotations = Array.isArray(payload.annotations) ? payload.annotations : [];
    if (!target || target.length > 120 || annotations.length < 1 || annotations.length > 20) return { ok: false, error: 'sticker_annotation membutuhkan targetMediaId dan 1–20 anotasi.' };
    for (const item of annotations) {
      const kind = String(item?.kind || item?.type || '').toLowerCase();
      const x = Number(item?.x), y = Number(item?.y), width = Number(item?.width ?? 18), height = Number(item?.height ?? 18);
      if (!['text','emoji','sticker'].includes(kind) || !Number.isFinite(x) || x < 0 || x > 100 || !Number.isFinite(y) || y < 0 || y > 100 || !Number.isFinite(width) || width < 2 || width > 80 || !Number.isFinite(height) || height < 2 || height > 80) return { ok: false, error: 'Anotasi harus memiliki kind dan koordinat/ukuran persen yang valid.' };
      if (kind === 'sticker' && (!String(item.stickerMediaId || '').trim() || String(item.stickerMediaId).length > 120)) return { ok: false, error: 'Anotasi sticker membutuhkan stickerMediaId.' };
      if (kind === 'emoji' && (!String(item.emoji || '').trim() || String(item.emoji).length > 16)) return { ok: false, error: 'Anotasi emoji membutuhkan emoji maksimal 16 karakter.' };
      if (kind === 'text' && (!String(item.text || '').trim() || String(item.text).length > 120)) return { ok: false, error: 'Anotasi teks membutuhkan text maksimal 120 karakter.' };
    }
  }
  if (type === 'question_response_message') {
    if (!String(payload.questionMessageId || '').trim() || String(payload.questionMessageId).length > 120 || !String(payload.text || payload.responseText || '').trim() || String(payload.text || payload.responseText).length > 1200) return { ok: false, error: 'question_response_message membutuhkan questionMessageId dan jawaban maksimal 1200 karakter.' };
    if (payload.optionId && String(payload.optionId).length > 64) return { ok: false, error: 'optionId jawaban terlalu panjang.' };
  }
  if (type === 'status_question_answer_message') {
    if (!String(payload.statusMessageId || '').trim() || String(payload.statusMessageId).length > 120 || !String(payload.text || '').trim() || String(payload.text).length > 1200) return { ok: false, error: 'status_question_answer_message membutuhkan statusMessageId dan text maksimal 1200 karakter.' };
    if (payload.statusOwnerId && String(payload.statusOwnerId).length > 100) return { ok: false, error: 'statusOwnerId tidak valid.' };
  }
  if (type === 'status_quoted_message') {
    if (!String(payload.originalStatusId || '').trim() || String(payload.originalStatusId).length > 120 || !String(payload.text || '').trim() || String(payload.text).length > 2000) return { ok: false, error: 'status_quoted_message membutuhkan originalStatusId dan text maksimal 2000 karakter.' };
    if (payload.kind && !['question_answer','reshare','quote'].includes(String(payload.kind))) return { ok: false, error: 'Jenis kutipan status tidak valid.' };
    if (payload.thumbnailMediaId && String(payload.thumbnailMediaId).length > 120) return { ok: false, error: 'thumbnailMediaId tidak valid.' };
  }
  if (type === 'poll_add_option_message') {
    if (!String(payload.pollMessageId || '').trim() || String(payload.pollMessageId).length > 120 || !String(payload.optionText || '').trim() || String(payload.optionText).length > 120) return { ok: false, error: 'poll_add_option_message membutuhkan pollMessageId dan optionText maksimal 120 karakter.' };
    if (payload.note && String(payload.note).length > 300) return { ok: false, error: 'Catatan usulan opsi maksimal 300 karakter.' };
  }
  if (type === 'ai_prompt_suggestions') {
    const rows = Array.isArray(payload.suggestions) ? payload.suggestions : [];
    if (rows.length < 1 || rows.length > 8) return { ok: false, error: 'ai_prompt_suggestions membutuhkan 1–8 saran.' };
    const ids = new Set();
    for (const row of rows) {
      const id = String(row?.promptId || row?.id || '').trim();
      const prompt = String(row?.prompt || row?.text || '').trim();
      if (!id || id.length > 80 || ids.has(id) || !prompt || prompt.length > 500) return { ok: false, error: 'Setiap saran harus memiliki promptId unik dan prompt maksimal 500 karakter.' };
      ids.add(id);
    }
    if (String(payload.title || '').length > 120) return { ok: false, error: 'Judul saran AI maksimal 120 karakter.' };
  }
  if (type === 'ai_sources_card') {
    const rows = Array.isArray(payload.sources) ? payload.sources : [];
    if (rows.length < 1 || rows.length > 12) return { ok: false, error: 'ai_sources_card membutuhkan 1–12 sumber.' };
    for (const row of rows) {
      const title = String(row?.title || row?.sourceTitle || '').trim();
      const rawUrl = String(row?.url || row?.sourceUrl || '').trim();
      let url;
      try { url = new URL(rawUrl); } catch { return { ok: false, error: 'URL sumber tidak valid.' }; }
      if (!title || title.length > 200 || url.protocol !== 'https:' || url.username || url.password || !url.hostname) return { ok: false, error: 'Sumber membutuhkan judul dan URL HTTPS yang valid.' };
      if (row?.provider && String(row.provider).length > 32) return { ok: false, error: 'Label provider sumber terlalu panjang.' };
    }
    if (String(payload.summary || '').length > 1000) return { ok: false, error: 'Ringkasan sumber maksimal 1000 karakter.' };
  }
  if (type === 'ai_media_collection') {
    const rows = Array.isArray(payload.items) ? payload.items : [];
    if (rows.length < 1 || rows.length > 12) return { ok: false, error: 'ai_media_collection membutuhkan 1–12 item media.' };
    for (const row of rows) {
      const mediaId = String(row?.mediaId || row?.media_id || '').trim();
      const kind = String(row?.type || row?.kind || 'image').toLowerCase();
      if (!mediaId || mediaId.length > 120 || !['image','video'].includes(kind)) return { ok: false, error: 'Setiap item koleksi AI membutuhkan mediaId dan tipe image/video.' };
      if (String(row?.caption || '').length > 500) return { ok: false, error: 'Caption item koleksi maksimal 500 karakter.' };
    }
    if (String(payload.title || '').length > 120 || String(payload.globalCaption || '').length > 1000) return { ok: false, error: 'Judul atau caption global koleksi terlalu panjang.' };
  }
  if (type === 'ai_reel_collection') {
    const rows = Array.isArray(payload.reels) ? payload.reels : [];
    if (rows.length < 1 || rows.length > 10) return { ok: false, error: 'ai_reel_collection membutuhkan 1–10 reel.' };
    for (const row of rows) {
      const title = String(row?.title || '').trim();
      const mediaId = String(row?.mediaId || row?.videoMediaId || '').trim();
      if (!title || title.length > 160 || !mediaId || mediaId.length > 120) return { ok: false, error: 'Setiap reel membutuhkan title dan video mediaId.' };
      if (row?.creator && String(row.creator).length > 80) return { ok: false, error: 'Nama kreator reel maksimal 80 karakter.' };
    }
    if (String(payload.title || '').length > 120) return { ok: false, error: 'Judul koleksi reel maksimal 120 karakter.' };
  }
  if (type === 'ai_artifact_card') {
    const title = String(payload.title || '').trim();
    const kind = String(payload.artifactType || payload.kind || '').toLowerCase();
    const allowed = ['code','document','table','chart','diagram','image','html'];
    const mediaId = String(payload.mediaId || payload.media_id || '').trim();
    const content = typeof payload.content === 'string' ? payload.content : '';
    if (!title || title.length > 160 || !allowed.includes(kind)) return { ok: false, error: 'ai_artifact_card membutuhkan title dan artifactType yang didukung.' };
    if (!mediaId && !content.trim()) return { ok: false, error: 'Artefak membutuhkan mediaId terdaftar atau content.' };
    if (mediaId.length > 120 || content.length > 20000) return { ok: false, error: 'Referensi media atau konten artefak terlalu panjang.' };
    if (kind === 'html' && /<\s*(?:iframe|object|embed|form|script\b[^>]*src)\b/i.test(content)) return { ok: false, error: 'HTML artefak tidak boleh memuat frame, form, object, embed, atau script eksternal.' };
    if (String(payload.description || '').length > 1000) return { ok: false, error: 'Deskripsi artefak maksimal 1000 karakter.' };
  }
  if (type === 'ai_progress_plan') {
    const steps = Array.isArray(payload.steps) ? payload.steps : [];
    if (!String(payload.description || payload.title || '').trim() || steps.length < 1 || steps.length > 12) return { ok: false, error: 'ai_progress_plan membutuhkan deskripsi dan 1–12 langkah.' };
    const statuses = new Set(['planned','executing','finished','failed']);
    for (const step of steps) if (!String(step?.title || step?.label || '').trim() || String(step.title || step.label).length > 120 || !statuses.has(String(step?.status || 'planned').toLowerCase())) return { ok: false, error: 'Setiap langkah membutuhkan judul dan status planned/executing/finished/failed.' };
    if (payload.estimatedCompletionAt && !Number.isFinite(Date.parse(payload.estimatedCompletionAt))) return { ok: false, error: 'estimatedCompletionAt tidak valid.' };
    if (payload.sources !== undefined && (!Array.isArray(payload.sources) || payload.sources.length > 6)) return { ok: false, error: 'Maksimal 6 sumber pada progress plan.' };
  }
  if (type === 'ai_feedback_message') {
    const target = String(payload.targetMessageId || '').trim();
    const rating = String(payload.rating || '').toLowerCase();
    const reasons = Array.isArray(payload.reasons) ? payload.reasons : [];
    const allowed = new Set(['helpful','accurate','clear','relevant','safe','other']);
    if (!target || target.length > 120 || !['positive','negative'].includes(rating)) return { ok: false, error: 'ai_feedback_message membutuhkan targetMessageId dan rating positive/negative.' };
    if (reasons.length > 6 || reasons.some(reason => !allowed.has(String(reason).toLowerCase()))) return { ok: false, error: 'Alasan feedback tidak valid.' };
    if (String(payload.text || '').length > 800) return { ok: false, error: 'Catatan feedback maksimal 800 karakter.' };
  }
  if (type === 'event_response') {
    const eventId = String(payload.eventMessageId || '').trim();
    const response = String(payload.response || '').toLowerCase();
    const guests = Number(payload.extraGuestCount || 0);
    if (!eventId || eventId.length > 120 || !['going','not_going','maybe'].includes(response) || !Number.isInteger(guests) || guests < 0 || guests > 5) return { ok: false, error: 'event_response membutuhkan eventMessageId, response going/not_going/maybe, dan 0–5 tamu tambahan.' };
    if (String(payload.note || '').length > 300) return { ok: false, error: 'Catatan RSVP maksimal 300 karakter.' };
  }

  if (type === 'ai_rich_map') {
    const lat = Number(payload.centerLatitude), lon = Number(payload.centerLongitude);
    const rows = Array.isArray(payload.annotations) ? payload.annotations : [];
    if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lon) || lon < -180 || lon > 180 || rows.length > 20) return { ok: false, error: 'ai_rich_map membutuhkan pusat koordinat yang valid dan maksimal 20 anotasi.' };
    for (const row of rows) if (!Number.isFinite(Number(row?.latitude)) || Number(row.latitude) < -90 || Number(row.latitude) > 90 || !Number.isFinite(Number(row?.longitude)) || Number(row.longitude) < -180 || Number(row.longitude) > 180 || String(row?.title || '').length > 120 || String(row?.body || '').length > 400) return { ok: false, error: 'Anotasi peta memiliki koordinat atau teks yang tidak valid.' };
    for (const key of ['latitudeDelta','longitudeDelta']) if (payload[key] !== undefined && (!Number.isFinite(Number(payload[key])) || Number(payload[key]) < 0 || Number(payload[key]) > 180)) return { ok: false, error: 'Rentang viewport peta harus 0–180 derajat.' };
    if (String(payload.title || '').length > 140) return { ok: false, error: 'Judul peta maksimal 140 karakter.' };
  }
  if (type === 'ai_rich_table') {
    const rows = Array.isArray(payload.rows) ? payload.rows : [];
    if (rows.length < 1 || rows.length > 31) return { ok: false, error: 'ai_rich_table membutuhkan 1–31 baris.' };
    const widths = rows.map(row => Array.isArray(row?.items) ? row.items.length : 0);
    if (widths.some(width => width < 1 || width > 12) || Math.max(...widths) > 12) return { ok: false, error: 'Setiap baris tabel membutuhkan 1–12 sel.' };
    if (rows.some(row => row.items.some(cell => typeof cell !== 'string' || cell.length > 300))) return { ok: false, error: 'Setiap sel tabel wajib berupa teks maksimal 300 karakter.' };
    if (String(payload.title || '').length > 140) return { ok: false, error: 'Judul tabel maksimal 140 karakter.' };
  }
  if (type === 'ai_rich_code') {
    const blocks = Array.isArray(payload.codeBlocks) ? payload.codeBlocks : [];
    const language = String(payload.codeLanguage || payload.language || 'text');
    if (language.length > 32 || !/^[a-z0-9_+#.-]+$/i.test(language) || blocks.length < 1 || blocks.length > 20) return { ok: false, error: 'ai_rich_code membutuhkan bahasa dan 1–20 blok kode.' };
    const highlight = new Set(['default','keyword','method','string','number','comment']);
    let total = 0;
    for (const block of blocks) {
      const code = String(block?.codeContent || block?.code || ''); total += code.length;
      if (!code.trim() || code.length > 8000 || !highlight.has(String(block?.highlightType || 'default').toLowerCase())) return { ok: false, error: 'Blok kode atau highlightType tidak valid.' };
    }
    if (total > 20000) return { ok: false, error: 'Total kode AI maksimal 20000 karakter.' };
  }
  if (type === 'ai_rich_latex') {
    const expressions = Array.isArray(payload.expressions) ? payload.expressions : [];
    if (expressions.length < 1 || expressions.length > 20 || String(payload.text || '').length > 1000) return { ok: false, error: 'ai_rich_latex membutuhkan 1–20 ekspresi dan teks maksimal 1000 karakter.' };
    const unsafe = /\\(?:href|url|includegraphics|write|input|require|htmlData|class|style|def|newcommand)\b/i;
    for (const item of expressions) if (!String(item?.latexExpression || item?.expression || '').trim() || String(item.latexExpression || item.expression).length > 1200 || unsafe.test(String(item.latexExpression || item.expression))) return { ok: false, error: 'Ekspresi LaTeX kosong, terlalu panjang, atau memuat perintah yang tidak diizinkan.' };
  }
  if (type === 'ai_image_grid') {
    const items = Array.isArray(payload.items) ? payload.items : [];
    if (items.length < 1 || items.length > 16) return { ok: false, error: 'ai_image_grid membutuhkan 1–16 gambar.' };
    const ids = new Set();
    for (const item of items) {
      const mediaId = String(item?.mediaId || item?.media_id || '').trim();
      if (!mediaId || mediaId.length > 120 || ids.has(mediaId) || String(item?.alt || item?.caption || '').length > 500) return { ok: false, error: 'Setiap gambar grid membutuhkan mediaId unik dan alt/caption maksimal 500 karakter.' };
      ids.add(mediaId);
    }
    if (String(payload.title || '').length > 140) return { ok: false, error: 'Judul image grid maksimal 140 karakter.' };
  }
  if (type === 'ai_inline_image') {
    const mediaId = String(payload.mediaId || payload.media_id || '').trim();
    const alignment = String(payload.alignment || 'center').toLowerCase();
    if (!mediaId || mediaId.length > 120 || !['leading','trailing','center'].includes(alignment)) return { ok: false, error: 'ai_inline_image membutuhkan mediaId dan alignment leading/trailing/center.' };
    if (String(payload.alt || '').length > 300 || String(payload.caption || '').length > 500) return { ok: false, error: 'Alt maksimal 300 dan caption maksimal 500 karakter.' };
    if (payload.tapLinkUrl) { let u; try { u = new URL(String(payload.tapLinkUrl)); } catch {} if (!u || u.protocol !== 'https:' || u.username || u.password) return { ok: false, error: 'tapLinkUrl harus URL HTTPS.' }; }
  }
  if (type === 'ai_dynamic_chart') {
    const chartType = String(payload.chartType || payload.type || '').toLowerCase();
    const labels = Array.isArray(payload.labels) ? payload.labels : [];
    const series = Array.isArray(payload.series) ? payload.series : [];
    if (!['bar','line','pie'].includes(chartType) || labels.length < 1 || labels.length > 60 || series.length < 1 || series.length > 6) return { ok: false, error: 'ai_dynamic_chart membutuhkan jenis bar/line/pie, 1–60 label, dan 1–6 series.' };
    for (const item of series) {
      const values = Array.isArray(item?.values) ? item.values : [];
      if (!String(item?.name || item?.label || '').trim() || String(item.name || item.label).length > 80 || values.length !== labels.length || values.some(value => !Number.isFinite(Number(value)) || Math.abs(Number(value)) > 1e12)) return { ok: false, error: 'Series chart harus memiliki nama dan angka yang sesuai jumlah label.' };
    }
    if (labels.some(label => typeof label !== 'string' || label.length > 80) || String(payload.title || '').length > 140) return { ok: false, error: 'Label atau judul chart terlalu panjang.' };
  }
  if (type === 'study_quiz') {
    const options = Array.isArray(payload.options) ? payload.options : [];
    const ids = new Set();
    if (!String(payload.question || '').trim() || String(payload.question).length > 1200 || options.length < 2 || options.length > 8) return { ok: false, error: 'study_quiz membutuhkan pertanyaan dan 2–8 opsi.' };
    for (const option of options) {
      const id = String(option?.id || '').trim(), label = String(option?.label || option?.text || '').trim();
      if (!id || id.length > 64 || ids.has(id) || !label || label.length > 240) return { ok: false, error: 'Setiap opsi kuis membutuhkan ID unik dan label maksimal 240 karakter.' };
      ids.add(id);
    }
    if (!['single','multiple'].includes(String(payload.answerMode || 'single'))) return { ok: false, error: 'answerMode harus single atau multiple.' };
    if (String(payload.explanation || '').length > 1200) return { ok: false, error: 'Penjelasan kuis maksimal 1200 karakter.' };
  }

  if (type === 'code_block' || type === 'code_block_v2') {
    if (typeof payload.code !== 'string' || payload.code.length > 24000) return { ok: false, error: 'payload.code wajib berupa string maksimal 24000 karakter.' };
  }
  if (type === 'bot_workflow_card') {
    const steps = Array.isArray(payload.steps) ? payload.steps : [];
    if (!String(payload.title || '').trim() || payload.title.length > 140 || steps.length < 1 || steps.length > 12) return { ok: false, error: 'bot_workflow_card membutuhkan judul dan 1–12 langkah.' };
    if (steps.some(s => !String(s?.label || '').trim() || String(s.label).length > 180 || !['queued','running','done','failed','skipped'].includes(String(s.status || 'queued'))) ) return { ok: false, error: 'Label/status langkah workflow tidak valid.' };
  }
  if (type === 'approval_request') {
    const choices = Array.isArray(payload.choices) ? payload.choices : [];
    if (!String(payload.title || '').trim() || payload.title.length > 140 || choices.length < 2 || choices.length > 4) return { ok: false, error: 'approval_request membutuhkan judul dan 2–4 pilihan.' };
    if (choices.some(c => !String(c?.id || '').trim() || String(c.id).length > 48 || !String(c?.label || '').trim() || String(c.label).length > 100)) return { ok: false, error: 'Pilihan approval membutuhkan ID dan label valid.' };
    if (String(payload.details || '').length > 4000) return { ok: false, error: 'Detail approval maksimal 4000 karakter.' };
  }
  if (type === 'approval_response') {
    if (!String(payload.requestMessageId || '').trim() || !String(payload.choiceId || '').trim() || String(payload.note || '').length > 1000) return { ok: false, error: 'approval_response harus tertaut ke request dan pilihan.' };
  }
  if (type === 'workflow_step_update') {
    if (!String(payload.workflowId || '').trim() || !String(payload.stepId || '').trim() || !['queued','running','done','failed','skipped'].includes(String(payload.status || '')) || String(payload.summary || '').length > 1000) return { ok: false, error: 'workflow_step_update membutuhkan ID dan status valid.' };
  }
  if (type === 'code_diff_card') {
    const diff = String(payload.diff || '');
    if (!diff.trim() || diff.length > 12000 || String(payload.language || 'text').length > 32 || String(payload.title || '').length > 140) return { ok: false, error: 'code_diff_card membutuhkan diff maksimal 12000 karakter.' };
  }
  if (type === 'voice_transcription_card') {
    const transcript = String(payload.transcript || ''); const segments = Array.isArray(payload.segments) ? payload.segments : [];
    if (!transcript.trim() || transcript.length > 8000 || segments.length > 120) return { ok: false, error: 'Transkripsi wajib diisi dan maksimal 120 segmen.' };
    if (segments.some(s => !String(s?.text || '').trim() || String(s.text).length > 800 || !Number.isFinite(Number(s.startMs)) || Number(s.startMs) < 0)) return { ok: false, error: 'Segmen transkripsi tidak valid.' };
  }
  if (type === 'collaborative_canvas_snapshot') {
    const elements = Array.isArray(payload.elements) ? payload.elements : []; const allowed = new Set(['text','shape','stroke','image_ref']);
    if (elements.length > 100 || elements.some(e => !allowed.has(String(e?.kind || '')) || String(e?.content || '').length > 1000)) return { ok: false, error: 'Canvas maksimal 100 elemen dengan jenis yang diizinkan.' };
  }
  if (type === 'automation_recipe_card') {
    const steps = Array.isArray(payload.steps) ? payload.steps : [];
    if (!String(payload.title || '').trim() || payload.title.length > 140 || steps.length < 1 || steps.length > 10 || String(payload.trigger || '').length > 500) return { ok: false, error: 'automation_recipe_card membutuhkan judul, trigger, dan 1–10 langkah.' };
    if (steps.some(s => !String(s?.description || '').trim() || String(s.description).length > 500)) return { ok: false, error: 'Deskripsi langkah otomatisasi tidak valid.' };
  }
  if (type === 'spoiler_message') {
    const content = String(payload.content || payload.text || '');
    if (!content.trim() || content.length > 4000 || String(payload.revealLabel || '').length > 60 || String(payload.preview || '').length > 180) return { ok: false, error: 'spoiler_message membutuhkan isi maksimal 4000 karakter dan label/preview terbatas.' };
  }
  if (type === 'request_phone_number_message') {
    if (String(payload.title || 'Bagikan nomor telepon').length > 100 || String(payload.purpose || '').length > 240 || String(payload.message || '').length > 500) return { ok: false, error: 'Permintaan nomor telepon terlalu panjang.' };
    if (payload.optional !== undefined && typeof payload.optional !== 'boolean') return { ok: false, error: 'optional harus boolean.' };
  }
  if (type === 'request_location_message') {
    const ttl = Number(payload.expiresInSeconds ?? 300);
    if (String(payload.title || 'Bagikan lokasi').length > 100 || String(payload.purpose || '').length > 240 || !Number.isInteger(ttl) || ttl < 30 || ttl > 3600) return { ok: false, error: 'Permintaan lokasi membutuhkan masa berlaku 30–3600 detik.' };
  }
  if (type === 'newsletter_follower_invite_message') {
    if ((!String(payload.channelId || '').trim() && !String(payload.channelName || '').trim()) || String(payload.channelName || '').length > 100 || String(payload.description || '').length > 500) return { ok: false, error: 'Undangan channel membutuhkan channelId atau channelName.' };
    if (payload.joinUrl) { let u; try { u = new URL(String(payload.joinUrl)); } catch {} if (!u || u.protocol !== 'https:' || u.username || u.password) return { ok: false, error: 'joinUrl harus HTTPS yang valid.' }; }
  }
  if (type === 'payment_request') {
    const provider = String(payload.provider || '').trim();
    const reference = String(payload.reference || '').trim();
    const amountMinor = String(payload.amount_minor ?? payload.amountMinor ?? '');
    const currency = String(payload.currency || '').trim().toUpperCase();
    const description = String(payload.description || '').trim();
    if (!/^[a-z0-9][a-z0-9._-]{1,63}$/i.test(provider) || reference.length > 120 || !/^[0-9]{1,15}$/.test(amountMinor) || !/^[A-Z]{3}$/.test(currency) || !description || description.length > 500) {
      return { ok: false, error: 'payment_request membutuhkan provider, nominal minor-unit, mata uang ISO tiga huruf, dan deskripsi maksimal 500 karakter.' };
    }
    if (payload.expiresAt && !Number.isFinite(Date.parse(String(payload.expiresAt)))) return { ok: false, error: 'expiresAt permintaan pembayaran tidak valid.' };
    if (payload.paymentUrl || payload.allowedHosts) return { ok: false, error: 'Kartu pembayaran 3.9.5 bersifat informasional; tautan pembayaran eksternal tidak diterima.' };
    if (payload.status !== undefined) return { ok: false, error: 'Status pembayaran hanya boleh berasal dari integrasi server/provider.' };
  }
  if (type === 'payment_reminder_message') {
    const amount = Number(payload.amount);
    if (!String(payload.title || 'Pengingat tagihan').trim() || String(payload.title || '').length > 140 || !String(payload.description || '').trim() || String(payload.description).length > 500 || !Number.isFinite(amount) || amount < 0 || amount > 1e12 || !/^[A-Z]{3}$/.test(String(payload.currency || 'IDR'))) return { ok: false, error: 'payment_reminder_message membutuhkan deskripsi, nominal, dan kode mata uang tiga huruf.' };
    if (payload.dueAt && !Number.isFinite(Date.parse(String(payload.dueAt)))) return { ok: false, error: 'dueAt harus berupa tanggal yang valid.' };
  }
  if (type === 'split_payment_summary_message') {
    const participants = Array.isArray(payload.participants) ? payload.participants : [];
    const total = Number(payload.totalAmount);
    if (!String(payload.title || '').trim() || String(payload.title).length > 140 || !Number.isFinite(total) || total < 0 || total > 1e12 || !/^[A-Z]{3}$/.test(String(payload.currency || 'IDR')) || participants.length < 1 || participants.length > 20) return { ok: false, error: 'split_payment_summary_message membutuhkan judul, nominal, mata uang, dan 1–20 peserta.' };
    if (participants.some(x => !String(x?.name || '').trim() || String(x.name).length > 100 || !Number.isFinite(Number(x.amount)) || Number(x.amount) < 0 || Number(x.amount) > 1e12 || String(x.status || '').length > 40)) return { ok: false, error: 'Peserta pembagian biaya tidak valid.' };
  }

  if (type === 'generic_extension') {
    const namespace = String(payload.namespace || '').trim();
    const components = Array.isArray(payload.components) ? payload.components : [];
    if (!/^[a-z0-9]+(?:[.-][a-z0-9]+){1,5}$/i.test(namespace) || namespace.length > 120) return { ok: false, error: 'generic_extension membutuhkan namespace reverse-DNS yang valid.' };
    if (!String(payload.title || '').trim() || String(payload.title).length > 120 || String(payload.schemaVersion || '1.0.0').length > 24 || components.length < 1 || components.length > 24) return { ok: false, error: 'generic_extension membutuhkan judul, schemaVersion, dan 1–24 komponen.' };
    const allowed = new Set(['heading','text','badge','key_value','list','code','quote','divider']);
    let total = 0;
    for (const component of components) {
      const kind = String(component?.kind || component?.type || '').toLowerCase();
      const textValue = String(component?.text || component?.value || component?.label || '');
      total += textValue.length + String(component?.code || '').length;
      if (!allowed.has(kind) || textValue.length > 2000 || String(component?.label || '').length > 120) return { ok: false, error: 'Komponen generic_extension tidak dikenal atau melebihi batas teks.' };
      if (kind === 'list' && (!Array.isArray(component.items) || component.items.length < 1 || component.items.length > 12 || component.items.some(x => String(x).length > 300))) return { ok: false, error: 'Komponen list membutuhkan 1–12 item maksimal 300 karakter.' };
      if (kind === 'code' && (String(component.code || '').length > 6000 || !/^[a-z0-9_+#.-]{1,32}$/i.test(String(component.language || 'text')))) return { ok: false, error: 'Komponen code memiliki bahasa atau ukuran yang tidak valid.' };
    }
    if (total > 20000) return { ok: false, error: 'Total konten generic_extension maksimal 20000 karakter.' };
    if (String(payload.fallbackText || '').length > 500) return { ok: false, error: 'fallbackText maksimal 500 karakter.' };
  }
  if (type === 'call_log_message') {
    const outcome = String(payload.outcome || '').toLowerCase();
    const callType = String(payload.callType || 'regular').toLowerCase();
    const duration = Number(payload.durationSeconds || 0);
    const participants = Array.isArray(payload.participants) ? payload.participants : [];
    if (!['connected','missed','failed','rejected','accepted_elsewhere','ongoing','silenced_by_dnd','silenced_unknown_caller'].includes(outcome) || !['regular','scheduled_call','voice_chat'].includes(callType) || !Number.isFinite(duration) || duration < 0 || duration > 86400 || participants.length > 20) return { ok: false, error: 'call_log_message memiliki outcome, callType, durasi, atau peserta yang tidak valid.' };
    if (participants.some(x => !String(x?.name || '').trim() || String(x.name).length > 80 || (x.outcome && !['connected','missed','failed','rejected','accepted_elsewhere','ongoing'].includes(String(x.outcome))))) return { ok: false, error: 'Nama atau hasil panggilan peserta tidak valid.' };
    if (payload.isVideo !== undefined && typeof payload.isVideo !== 'boolean') return { ok: false, error: 'isVideo harus boolean.' };
  }
  if (type === 'status_add_yours_message') {
    const prompt = String(payload.prompt || '').trim();
    if (!prompt || prompt.length > 500 || String(payload.title || '').length > 120 || String(payload.replyLabel || 'Tambahkan milikmu').length > 48) return { ok: false, error: 'status_add_yours_message membutuhkan prompt maksimal 500 karakter.' };
    if (payload.hashtag && !/^#[\p{L}\p{N}_]{1,40}$/u.test(String(payload.hashtag))) return { ok: false, error: 'Hashtag status harus satu tag tanpa spasi.' };
    if (payload.expiresAt && !Number.isFinite(Date.parse(String(payload.expiresAt)))) return { ok: false, error: 'expiresAt status tidak valid.' };
    if (payload.sourceStatusId && String(payload.sourceStatusId).length > 120) return { ok: false, error: 'sourceStatusId tidak valid.' };
  }
  if (type === 'status_notification_message') {
    const kinds = new Set(['status_add_yours','status_reshare','status_question_answer_reshare','status_group_status_reply']);
    if (!kinds.has(String(payload.notificationType || '').toLowerCase()) || !String(payload.originalStatusId || '').trim() || String(payload.originalStatusId).length > 120) return { ok: false, error: 'status_notification_message membutuhkan notificationType dan originalStatusId.' };
    if (String(payload.responseMessageId || '').length > 120 || String(payload.actorName || '').length > 80 || String(payload.text || '').length > 500) return { ok: false, error: 'Metadata notifikasi status terlalu panjang.' };
  }
  if (type === 'status_sticker_interaction_message') {
    if (!String(payload.statusMessageId || '').trim() || String(payload.statusMessageId).length > 120 || !String(payload.stickerKey || '').trim() || String(payload.stickerKey).length > 120 || String(payload.interactionType || 'reaction') !== 'reaction') return { ok: false, error: 'status_sticker_interaction_message membutuhkan statusMessageId, stickerKey, dan interactionType reaction.' };
    if (payload.stickerMediaId && String(payload.stickerMediaId).length > 120 || String(payload.actorName || '').length > 80) return { ok: false, error: 'Metadata interaksi stiker tidak valid.' };
  }
  if (type === 'request_location_update_message') {
    if (String(payload.updateType || '').toLowerCase() !== 'cancel' || !String(payload.requestMessageId || '').trim() || String(payload.requestMessageId).length > 120) return { ok: false, error: 'request_location_update_message hanya mendukung cancel dan requestMessageId.' };
    if (payload.updatedAt && !Number.isFinite(Date.parse(String(payload.updatedAt)))) return { ok: false, error: 'updatedAt pembatalan tidak valid.' };
    if (String(payload.reason || '').length > 240) return { ok: false, error: 'Alasan pembatalan maksimal 240 karakter.' };
  }
  if (type === 'media_annotation_card') {
    const target = String(payload.targetMediaId || '').trim(), annotations = Array.isArray(payload.annotations) ? payload.annotations : [];
    if (!target || target.length > 120 || annotations.length < 1 || annotations.length > 20) return { ok: false, error: 'media_annotation_card membutuhkan targetMediaId dan 1–20 anotasi.' };
    for (const item of annotations) {
      const kind = String(item?.kind || '').toLowerCase(), x = Number(item?.x), y = Number(item?.y);
      if (!['text','emoji','sticker'].includes(kind) || !Number.isFinite(x) || x < 0 || x > 100 || !Number.isFinite(y) || y < 0 || y > 100) return { ok: false, error: 'Jenis atau posisi anotasi media tidak valid.' };
      if (kind === 'text' && (!String(item.text || '').trim() || String(item.text).length > 120)) return { ok: false, error: 'Anotasi teks maksimal 120 karakter.' };
      if (kind === 'emoji' && (!String(item.emoji || '').trim() || String(item.emoji).length > 16)) return { ok: false, error: 'Anotasi emoji maksimal 16 karakter.' };
      if (kind === 'sticker' && (!String(item.stickerMediaId || '').trim() || String(item.stickerMediaId).length > 120)) return { ok: false, error: 'Anotasi stiker membutuhkan stickerMediaId.' };
    }
    if (String(payload.caption || '').length > 1000) return { ok: false, error: 'Caption anotasi media maksimal 1000 karakter.' };
  }
  if (type === 'video_end_card') {
    if (!String(payload.username || '').trim() || String(payload.username).length > 80 || String(payload.caption || '').length > 500) return { ok: false, error: 'video_end_card membutuhkan username dan caption maksimal 500 karakter.' };
    for (const key of ['thumbnailMediaId','profilePictureMediaId']) if (payload[key] && String(payload[key]).length > 120) return { ok: false, error: `${key} tidak valid.` };
    if (payload.profileUrl) { let u; try { u = new URL(String(payload.profileUrl)); } catch {} if (!u || u.protocol !== 'https:' || u.username || u.password) return { ok: false, error: 'profileUrl harus HTTPS yang valid.' }; }
  }
  if (type === 'group_mention_card') {
    const mentions = Array.isArray(payload.mentions) ? payload.mentions : [];
    if (!String(payload.groupName || payload.title || '').trim() || mentions.length < 1 || mentions.length > 30) return { ok: false, error: 'group_mention_card membutuhkan groupName dan 1–30 mentions.' };
    if (mentions.some(x => !x || typeof x !== 'object' || !String(x.userId || '').trim() || String(x.userId).length > 80 || !String(x.displayName || '').trim() || String(x.displayName).length > 80)) return { ok: false, error: 'Setiap mention membutuhkan userId dan displayName maksimal 80 karakter.' };
  }
  if (type === 'bot_forwarded_card') {
    if (!String(payload.botName || '').trim() || String(payload.botName).length > 80 || !String(payload.summary || '').trim() || String(payload.summary).length > 1000) return { ok: false, error: 'bot_forwarded_card membutuhkan botName dan summary maksimal 1000 karakter.' };
    if (payload.sourceUrl) { let u; try { u = new URL(String(payload.sourceUrl)); } catch {} if (!u || u.protocol !== 'https:' || u.username || u.password) return { ok: false, error: 'sourceUrl harus HTTPS tanpa kredensial.' }; }
  }
  if (type === 'newsletter_admin_profile_card') {
    if (!String(payload.channelId || '').trim() || String(payload.channelId).length > 120 || !String(payload.channelName || '').trim() || String(payload.channelName).length > 100 || !String(payload.adminDisplayName || '').trim() || String(payload.adminDisplayName).length > 80) return { ok: false, error: 'newsletter_admin_profile_card membutuhkan channelId, channelName, dan adminDisplayName.' };
    if (payload.avatarMediaId && String(payload.avatarMediaId).length > 120) return { ok: false, error: 'avatarMediaId tidak valid.' };
    if (payload.channelUrl) { let u; try { u = new URL(String(payload.channelUrl)); } catch {} if (!u || u.protocol !== 'https:' || u.username || u.password) return { ok: false, error: 'channelUrl harus HTTPS tanpa kredensial.' }; }
  }
  if (type === 'newsletter_admin_invite_card' || type === 'newsletter_admin_invite') {
    if (!String(payload.channelId || '').trim() || String(payload.channelId).length > 120 || !String(payload.channelName || '').trim() || String(payload.channelName).length > 100 || !String(payload.inviterName || '').trim() || String(payload.inviterName).length > 80 || !payload.expiresAt || !Number.isFinite(Date.parse(payload.expiresAt))) return { ok: false, error: 'newsletter_admin_invite_card membutuhkan channel, inviter, dan expiresAt valid.' };
    if (String(payload.message || '').length > 500) return { ok: false, error: 'Pesan undangan maksimal 500 karakter.' };
  }
  if (type === 'scheduled_call_update_card') {
    if (!String(payload.scheduledCallMessageId || '').trim() || String(payload.scheduledCallMessageId).length > 120 || !['cancel','reschedule'].includes(String(payload.updateType || '').toLowerCase())) return { ok: false, error: 'scheduled_call_update_card membutuhkan scheduledCallMessageId dan updateType cancel/reschedule.' };
    if (String(payload.updateType).toLowerCase() === 'reschedule' && (!payload.scheduledAt || !Number.isFinite(Date.parse(payload.scheduledAt)))) return { ok: false, error: 'scheduledAt wajib valid untuk reschedule.' };
    if (String(payload.note || '').length > 500) return { ok: false, error: 'Catatan perubahan jadwal maksimal 500 karakter.' };
  }
  if (type === 'event_cover_card') {
    if (!String(payload.eventMessageId || '').trim() || String(payload.eventMessageId).length > 120 || !String(payload.coverMediaId || '').trim() || String(payload.coverMediaId).length > 120 || !String(payload.title || '').trim() || String(payload.title).length > 120) return { ok: false, error: 'event_cover_card membutuhkan eventMessageId, coverMediaId, dan title.' };
    if (String(payload.caption || '').length > 500) return { ok: false, error: 'Caption cover acara maksimal 500 karakter.' };
  }

  return { ok: true, type, capability: { ...capability, apiSupported: true }, payload };
}

function validateMessageAction(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { ok: false, error: 'action harus berupa object.' };
  const type = String(input.type || '').trim().toLowerCase();
  if (!BOT_ACTION_TYPES.has(type)) return { ok: false, error: 'action type tidak didukung oleh Bot API.' };
  const messageId = String(input.messageId || input.message_id || input.targetMessageId || '').trim();
  if (!messageId || messageId.length > 120 || !/^[a-z0-9][a-z0-9:_-]{0,119}$/i.test(messageId)) return { ok: false, error: 'messageId target tidak valid.' };
  if (type === 'reaction') {
    const emoji = String(input.emoji || '').trim();
    if (!emoji || emoji.length > 8 || /[\u0000-\u001f]/.test(emoji)) return { ok: false, error: 'Emoji reaksi harus berisi 1–8 karakter.' };
    return { ok: true, type, messageId, emoji };
  }
  const raw = Array.isArray(input.optionIndexes) ? input.optionIndexes : (input.optionIndex === undefined ? [] : [input.optionIndex]);
  const optionIndexes = [...new Set(raw.map(Number))];
  if (!optionIndexes.length || optionIndexes.length > 12 || optionIndexes.some(x => !Number.isSafeInteger(x) || x < 0 || x > 11)) return { ok: false, error: 'poll_update membutuhkan 1–12 indeks opsi unik dari 0 sampai 11.' };
  return { ok: true, type, messageId, optionIndexes };
}

function publicMessageSchema() {
  return {
    schema_version: 'rka.chat.v2',
    client_compatibility: { current_client_version_code: 395, current_client_version: '3.9.5', per_recipient_fallback: true, fallback_type: 'text', original_message_is_preserved: true },
    reference: { project: 'wppconnect-team/wa-proto', file: 'WAProto.proto', url: 'https://github.com/wppconnect-team/wa-proto/blob/main/WAProto.proto', policy: 'Conceptual interoperability reference; RKA schema is independently designed and not wire-compatible.' },
    wire_format: 'JSON over REST/WebSocket; Protocol Buffers schema supplied for typed integrations',
    types: Object.entries(MESSAGE_CAPABILITIES).map(([type, capability]) => {
      const status = capability.internal ? 'internal' : SERVER_GENERATED_TYPES.has(type) ? 'server_only' : SENDABLE_TYPES.has(type) ? 'sendable' : ACTION_SENDABLE_TYPES.has(type) ? 'action_sendable' : SPECIALIZED_SENDABLE_TYPES.has(type) ? 'specialized_sendable' : 'schema_only';
      return { type, ...capability, status, apiSupported: ['sendable','action_sendable','specialized_sendable'].includes(status), botApiSupported: SENDABLE_TYPES.has(type) || BOT_ACTION_TYPES.has(type) };
    }),
    action_types: [...ACTION_SENDABLE_TYPES].map(type => ({ type, endpoint: type === 'reaction' ? '/api/bot/v1/reactToMessage' : type === 'poll_update' ? '/api/bot/v1/votePoll' : '/api/statuses/:id/like', scope: BOT_ACTION_TYPES.has(type) ? 'bot_api_private_chat' : 'authenticated_user', botApiSupported: BOT_ACTION_TYPES.has(type), note: 'Aksi terhadap objek yang sudah ada; bukan bubble pesan baru.' })),
    specialized_types: [...SPECIALIZED_SENDABLE_TYPES].map(type => ({ type, botApiSupported: false, scope: 'authenticated_user', endpoints: type === 'live_location' ? ['GET /api/conversations/:id/live-locations', 'POST /api/conversations/:id/live-locations', 'PATCH /api/live-locations/:id', 'POST /api/live-locations/:id/stop'] : type === 'story' ? ['POST /api/statuses', 'DELETE /api/statuses/:id'] : type === 'ephemeral_setting' ? ['PATCH /api/conversations/:id/settings'] : type === 'group_description' ? ['PATCH /api/conversations/:id/group'] : ['POST /api/workspaces/:workspaceId/join'], note: 'Operasi khusus melalui endpoint domain dan otorisasi pengguna; bukan pengiriman bebas Bot API.' })),
    server_generated_types: [...SERVER_GENERATED_TYPES].map(type => ({ type, clientSendable: false, note: 'Hanya dibuat server setelah operasi domain yang sah.' })),
    envelope: { schema_version: 'rka.chat.v2', type: 'text', chat_id: 'conversation_id', text: 'Halo', context: { quoted_message_id: null, mentions: [] }, view_once: false },
    presentation: { contract: 'rka.universal-message-card.v1', schema: 'rka.rich.v1', version: 2, layout: 'message-card', semantic_type_preserved: true, renderer_families: ['text-card', 'media', 'interactive', 'location', 'story', 'community', 'sandbox', 'structured'], note: 'Every user-visible message receives a shared rich presentation; internal control-plane events and opaque E2EE payloads remain outside plaintext rendering.' }
  };
}

module.exports = { MESSAGE_CAPABILITIES, SENDABLE_TYPES, BOT_ACTION_TYPES, USER_ACTION_TYPES, ACTION_SENDABLE_TYPES, SPECIALIZED_SENDABLE_TYPES, SERVER_GENERATED_TYPES, validateMessageEnvelope, validateMessageAction, publicMessageSchema };
