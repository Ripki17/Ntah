package id.my.rkadesign.rkachat

import android.content.Context
import android.graphics.*
import android.net.Uri
import android.widget.GridLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import com.google.android.material.bottomsheet.BottomSheetDialog
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import kotlinx.coroutines.*
import org.json.JSONArray
import java.io.File

/** Stiker: paket bawaan (digambar langsung), stiker tersimpan, serta impor gambar/GIF/WebP dari galeri. */
object Stickers {
    private class Spec(val text: String, val c1: Int, val c2: Int, val shape: Int)

    private val specs = listOf(
        Spec("OKE", 0xFF128C7E.toInt(), 0xFFB05CE0.toInt(), 0), Spec("SIAP", 0xFF0EA5E9.toInt(), 0xFF6366F1.toInt(), 1),
        Spec("MANTAP", 0xFFF59E0B.toInt(), 0xFFEF4444.toInt(), 3), Spec("TERIMA\nKASIH", 0xFF10B981.toInt(), 0xFF06B6D4.toInt(), 2),
        Spec("HAHA", 0xFFEC4899.toInt(), 0xFFF97316.toInt(), 1), Spec("SEMANGAT", 0xFFEF4444.toInt(), 0xFFF59E0B.toInt(), 3),
        Spec("MAAF", 0xFF64748B.toInt(), 0xFF94A3B8.toInt(), 0), Spec("KEREN", 0xFF7C3AED.toInt(), 0xFF2563EB.toInt(), 3),
        Spec("GASKEUN", 0xFFDB2777.toInt(), 0xFF7C3AED.toInt(), 0), Spec("HALO", 0xFF22C55E.toInt(), 0xFF84CC16.toInt(), 2),
        Spec("BYE", 0xFF334155.toInt(), 0xFF128C7E.toInt(), 1), Spec("WOW", 0xFFF97316.toInt(), 0xFFEAB308.toInt(), 3),
        Spec("PUSING", 0xFF8B5CF6.toInt(), 0xFFEC4899.toInt(), 1), Spec("SANTUY", 0xFF14B8A6.toInt(), 0xFF3B82F6.toInt(), 0),
        Spec("MANTUL", 0xFFE11D48.toInt(), 0xFFFB923C.toInt(), 3), Spec("YUK", 0xFF2563EB.toInt(), 0xFF06B6D4.toInt(), 2),
        Spec("NANTI\nYA", 0xFF78716C.toInt(), 0xFFA8A29E.toInt(), 0), Spec("SABAR", 0xFF0D9488.toInt(), 0xFF65A30D.toInt(), 1),
        Spec("SELAMAT", 0xFFD946EF.toInt(), 0xFFF43F5E.toInt(), 3), Spec("LAPAR", 0xFFEA580C.toInt(), 0xFFFACC15.toInt(), 2),
        Spec("NGANTUK", 0xFF4338CA.toInt(), 0xFF7C3AED.toInt(), 0), Spec("LOVE", 0xFFE11D48.toInt(), 0xFFEC4899.toInt(), 1),
        Spec("PAGI", 0xFFF59E0B.toInt(), 0xFFFDE047.toInt(), 2), Spec("MALAM", 0xFF1E1B4B.toInt(), 0xFF4F46E5.toInt(), 1),
    )

    private fun dir(): File = File(Repo.ctx.filesDir, "stickers").also { it.mkdirs() }
    fun saved(): List<File> = dir().listFiles()?.filter { it.isFile }?.sortedByDescending { it.lastModified() } ?: emptyList()

    private fun render(s: Spec, size: Int): Bitmap {
        val bmp = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888); val c = Canvas(bmp)
        val u = size / 512f
        val p = Paint(Paint.ANTI_ALIAS_FLAG)
        val body = Path(); val cx = size / 2f; val cy = size / 2f
        when (s.shape) {
            0 -> body.addRoundRect(RectF(40 * u, 100 * u, 472 * u, 412 * u), 90 * u, 90 * u, Path.Direction.CW)
            1 -> body.addOval(RectF(36 * u, 36 * u, 476 * u, 476 * u), Path.Direction.CW)
            2 -> { body.addRoundRect(RectF(36 * u, 60 * u, 476 * u, 390 * u), 100 * u, 100 * u, Path.Direction.CW); body.moveTo(150 * u, 380 * u); body.lineTo(110 * u, 470 * u); body.lineTo(240 * u, 386 * u); body.close() }
            else -> { val n = 12; for (i in 0 until n * 2) { val a = Math.PI * i / n - Math.PI / 2; val r = if (i % 2 == 0) 230 * u else 185 * u; val x = (cx + r * Math.cos(a)).toFloat(); val y = (cy + r * Math.sin(a)).toFloat(); if (i == 0) body.moveTo(x, y) else body.lineTo(x, y) }; body.close() }
        }
        c.save(); if (s.shape == 0) c.rotate(-6f, cx, cy)
        p.style = Paint.Style.FILL; p.color = Color.argb(60, 0, 0, 0); c.save(); c.translate(0f, 8 * u); c.drawPath(body, p); c.restore()
        p.color = Color.WHITE; p.shader = LinearGradient(0f, 0f, size.toFloat(), size.toFloat(), s.c1, s.c2, Shader.TileMode.CLAMP); c.drawPath(body, p); p.shader = null
        p.style = Paint.Style.STROKE; p.strokeWidth = 16 * u; p.strokeJoin = Paint.Join.ROUND; p.color = Color.WHITE; c.drawPath(body, p)
        c.restore()
        // teks
        val lines = s.text.split("\n")
        val tp = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.WHITE; typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD); textAlign = Paint.Align.CENTER; setShadowLayer(6 * u, 0f, 4 * u, Color.argb(110, 0, 0, 0)) }
        var ts = 120 * u
        val maxW = 330 * u
        for (l in lines) { tp.textSize = ts; while (tp.measureText(l) > maxW && ts > 20 * u) { ts -= 4 * u; tp.textSize = ts } }
        tp.textSize = ts
        val lh = ts * 1.05f; val total = lh * lines.size
        val ty = (if (s.shape == 2) 225 * u else cy) - total / 2f + ts * 0.82f
        lines.forEachIndexed { i, l -> c.drawText(l, cx, ty + i * lh, tp) }
        return bmp
    }

    private fun toFile(b: Bitmap): File { val f = File(Repo.ctx.cacheDir, "stk_${System.nanoTime()}.png"); f.outputStream().use { b.compress(Bitmap.CompressFormat.PNG, 100, it) }; return f }

    private fun thumb(ctx: Context, bmp: Bitmap?, size: Int, onClick: () -> Unit, onLong: (() -> Unit)? = null) = ImageView(ctx).apply {
        setImageBitmap(bmp); scaleType = ImageView.ScaleType.FIT_CENTER; setPadding(ctx.dp(6), ctx.dp(6), ctx.dp(6), ctx.dp(6))
        layoutParams = GridLayout.LayoutParams().apply { width = size; height = size }
        setOnClickListener { onClick() }; if (onLong != null) setOnLongClickListener { onLong(); true }
    }

    fun showSheet(ctx: Context, chat: String, reply: String?, importCb: () -> Unit) {
        val dlg = BottomSheetDialog(ctx)
        val root = LinearLayout(ctx).apply { orientation = LinearLayout.VERTICAL; setPadding(ctx.dp(8), ctx.dp(8), ctx.dp(8), ctx.dp(20)) }
        val cell = (ctx.resources.displayMetrics.widthPixels - ctx.dp(16)) / 4
        fun head(t: String) = TextView(ctx).apply { text = t; textSize = 13f; setTypeface(typeface, Typeface.BOLD); setTextColor(ctx.getColor(R.color.ck_text2)); setPadding(ctx.dp(12), ctx.dp(14), ctx.dp(12), ctx.dp(6)) }
        root.addView(TextView(ctx).apply { text = "Stiker"; textSize = 19f; setTypeface(typeface, Typeface.BOLD); setTextColor(ctx.getColor(R.color.ck_text)); setPadding(ctx.dp(12), ctx.dp(8), ctx.dp(12), ctx.dp(4)) })
        root.addView(TextView(ctx).apply {
            text = "+  Tambah dari galeri (gambar, GIF, WebP)"; textSize = 14.5f; setTypeface(typeface, Typeface.BOLD); setTextColor(ctx.accent()); setPadding(ctx.dp(12), ctx.dp(10), ctx.dp(12), ctx.dp(10))
            setOnClickListener { dlg.dismiss(); importCb() }
        })
        val mine = saved()
        if (mine.isNotEmpty()) {
            root.addView(head("STIKERKU  (tahan untuk menghapus)"))
            val g = GridLayout(ctx).apply { columnCount = 4 }
            for (f in mine) g.addView(thumb(ctx, Bitmaps.load(f.absolutePath, 256), cell, { dlg.dismiss(); Chat.sendSticker(chat, f, reply) }, {
                MaterialAlertDialogBuilder(ctx).setTitle("Hapus stiker?").setPositiveButton("Hapus") { _, _ -> f.delete(); dlg.dismiss() }.setNegativeButton("Batal", null).show()
            }))
            root.addView(g)
        }
        root.addView(head("BAWAAN CHATKU"))
        val g2 = GridLayout(ctx).apply { columnCount = 4 }
        for (s in specs) g2.addView(thumb(ctx, render(s, 200), cell, { dlg.dismiss(); Chat.sendSticker(chat, toFile(render(s, 512)), reply) }))
        root.addView(g2)
        val scroll = android.widget.ScrollView(ctx).apply { addView(root) }
        dlg.setContentView(scroll)
        dlg.behavior.state = com.google.android.material.bottomsheet.BottomSheetBehavior.STATE_EXPANDED
        dlg.show()
        val loading = TextView(ctx).apply { text = "Memuat paket stiker online…"; textSize = 12f; setTextColor(ctx.getColor(R.color.ck_text2)); setPadding(ctx.dp(12), ctx.dp(14), ctx.dp(12), ctx.dp(8)) }
        root.addView(loading)
        CoroutineScope(Dispatchers.Main).launch {
            try {
                val response = Net.apiRequest("stickers/packs")
                val packs = response.optJSONArray("packs") ?: JSONArray()
                loading.text = if (packs.length() == 0) "Belum ada paket online. Kamu bisa membuatnya dari Studio media." else "PAKET ONLINE"
                for (packIndex in 0 until minOf(packs.length(), 20)) {
                    val pack = packs.optJSONObject(packIndex) ?: continue
                    val mediaIds = pack.optJSONArray("mediaIds") ?: continue
                    if (mediaIds.length() == 0) continue
                    root.addView(head(pack.optString("name", "Paket stiker")))
                    val remoteGrid = GridLayout(ctx).apply { columnCount = 4 }
                    root.addView(remoteGrid)
                    for (stickerIndex in 0 until minOf(mediaIds.length(), 30)) {
                        val mediaId = mediaIds.optString(stickerIndex)
                        if (mediaId.isBlank()) continue
                        try {
                            val file = withContext(Dispatchers.IO) { Net.downloadMediaFile(mediaId, "sticker.webp") }
                            val bitmap = withContext(Dispatchers.IO) { Bitmaps.load(file.absolutePath, 256) }
                            if (bitmap != null) remoteGrid.addView(thumb(ctx, bitmap, cell, { dlg.dismiss(); Chat.sendSticker(chat, file, reply) }))
                        } catch (_: Exception) { /* inaccessible or removed pack item: skip it */ }
                    }
                    if (remoteGrid.childCount == 0) root.removeView(remoteGrid)
                }
                if (packs.length() > 20) loading.text = "Menampilkan 20 paket pertama. Kelola paket lainnya dari Studio media."
                scroll.post { scroll.fullScroll(android.view.View.FOCUS_DOWN) }
            } catch (e: Exception) {
                loading.text = "Paket online tidak dapat dimuat: ${e.message ?: "koneksi gagal"}"
            }
        }
    }

    /** Impor dari galeri: GIF/WebP dikirim apa adanya (bisa bergerak), gambar biasa dijadikan stiker PNG 512. */
    fun importUri(ctx: Context, uri: Uri, chat: String, reply: String?) = CoroutineScope(Dispatchers.IO).launch {
        val cr = ctx.contentResolver; val mime = cr.getType(uri) ?: ""
        try {
            val f: File = if (mime == "image/gif" || mime == "image/webp") {
                val out = File(dir(), "s_${System.currentTimeMillis()}." + (if (mime == "image/gif") "gif" else "webp"))
                cr.openInputStream(uri)!!.use { i -> out.outputStream().use { o -> i.copyTo(o) } }
                if (out.length() > 4L * 1024 * 1024) { out.delete(); withContext(Dispatchers.Main) { ctx.toast("Stiker terlalu besar (maks. 4 MB)") }; return@launch }
                out
            } else {
                val src = File(Repo.ctx.cacheDir, "stk_in.jpg")
                if (!Bitmaps.saveScaled(ctx, uri, src, 512)) { withContext(Dispatchers.Main) { ctx.toast("Gagal membaca gambar") }; return@launch }
                val bm = BitmapFactory.decodeFile(src.absolutePath)
                val out = Bitmap.createBitmap(512, 512, Bitmap.Config.ARGB_8888); val c = Canvas(out)
                val sc = minOf(480f / bm.width, 480f / bm.height); val w = bm.width * sc; val h = bm.height * sc
                val r = RectF((512 - w) / 2, (512 - h) / 2, (512 + w) / 2, (512 + h) / 2)
                val p = Paint(Paint.ANTI_ALIAS_FLAG); val path = Path().apply { addRoundRect(r, 56f, 56f, Path.Direction.CW) }
                c.save(); c.clipPath(path); c.drawBitmap(bm, null, r, p); c.restore()
                p.style = Paint.Style.STROKE; p.strokeWidth = 10f; p.color = Color.WHITE; c.drawPath(path, p)
                val f2 = File(dir(), "s_${System.currentTimeMillis()}.png"); f2.outputStream().use { out.compress(Bitmap.CompressFormat.PNG, 100, it) }; f2
            }
            Chat.sendSticker(chat, f, reply)
        } catch (_: Exception) { withContext(Dispatchers.Main) { ctx.toast("Gagal membuat stiker") } }
    }

    fun offerSave(ctx: Context, m: Msg) {
        val p = m.media ?: return
        MaterialAlertDialogBuilder(ctx).setTitle("Simpan stiker ini?").setMessage("Stiker akan masuk ke Stikerku agar bisa dikirim lagi.")
            .setPositiveButton("Simpan") { _, _ ->
                try { val src = File(p); src.copyTo(File(dir(), "s_${System.currentTimeMillis()}." + src.extension), true); ctx.toast("Stiker disimpan") } catch (_: Exception) { ctx.toast("Gagal menyimpan") }
            }.setNegativeButton("Tutup", null).show()
    }
}
