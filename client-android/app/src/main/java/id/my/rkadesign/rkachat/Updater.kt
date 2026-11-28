package id.my.rkadesign.rkachat

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.Settings
import androidx.core.content.FileProvider
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request
import java.io.File
import java.security.MessageDigest
import java.util.concurrent.TimeUnit

/** Unduh APK pembaruan di dalam aplikasi lalu buka pemasang sistem. */
object Updater {
    private val http = OkHttpClient.Builder().connectTimeout(20, TimeUnit.SECONDS).readTimeout(60, TimeUnit.SECONDS).build()
    fun file(c: Context) = File(File(c.cacheDir, "updates").apply { mkdirs() }, "R,K,A CHAT-update.apk")

    /** Mengembalikan berkas bila sukses; [onProgress] menerima persen 0..100 (-1 bila ukuran tidak diketahui). */
    suspend fun download(c: Context, url: String, expectedSha256: String? = null, onProgress: (Int) -> Unit): File? = withContext(Dispatchers.IO) {
        val f = file(c); val tmp = File(f.parentFile, "dl.part")
        val expected = expectedSha256?.trim()?.lowercase()?.takeIf { it.isNotEmpty() }
        if (!url.startsWith("https://", ignoreCase = true)) return@withContext null
        if (expected != null && !expected.matches(Regex("[a-f0-9]{64}"))) return@withContext null
        try {
            http.newCall(Request.Builder().url(url).build()).execute().use { r ->
                if (!r.isSuccessful) return@withContext null
                val body = r.body ?: return@withContext null; val total = body.contentLength(); var got = 0L; var last = -2
                val digest = MessageDigest.getInstance("SHA-256")
                body.byteStream().use { i -> tmp.outputStream().use { o ->
                    val buf = ByteArray(64 * 1024)
                    while (true) { val n = i.read(buf); if (n < 0) break; digest.update(buf, 0, n); o.write(buf, 0, n); got += n
                        val p = if (total > 0) (got * 100 / total).toInt() else -1
                        if (p != last) { last = p; withContext(Dispatchers.Main) { onProgress(p) } } }
                } }
                if (total > 0 && got != total) return@withContext null
                if (expected != null) {
                    val actual = digest.digest().joinToString("") { "%02x".format(it) }
                    if (!actual.equals(expected, ignoreCase = true)) return@withContext null
                }
            }
            if (f.exists()) f.delete(); if (!tmp.renameTo(f)) return@withContext null
            f
        } catch (_: Exception) { null }
        finally { if (tmp.exists()) tmp.delete() }
    }

    /** true bila pemasang dibuka; false bila izin "pasang aplikasi tidak dikenal" perlu diberikan dulu. */
    fun install(c: Context, f: File): Boolean {
        if (!c.packageManager.canRequestPackageInstalls()) {
            c.startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + c.packageName)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); return false
        }
        val uri = FileProvider.getUriForFile(c, c.packageName + ".files", f)
        c.startActivity(Intent(Intent.ACTION_VIEW).setDataAndType(uri, "application/vnd.android.package-archive").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK))
        return true
    }
}
