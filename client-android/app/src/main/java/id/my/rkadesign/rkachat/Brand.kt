package id.my.rkadesign.rkachat

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.util.AttributeSet
import android.view.View
import com.google.zxing.BarcodeFormat
import com.google.zxing.EncodeHintType
import com.google.zxing.qrcode.QRCodeWriter
import com.google.zxing.qrcode.decoder.ErrorCorrectionLevel
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import org.json.JSONObject
import java.util.Random

/** Tampilan gelombang suara untuk pesan suara (tinggi batang deterministik dari id pesan). */
class WaveView @JvmOverloads constructor(c: Context, a: AttributeSet? = null) : View(c, a) {
    private val p = Paint(Paint.ANTI_ALIAS_FLAG)
    private var heights = FloatArray(32) { 0.5f }
    var progress = 0f; set(v) { field = v; invalidate() }
    var playedColor = Color.WHITE
    var idleColor = 0x66FFFFFF

    fun bind(seed: String, played: Int, idle: Int) {
        val r = Random(seed.hashCode().toLong())
        heights = FloatArray(32) { 0.25f + r.nextFloat() * 0.75f }
        playedColor = played; idleColor = idle; invalidate()
    }

    override fun onDraw(cv: Canvas) {
        val n = heights.size; val w = width.toFloat(); val h = height.toFloat()
        val gap = dp(2).toFloat(); val bw = (w - gap * (n - 1)) / n
        for (i in 0 until n) {
            val bh = h * heights[i]
            p.color = if ((i + 0.5f) / n <= progress) playedColor else idleColor
            val x = i * (bw + gap)
            cv.drawRoundRect(RectF(x, (h - bh) / 2, x + bw, (h + bh) / 2), bw / 2, bw / 2, p)
        }
    }
}

object Qr {
    fun bitmap(text: String, size: Int, fg: Int = 0xFF075E54.toInt(), bg: Int = Color.WHITE): Bitmap {
        val m = QRCodeWriter().encode(text, BarcodeFormat.QR_CODE, size, size, mapOf(EncodeHintType.MARGIN to 0, EncodeHintType.ERROR_CORRECTION to ErrorCorrectionLevel.M))
        val px = IntArray(size * size)
        for (y in 0 until size) for (x in 0 until size) px[y * size + x] = if (m.get(x, y)) fg else bg
        return Bitmap.createBitmap(px, size, size, Bitmap.Config.ARGB_8888)
    }
}

/** Soket sementara untuk perangkat baru yang menunggu ditautkan (belum punya akun). */
class LinkClient(private val cb: Callback) {
    interface Callback {
        fun onCode(sid: String, code: String, exp: Long)
        fun onDone(uid: String, token: String, did: String)
        fun onFail(msg: String)
    }

    private var ws: WebSocket? = null
    @Volatile private var finished = false

    fun start() {
        ws = Net.openSocket(object : WebSocketListener() {
            override fun onOpen(webSocket: WebSocket, response: Response) {
                webSocket.send(JSONObject().put("t", "link_request").put("did", Prefs.deviceId).put("name", android.os.Build.MODEL ?: "Perangkat baru").toString())
            }
            override fun onMessage(webSocket: WebSocket, text: String) {
                try {
                    val o = JSONObject(text)
                    when (o.optString("t")) {
                        "link_code" -> cb.onCode(o.getString("sid"), o.getString("code"), o.optLong("exp"))
                        "link_done" -> { finished = true; cb.onDone(o.getString("uid"), o.getString("token"), o.optString("did", Prefs.deviceId)) }
                        "err" -> if (o.optString("code") == "ratelimit") cb.onFail("Terlalu banyak percobaan, tunggu sebentar")
                    }
                } catch (_: Exception) {}
            }
            override fun onClosing(webSocket: WebSocket, code: Int, reason: String) { webSocket.close(code, null) }
            override fun onClosed(webSocket: WebSocket, code: Int, reason: String) { if (!finished && code != 1000) cb.onFail("Kode kedaluwarsa") }
            override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) { if (!finished) cb.onFail("Tidak dapat terhubung, periksa koneksi internet") }
        })
    }

    fun stop() { finished = true; try { ws?.cancel() } catch (_: Exception) {} }
}

object Reactions {
    val keys = listOf("like", "love", "haha", "wow", "sad", "star")
    private val legacy = mapOf("\uD83D\uDC4D" to "like", "\u2764\uFE0F" to "love", "\u2764" to "love", "\uD83D\uDE02" to "haha", "\uD83D\uDE2E" to "wow", "\uD83D\uDE22" to "sad", "\uD83D\uDE4F" to "star")
    fun key(v: String): String = if (v in keys) v else legacy[v] ?: v.trim().take(16).ifEmpty { "like" }
    fun res(k: String) = when (k) { "like" -> R.drawable.ic_r_like; "love" -> R.drawable.ic_r_love; "haha" -> R.drawable.ic_r_haha; "wow" -> R.drawable.ic_r_wow; "sad" -> R.drawable.ic_r_sad; "star" -> R.drawable.ic_r_star; else -> 0 }
    fun drawable(c: Context, k: String, px: Int): android.graphics.drawable.Drawable? {
        val r = res(k); if (r == 0) return null
        return androidx.core.content.ContextCompat.getDrawable(c, r)?.mutate()?.apply { setBounds(0, 0, px, px) }
    }
}

object CallTag {
    const val DONE = "[call]"; const val MISSED = "[missed]"
    private val emoji = Regex("[\\x{1F300}-\\x{1FAFF}\\x{2600}-\\x{27BF}\\x{FE0F}\\x{200D}]+\\s*")
    private fun legacyCall(s: String) = s.startsWith("\uD83D\uDCDE") || s.startsWith("\uD83D\uDCF5")
    fun kind(s: String) = when { s.startsWith(DONE) -> 1; s.startsWith(MISSED) -> 2; s.startsWith("\uD83D\uDCDE") -> 1; s.startsWith("\uD83D\uDCF5") -> 2; else -> 0 }
    fun strip(s: String): String {
        val t = s.removePrefix(DONE).removePrefix(MISSED)
        return if (legacyCall(s) || s.startsWith("\uD83D\uDD01")) emoji.replace(t, "").trim() else t
    }
}

object VideoThumbs {
    private val cache = object : android.util.LruCache<String, Bitmap>(8 * 1024 * 1024) { override fun sizeOf(k: String, v: Bitmap) = v.byteCount }
    fun get(path: String): Bitmap? {
        cache.get(path)?.let { return it }
        return try {
            val b = android.media.ThumbnailUtils.createVideoThumbnail(java.io.File(path), android.util.Size(480, 360), null)
            if (b != null) cache.put(path, b); b
        } catch (_: Exception) { null }
    }
}
