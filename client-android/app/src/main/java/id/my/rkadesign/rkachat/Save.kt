package id.my.rkadesign.rkachat

import android.content.ContentValues
import android.content.Context
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.webkit.MimeTypeMap
import java.io.File

/** Menyimpan media (gambar, video, audio, berkas) ke perangkat lewat MediaStore, folder "R,K,A CHAT". */
object Save {
    fun save(ctx: Context, m: Msg): Boolean {
        val p = m.media ?: return false
        val f = File(p); if (!f.exists()) return false
        val ext = f.extension.lowercase()
        val mime = MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext) ?: when (m.type) { Msg.IMAGE -> "image/jpeg"; Msg.VIDEO -> "video/mp4"; Msg.AUDIO -> "audio/mp4"; else -> "application/octet-stream" }
        val base = if (m.type == Msg.FILE && m.body.isNotBlank()) m.body.substringBeforeLast('.').take(60) else "R,K,A CHAT_" + m.ts
        val name = base.replace(Regex("[^A-Za-z0-9._ -]"), "_") + (if (ext.isEmpty()) "" else ".$ext")
        val (uri, root) = when (m.type) {
            Msg.IMAGE -> MediaStore.Images.Media.EXTERNAL_CONTENT_URI to Environment.DIRECTORY_PICTURES
            Msg.VIDEO -> MediaStore.Video.Media.EXTERNAL_CONTENT_URI to Environment.DIRECTORY_MOVIES
            Msg.AUDIO -> MediaStore.Audio.Media.EXTERNAL_CONTENT_URI to Environment.DIRECTORY_MUSIC
            else -> MediaStore.Downloads.EXTERNAL_CONTENT_URI to Environment.DIRECTORY_DOWNLOADS
        }
        val v = ContentValues().apply {
            put(MediaStore.MediaColumns.DISPLAY_NAME, name); put(MediaStore.MediaColumns.MIME_TYPE, mime)
            put(MediaStore.MediaColumns.RELATIVE_PATH, "$root/R,K,A CHAT"); put(MediaStore.MediaColumns.IS_PENDING, 1)
        }
        val cr = ctx.contentResolver
        val dst = cr.insert(uri, v) ?: return false
        return try {
            cr.openOutputStream(dst)!!.use { o -> f.inputStream().use { it.copyTo(o) } }
            v.clear(); v.put(MediaStore.MediaColumns.IS_PENDING, 0); cr.update(dst, v, null, null); true
        } catch (_: Exception) { try { cr.delete(dst, null, null) } catch (_: Exception) {}; false }
    }

    fun saveAll(ctx: Context, ms: List<Msg>): Int = ms.count { !it.deleted && it.once == 0 && it.media != null && save(ctx, it) }
}
