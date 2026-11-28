# Proto-inspired Message Families — v3.5.0

## Prinsip kompatibilitas

Referensi konsep: [WPPConnect WA-Proto](https://github.com/wppconnect-team/wa-proto) dan `WAProto.proto`. Repository tersebut menyatakan bahwa schema merupakan ekstraksi komunitas dari WhatsApp Web, bukan library koneksi atau otorisasi. RKA tidak mengirim byte WhatsApp; pesan dipertukarkan dengan JSON RKA dan didefinisikan ulang di `backend/protocol/rka-message.proto`.

## Tambahan v3.5.0

| Type | Payload utama | Batas / perilaku |
|---|---|---|
| `music_message` | `title`, `artist`, `audioMediaId`, `songUri`, `artworkMediaId`, `lyrics[]` | Audio milik pengirim; URL eksternal hanya HTTPS; lirik bertanda waktu dibatasi |
| `audio_sticker_message` | `stickerMediaId`, `audioMediaId`, `durationSeconds`, `waveform[]` | Audio pendek; media diverifikasi kepemilikannya |
| `conditional_reveal_message` | `title`, `preview`, `revealText`, `revealLabel` | Batas karakter; tampilan spoiler lokal, bukan proteksi kriptografi |
| `question_message` | `question`, `options[{id,label,replyText}]` | 2–8 opsi, ID unik, respons diproses sebagai aksi pilihan |
| `comment_message` | `targetMessageId`, `text` | Target harus ada pada percakapan yang sama |
| `status_prompt_message` | `title`, `prompt`, `hashtag`, `sampleMediaId`, `expiresAt` | Hashtag satu token; media contoh diverifikasi |
| `motion_photo` | `stillMediaId`, `motionMediaId`, `durationSeconds`, `presentationOffsetMs` | Pasangan media berbeda; klip 0,5–10 detik |
| `sticker_annotation` | `targetMediaId`, `annotations[{kind,x,y,width,height,...}]` | 1–20 layer; koordinat dalam persen 0–100; sticker media diverifikasi |
| `question_response_message` | `questionMessageId`, `text`, `optionId` | Tautan ke pesan pertanyaan pada percakapan sama |
| `status_question_answer_message` | `statusMessageId`, `statusOwnerId`, `text` | Jawaban status tertaut, batas teks 1200 karakter |
| `status_quoted_message` | `originalStatusId`, `text`, `kind`, `thumbnailMediaId` | Jenis `question_answer`, `reshare`, atau `quote` |
| `poll_add_option_message` | `pollMessageId`, `optionText`, `note` | Proposal saja; tidak mengubah poll sebelum disetujui lewat alur pemilik |

## Contoh JSON

### Motion photo

```json
{
  "type": "motion_photo",
  "chat_id": "CHAT_ID",
  "payload": {
    "stillMediaId": "MEDIA_STILL_ID",
    "motionMediaId": "MEDIA_CLIP_ID",
    "durationSeconds": 3,
    "presentationOffsetMs": 0,
    "caption": "Sore hari"
  }
}
```

### Question dan respons

```json
{
  "type": "question_message",
  "chat_id": "CHAT_ID",
  "payload": {
    "question": "Pilih tema berikut",
    "options": [
      { "id": "blue", "label": "Blue", "replyText": "Saya pilih biru" },
      { "id": "graphite", "label": "Graphite", "replyText": "Saya pilih graphite" }
    ]
  }
}
```

Respons membawa ID pertanyaan asal:

```json
{
  "type": "question_response_message",
  "chat_id": "CHAT_ID",
  "payload": {
    "questionMessageId": "QUESTION_MESSAGE_ID",
    "optionId": "blue",
    "text": "Saya pilih biru"
  }
}
```

### Sticker annotation

```json
{
  "type": "sticker_annotation",
  "chat_id": "CHAT_ID",
  "payload": {
    "targetMediaId": "BASE_IMAGE_ID",
    "annotations": [
      { "kind": "text", "text": "RKA", "x": 14, "y": 18, "width": 20, "height": 12 },
      { "kind": "emoji", "emoji": "✨", "x": 76, "y": 20 },
      { "kind": "sticker", "stickerMediaId": "STICKER_ID", "x": 45, "y": 68 }
    ]
  }
}
```

## SDK helper

| Helper | Type |
|---|---|
| `replyWithMusic(payload)` | `music_message` |
| `replyWithAudioSticker(mediaId, payload)` | `audio_sticker_message` |
| `replyWithReveal(payload)` | `conditional_reveal_message` |
| `replyWithQuestion(payload)` | `question_message` |
| `replyWithComment(payload)` | `comment_message` |
| `replyWithStatusPrompt(payload)` | `status_prompt_message` |
| `replyWithMotionPhoto(payload)` | `motion_photo` |
| `replyWithStickerAnnotation(payload)` | `sticker_annotation` |
| `replyWithQuestionResponse(payload)` | `question_response_message` |
| `replyWithStatusAnswer(payload)` | `status_question_answer_message` |
| `replyWithStatusQuote(payload)` | `status_quoted_message` |
| `replyWithPollOptionSuggestion(payload)` | `poll_add_option_message` |

## Batas API

Semua payload tetap melalui `validateMessageEnvelope`. API memeriksa ukuran, isi wajib, hubungan antar-pesan, rentang posisi, timestamp, serta kepemilikan media. Developer sebaiknya membaca `/developers/message-schema.json` untuk schema versi yang sedang dilayani.

Tipe internal seperti encrypted payload, key distribution, receipt, device sync, call signaling, dan history sync tidak boleh dipaksa menjadi pesan publik.
