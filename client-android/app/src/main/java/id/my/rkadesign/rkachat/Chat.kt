package id.my.rkadesign.rkachat

import android.content.Context
import android.net.Uri
import kotlinx.coroutines.*
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

/** Operasi tingkat tinggi yang dipanggil UI. */
object Chat {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    private fun mk(chat: String, type: Int, body: String, media: String?, dur: Long, reply: String?, fwd: Boolean = false, once: Boolean = false) =
        Msg(Repo.newId(), chat, Prefs.myId, type, body, media, dur, Repo.now(), 0, reply, false, false, false, "{}", fwd, 0, 0, if (once) 1 else 0)

    private fun deliver(m: Msg) {
        if (Prefs.isBlocked(m.chat)) { toastMain(Repo.ctx, "Kontak ini diblokir. Buka blokir untuk mengirim pesan."); return }
        Repo.insertMsg(m)
        Net.dispatch(m)
    }

    private fun toastMain(ctx: Context, t: String) { android.os.Handler(android.os.Looper.getMainLooper()).post { ctx.toast(t) } }
    const val MAX_BYTES = 25L * 1024 * 1024

    fun sendText(chat: String, text: String, reply: String?) = scope.launch { deliver(mk(chat, Msg.TEXT, text, null, 0, reply)) }
    /** Menekan tombol pada pesan bot pihak ketiga: pesan pengguna berisi judul tombol; bot menerima data tombol. */
    fun sendCallback(chat: String, title: String, data: String, refId: String) = scope.launch {
        val m = mk(chat, Msg.TEXT, title, null, 0, null)
        Net.cbMap[m.id] = "$refId:$data"
        deliver(m)
    }
    fun sendRich(chat: String, body: String) = scope.launch { deliver(mk(chat, Msg.RICH, body, null, 0, null)) }

    /** Uploads 2–10 selected media files first, then sends one grouped album envelope. */
    fun sendAlbum(ctx: Context, chat: String, uris: List<Uri>, reply: String?) = scope.launch {
        if (uris.size !in 2..10) { toastMain(ctx, "Album membutuhkan 2–10 media."); return@launch }
        val items = JSONArray()
        val allImages = uris.all { (ctx.contentResolver.getType(it) ?: "").startsWith("image/") }
        for ((index, uri) in uris.withIndex()) {
            val mime = ctx.contentResolver.getType(uri) ?: "application/octet-stream"
            if (!mime.startsWith("image/") && !mime.startsWith("video/")) { toastMain(ctx, "Album hanya menerima foto atau video."); return@launch }
            val id = Repo.newId()
            val ext = when {
                mime.contains("png") -> ".png"
                mime.contains("webp") -> ".webp"
                mime.contains("gif") -> ".gif"
                mime.contains("mp4") || mime.contains("video") -> ".mp4"
                else -> ".jpg"
            }
            val file = File(Repo.mediaDir(), "$id$ext")
            try {
                if (mime.startsWith("image/") && !mime.contains("gif")) {
                    if (!Bitmaps.saveScaled(ctx, uri, file, 1920)) throw java.io.IOException("Foto ${index + 1} tidak dapat diproses.")
                } else {
                    ctx.contentResolver.openInputStream(uri)?.use { input -> file.outputStream().use { output -> input.copyTo(output) } }
                        ?: throw java.io.IOException("Media ${index + 1} tidak dapat dibaca.")
                }
                if (file.length() !in 1..MAX_BYTES) throw java.io.IOException("Media ${index + 1} melebihi batas 25 MB atau kosong.")
                if (!Net.uploadFile(id, file.absolutePath)) throw java.io.IOException("Unggah media ${index + 1} gagal.")
                val name = "Media ${index + 1}$ext"
                items.put(JSONObject().put("mediaId", id).put("name", name).put("mime", mime).put("size", file.length()))
            } catch (error: Exception) {
                toastMain(ctx, error.message ?: "Gagal mengunggah album.")
                return@launch
            }
        }
        val kind = if (allImages) "album" else "file_bundle"
        val payload = JSONObject().put("k", kind).put("title", if (allImages) "Album foto" else "Paket media").put("items", items)
        deliver(mk(chat, Msg.RICH, payload.toString(), null, 0, reply))
    }

    /** Kirim foto/video/berkas apa pun dari pemilih berkas; jenis ditentukan dari MIME. */
    fun sendMedia(ctx: Context, chat: String, uri: Uri, reply: String?, once: Boolean, forceFile: Boolean = false) = scope.launch {
        val cr = ctx.contentResolver
        val mime = cr.getType(uri) ?: ""
        var name = "berkas"
        var size = -1L
        try {
            cr.query(uri, null, null, null, null)?.use { c ->
                if (c.moveToFirst()) {
                    val ni = c.getColumnIndex(android.provider.OpenableColumns.DISPLAY_NAME); if (ni >= 0) name = c.getString(ni) ?: name
                    val si = c.getColumnIndex(android.provider.OpenableColumns.SIZE); if (si >= 0) size = c.getLong(si)
                }
            }
        } catch (_: Exception) {}
        if (size > MAX_BYTES) { toastMain(ctx, "Berkas terlalu besar (maksimal 25 MB)"); return@launch }
        val id = Repo.newId()
        when {
            mime.startsWith("image/") && !forceFile -> {
                val f = File(Repo.mediaDir(), "$id.jpg")
                if (Bitmaps.saveScaled(ctx, uri, f, 1280)) deliver(mk(chat, Msg.IMAGE, "", f.absolutePath, 0, reply, once = once))
                else toastMain(ctx, "Gagal membaca gambar")
            }
            mime.startsWith("video/") && !forceFile -> {
                val f = File(Repo.mediaDir(), "$id.mp4")
                try { cr.openInputStream(uri)!!.use { i -> f.outputStream().use { o -> i.copyTo(o) } } } catch (_: Exception) { toastMain(ctx, "Gagal membaca video"); return@launch }
                if (f.length() > MAX_BYTES) { f.delete(); toastMain(ctx, "Video terlalu besar (maksimal 25 MB)"); return@launch }
                var dur = 0L
                try { val r = android.media.MediaMetadataRetriever(); r.setDataSource(f.absolutePath); dur = r.extractMetadata(android.media.MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLong() ?: 0L; r.release() } catch (_: Exception) {}
                deliver(mk(chat, Msg.VIDEO, "", f.absolutePath, dur, reply, once = once))
            }
            else -> {
                val clean = name.replace(Regex("[^A-Za-z0-9._ -]"), "_").take(120)
                val f = File(Repo.mediaDir(), id + Net.extFor(Msg.FILE, clean))
                try { cr.openInputStream(uri)!!.use { i -> f.outputStream().use { o -> i.copyTo(o) } } } catch (_: Exception) { toastMain(ctx, "Gagal membaca berkas"); return@launch }
                if (f.length() > MAX_BYTES) { f.delete(); toastMain(ctx, "Berkas terlalu besar (maksimal 25 MB)"); return@launch }
                deliver(mk(chat, Msg.FILE, clean, f.absolutePath, f.length(), reply))
            }
        }
    }

    fun sendSticker(chat: String, file: File, reply: String?) = scope.launch {
        val ext = file.extension.lowercase().ifEmpty { "png" }
        val f = File(Repo.mediaDir(), Repo.newId() + "." + ext)
        try { file.copyTo(f, true) } catch (_: Exception) { return@launch }
        deliver(mk(chat, Msg.STICKER, ext, f.absolutePath, 0, reply))
    }

    fun sendAudio(chat: String, file: File, dur: Long, reply: String?, once: Boolean = false) = scope.launch {
        val f = File(Repo.mediaDir(), Repo.newId() + ".m4a")
        file.copyTo(f, true); file.delete()
        deliver(mk(chat, Msg.AUDIO, "", f.absolutePath, dur, reply, once = once))
    }

    fun forward(m: Msg, targets: List<String>, privacyMode: String = "attributed", includeCaption: Boolean = true) = scope.launch {
        if (m.once != 0) return@launch
        for (t in targets) {
            var media: String? = null
            if (m.media != null) {
                val f = File(Repo.mediaDir(), Repo.newId() + Net.extFor(m.type, m.body))
                try { File(m.media).copyTo(f, true); media = f.absolutePath } catch (_: Exception) { continue }
            }
            val body = if (includeCaption || m.type == Msg.RICH) m.body else ""
            if (body.isNotBlank() || media != null) deliver(mk(t, m.type, body, media, m.dur, null, privacyMode == "attributed"))
        }
    }

    fun react(m: Msg, emoji: String) = scope.launch {
        val cur = try { org.json.JSONObject(m.reactions).optString(Prefs.myId) } catch (_: Exception) { "" }
        val e = if (cur == emoji) "" else emoji
        Repo.setReaction(m.id, Prefs.myId, e)
        Net.sendReact(m, e)
    }

    fun edit(m: Msg, body: String) = scope.launch { Repo.editBody(m.id, body); Net.sendEdit(m, body) }

    fun deleteForAll(m: Msg) = scope.launch { Net.sendDelete(m); Repo.markDeleted(m.id) }
    fun deleteForMe(m: Msg) = scope.launch { Repo.hideMsg(m.id) }

    fun markRead(chat: String) = scope.launch {
        val list = Repo.markChatRead(chat)
        if (list.isNotEmpty()) Notif.cancel(Repo.ctx, chat)
        for (m in list) Net.sendAck(m.sender, m.id, 3)
    }

    fun createGroup(name: String, members: List<String>) = scope.launch {
        val id = "g_" + Repo.newId()
        Repo.saveContact(Contact(id, name, "", Palette.avatar[(id.hashCode() and 0x7fffffff) % 8], null, false, true, members, "pending", 0, Repo.now(), false, false, false))
        Net.syncGroups()
    }

    fun deleteStatus(id: String) = scope.launch { Repo.deleteStatus(id); Net.sendStatusDelete(id) }

    /** Status foto/video/suara dari berkas yang dipilih. k: 1 foto, 2 suara, 3 video. */
    fun postStatusMedia(ctx: Context, uri: Uri, k: Int, caption: String, color: Int) = scope.launch {
        val id = Repo.newId(); val f = File(Repo.mediaDir(), id + (when (k) { 1 -> ".jpg"; 2 -> ".m4a"; else -> ".mp4" }))
        var dur = 0L
        if (k == 1) { if (!Bitmaps.saveScaled(ctx, uri, f, 1280)) { toastMain(ctx, "Gagal membaca gambar"); return@launch } }
        else {
            try { ctx.contentResolver.openInputStream(uri)!!.use { i -> f.outputStream().use { o -> i.copyTo(o) } } } catch (_: Exception) { toastMain(ctx, "Gagal membaca berkas"); return@launch }
            if (f.length() > MAX_BYTES) { f.delete(); toastMain(ctx, "Berkas terlalu besar (maksimal 25 MB)"); return@launch }
            try { val r = android.media.MediaMetadataRetriever(); r.setDataSource(f.absolutePath); dur = r.extractMetadata(android.media.MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLong() ?: 0L; r.release() } catch (_: Exception) {}
            if (k == 3 && dur > 60_000) { f.delete(); toastMain(ctx, "Video status maksimal 60 detik"); return@launch }
            if (k == 2 && dur > 180_000) { f.delete(); toastMain(ctx, "Audio status maksimal 3 menit"); return@launch }
        }
        val st = StatusItem(id, Prefs.myId, caption, color, Repo.now(), true, k, f.absolutePath, dur)
        Repo.insertStatus(st); Net.sendStatus(st)
    }

    fun postStatusFile(f: File, k: Int, dur: Long, caption: String) = scope.launch {
        val id = Repo.newId(); val dst = File(Repo.mediaDir(), id + ".m4a"); f.copyTo(dst, true); f.delete()
        val st = StatusItem(id, Prefs.myId, caption, Palette.status[0], Repo.now(), true, k, dst.absolutePath, dur)
        Repo.insertStatus(st); Net.sendStatus(st)
    }

    fun postStatus(text: String, color: Int, musicTitle: String = "", musicArtist: String = "", musicUrl: String = "") = scope.launch {
        val s = StatusItem(Repo.newId(), Prefs.myId, text, color, Repo.now(), true,
            musicTitle = musicTitle.trim(), musicArtist = musicArtist.trim(), musicUrl = musicUrl.trim(),
            musicProvider = runCatching { android.net.Uri.parse(musicUrl.trim()).host.orEmpty() }.getOrDefault(""))
        Repo.insertStatus(s); Net.sendStatus(s)
    }
}
