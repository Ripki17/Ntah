package id.my.rkadesign.rkachat

import android.net.Uri
import android.os.Bundle
import android.provider.OpenableColumns
import android.view.Gravity
import android.view.View
import android.widget.*
import androidx.activity.result.contract.ActivityResultContracts
import androidx.lifecycle.lifecycleScope
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import com.google.android.material.textfield.TextInputEditText
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.UUID

/** Native media studio: sticker packs, GIF discovery, media trim and document version metadata. */
class MediaToolsActivity : BaseActivity() {
    private lateinit var body: LinearLayout
    private var pendingVideoTool = "video"
    private var lastDocumentMediaId: String? = null

    private val stickerPicker = registerForActivityResult(ActivityResultContracts.GetMultipleContents()) { uris ->
        if (uris.isNotEmpty()) createStickerPack(uris)
    }
    private val videoPicker = registerForActivityResult(ActivityResultContracts.GetContent()) { uri -> if (uri != null) uploadAndEdit(uri, pendingVideoTool) }
    private val documentPicker = registerForActivityResult(ActivityResultContracts.GetContent()) { uri -> if (uri != null) uploadDocument(uri, false) }
    private val versionPicker = registerForActivityResult(ActivityResultContracts.GetContent()) { uri -> if (uri != null) uploadDocument(uri, true) }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val root = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; background = getDrawable(R.drawable.bg_app_canvas) }
        val header = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL; setPadding(dp(18), dp(12), dp(18), dp(12)) }
        header.addView(TextView(this).apply { text = "Studio media"; textSize = 20f; setTypeface(typeface, 1); setTextColor(getColor(R.color.ck_text)); layoutParams = LinearLayout.LayoutParams(0, -2, 1f) })
        header.addView(TextView(this).apply { text = "Tutup"; textSize = 13f; setTextColor(accent()); setOnClickListener { finish() } })
        root.addView(header)
        val scroll = ScrollView(this).apply { clipToPadding = false; setPadding(dp(14), 0, dp(14), dp(20)) }
        body = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        scroll.addView(body); root.addView(scroll, LinearLayout.LayoutParams(-1, 0, 1f))
        setContentView(root); root.insets(top = true, bottom = true)
        section("Sticker creator & packs")
        card("Buat paket stiker", "Pilih gambar, konversi otomatis ke WebP 512×512 (maks. 1 MB), lalu terbitkan paket publik atau privat.", "Pilih gambar") { stickerPicker.launch("image/*") }
        card("Temukan paket stiker", "Cari dan pasang paket publik dari pengguna lain.", "Jelajahi") { discoverStickers() }
        section("GIF & media editor")
        card("GIF search", "Pencarian Tenor menggunakan content filter aman. Memerlukan TENOR_API_KEY.", "Cari GIF") { searchGif() }
        card("Potong video", "FFmpeg di server mengolah potongan video maksimal 60 detik.", "Pilih video") { pendingVideoTool = "video"; videoPicker.launch("video/*") }
        card("Potong audio", "Ekspor bagian audio ke MP3, maksimal 10 menit.", "Pilih audio") { pendingVideoTool = "audio"; videoPicker.launch("audio/*") }
        card("Buat GIF dari video", "Ambil cuplikan sampai 12 detik. FFmpeg harus tersedia di server.", "Pilih video") { pendingVideoTool = "gif"; videoPicker.launch("video/*") }
        section("Dokumen & versi")
        card("Preview dokumen", "Unggah PDF, teks, arsip atau dokumen Office untuk menampilkan metadata dan pratinjau yang didukung.", "Pilih dokumen") { documentPicker.launch("*/*") }
        card("Tambah versi dokumen", "Tambahkan file baru sebagai versi berikutnya dari dokumen terakhir yang dibuka.", "Pilih versi baru") { if (lastDocumentMediaId == null) toast("Unggah dokumen terlebih dahulu") else versionPicker.launch("*/*") }
        section("Perangkat & layanan")
        refreshCapabilities()
        card("Stiker lokal", "Stiker bawaan dan stiker hasil impor tetap tersedia pada pemilih stiker di dalam chat.", "Selesai") { finish() }
    }

    private fun section(label: String) { body.addView(TextView(this).apply { text = label.uppercase(); textSize = 11f; letterSpacing = .1f; setTypeface(typeface, 1); setTextColor(getColor(R.color.ck_text2)); setPadding(dp(4), dp(18), dp(4), dp(8)) }) }
    private fun card(title: String, subtitle: String, action: String, click: () -> Unit) {
        val box = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; background = getDrawable(R.drawable.bg_card); setPadding(dp(14), dp(12), dp(14), dp(10)); layoutParams = LinearLayout.LayoutParams(-1, -2).apply { bottomMargin = dp(8) } }
        box.addView(TextView(this).apply { text = title; textSize = 15f; setTypeface(typeface, 1); setTextColor(getColor(R.color.ck_text)) })
        box.addView(TextView(this).apply { text = subtitle; textSize = 12.5f; setTextColor(getColor(R.color.ck_text2)); setPadding(0, dp(4), 0, dp(6)) })
        box.addView(TextView(this).apply { text = action; textSize = 13f; setTextColor(accent()); gravity = Gravity.END; setPadding(dp(8), dp(10), dp(4), dp(4)); setOnClickListener { click() } })
        body.addView(box)
    }

    private fun refreshCapabilities() {
        lifecycleScope.launch {
            val status = try { val r = Net.apiRequest("media/tools/capabilities"); if (r.optBoolean("ffmpeg")) "FFmpeg aktif · video/audio trim, GIF maker, dan konversi stiker WebP tersedia" else "FFmpeg belum terpasang · ${r.optString("reason")}" } catch (e: Exception) { "Status layanan tidak tersedia: ${e.message}" }
            card("Status server", status, "Periksa ulang") { refreshCapabilities() }
        }
    }

    private fun copyUri(uri: Uri): Pair<File, String> {
        val mime = contentResolver.getType(uri)?.lowercase() ?: "application/octet-stream"
        val ext = when (mime) {
            "image/jpeg" -> "jpg"; "image/png" -> "png"; "image/webp" -> "webp"; "image/gif" -> "gif"
            "video/mp4" -> "mp4"; "video/webm" -> "webm"; "audio/mpeg" -> "mp3"; "audio/mp4" -> "m4a"; "audio/ogg" -> "ogg"; "audio/webm" -> "weba"
            "application/pdf" -> "pdf"; "text/plain" -> "txt"; "text/markdown" -> "md"; "text/csv" -> "csv"; "application/zip" -> "zip"
            "application/msword" -> "doc"; "application/vnd.openxmlformats-officedocument.wordprocessingml.document" -> "docx"
            "application/vnd.ms-excel" -> "xls"; "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" -> "xlsx"
            "application/vnd.ms-powerpoint" -> "ppt"; "application/vnd.openxmlformats-officedocument.presentationml.presentation" -> "pptx"
            else -> "bin"
        }
        val name = runCatching { contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { if (it.moveToFirst()) it.getString(0) else null } }.getOrNull()
        val file = File(cacheDir, "rka_${UUID.randomUUID()}_${(name ?: "media").replace(Regex("[^A-Za-z0-9._-]"), "_")}.${ext}")
        contentResolver.openInputStream(uri)?.use { input -> file.outputStream().use { output -> input.copyTo(output) } } ?: throw IllegalStateException("File tidak dapat dibaca")
        return file to mime
    }


    private suspend fun uploadAs(uri: Uri, mediaId: String): Pair<String, String> = withContext(Dispatchers.IO) {
        val (file, mime) = copyUri(uri)
        try { if (!Net.uploadFile(mediaId, file.absolutePath)) throw IllegalStateException("Upload gagal ($mime)"); mediaId to mime }
        finally { file.delete() }
    }

    private fun createStickerPack(uris: List<Uri>) {
        val name = TextInputEditText(this).apply { hint = "Nama paket stiker" }
        val public = CheckBox(this).apply { text = "Terbitkan sebagai paket publik" }
        val box = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(22), dp(6), dp(22), 0); addView(name); addView(public) }
        MaterialAlertDialogBuilder(this).setTitle("Buat paket · ${uris.size} gambar").setView(box).setNegativeButton("Batal", null).setPositiveButton("Buat") { _, _ ->
            lifecycleScope.launch {
                try {
                    val ids = JSONArray()
                    uris.take(30).forEach { uri ->
                        val key = UUID.randomUUID().toString().replace("-", "")
                        val (sourceId, mime) = uploadAs(uri, key)
                        if (!mime.startsWith("image/")) throw IllegalArgumentException("Semua item paket harus gambar.")
                        val converted = Net.apiRequest("media/$sourceId/make-sticker", "POST", JSONObject()).optJSONObject("media") ?: throw IllegalStateException("Konversi stiker gagal")
                        ids.put(converted.optString("id"))
                    }
                    val result = Net.apiRequest("stickers/packs", "POST", JSONObject().put("name", name.text?.toString().orEmpty()).put("mediaIds", ids).put("visibility", if (public.isChecked) "public" else "private"))
                    toast("Paket dibuat: ${result.optJSONObject("pack")?.optString("name")}")
                } catch (e: Exception) { toast(e.message ?: "Pembuatan paket gagal") }
            }
        }.show()
    }

    private fun discoverStickers() {
        lifecycleScope.launch {
            try {
                val rows = Net.apiRequest("stickers/discover").optJSONArray("packs") ?: JSONArray()
                if (rows.length() == 0) return@launch toast("Belum ada paket publik.")
                val labels = (0 until rows.length()).map { i -> val p = rows.optJSONObject(i)!!; "${p.optString("name")} · ${p.optInt("stickerCount")} stiker" }.toTypedArray()
                MaterialAlertDialogBuilder(this@MediaToolsActivity).setTitle("Paket stiker publik").setItems(labels) { _, which ->
                    val pack = rows.optJSONObject(which)!!
                    lifecycleScope.launch { try { Net.apiRequest("stickers/packs/${pack.optString("id")}/install", "POST", JSONObject()); toast("Paket ${pack.optString("name")} dipasang") } catch (e: Exception) { toast(e.message ?: "Gagal memasang") } }
                }.setNegativeButton("Tutup", null).show()
            } catch (e: Exception) { toast(e.message ?: "Katalog stiker gagal dibuka") }
        }
    }

    private fun searchGif() {
        val input = TextInputEditText(this).apply { hint = "Cari GIF" }
        MaterialAlertDialogBuilder(this).setTitle("GIF search").setView(input).setNegativeButton("Batal", null).setPositiveButton("Cari") { _, _ ->
            lifecycleScope.launch {
                try {
                    val q = java.net.URLEncoder.encode(input.text?.toString().orEmpty(), "UTF-8")
                    val rows = Net.apiRequest("media/gifs/search?q=$q").optJSONArray("gifs") ?: JSONArray()
                    val labels = (0 until rows.length()).map { i -> rows.optJSONObject(i)?.optString("title").orEmpty().ifBlank { "GIF ${i + 1}" } }.toTypedArray()
                    if (labels.isEmpty()) toast("GIF tidak ditemukan") else MaterialAlertDialogBuilder(this@MediaToolsActivity).setTitle("Pilih GIF untuk dibuka").setItems(labels) { _, index ->
                        val url = rows.optJSONObject(index)?.optString("url").orEmpty()
                        runCatching { startActivity(android.content.Intent(android.content.Intent.ACTION_VIEW, Uri.parse(url))) }.onFailure { toast("GIF tidak dapat dibuka") }
                    }.setNegativeButton("Tutup", null).show()
                } catch (e: Exception) { toast(e.message ?: "GIF search tidak tersedia. Periksa TENOR_API_KEY.") }
            }
        }.show()
    }

    private fun uploadAndEdit(uri: Uri, kind: String) {
        lifecycleScope.launch {
            try {
                val mediaId = UUID.randomUUID().toString().replace("-", "")
                uploadAs(uri, mediaId)
                val start = TextInputEditText(this@MediaToolsActivity).apply { hint = "Mulai (detik)"; setText("0"); inputType = android.text.InputType.TYPE_CLASS_NUMBER or android.text.InputType.TYPE_NUMBER_FLAG_DECIMAL }
                val duration = TextInputEditText(this@MediaToolsActivity).apply { hint = "Durasi (detik)"; setText(if (kind == "gif") "5" else "15"); inputType = android.text.InputType.TYPE_CLASS_NUMBER or android.text.InputType.TYPE_NUMBER_FLAG_DECIMAL }
                val box = LinearLayout(this@MediaToolsActivity).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(22), dp(6), dp(22), 0); addView(start); addView(duration) }
                MaterialAlertDialogBuilder(this@MediaToolsActivity).setTitle("${kind.uppercase()} editor").setView(box).setNegativeButton("Batal", null).setPositiveButton("Proses") { _, _ ->
                    lifecycleScope.launch {
                        try {
                            val endpoint = if (kind == "gif") "media/$mediaId/make-gif" else "media/$mediaId/trim"
                            val body = JSONObject().put("startSeconds", start.text?.toString()?.toDoubleOrNull() ?: 0.0).put("durationSeconds", duration.text?.toString()?.toDoubleOrNull() ?: 0.0)
                            if (kind != "gif") body.put("kind", kind)
                            val result = Net.apiRequest(endpoint, "POST", body).optJSONObject("media") ?: JSONObject()
                            toast("Hasil berhasil dibuat: ${result.optString("originalName")}")
                        } catch (e: Exception) { toast(e.message ?: "Proses media gagal") }
                    }
                }.show()
            } catch (e: Exception) { toast(e.message ?: "Media gagal diunggah") }
        }
    }

    private fun uploadDocument(uri: Uri, asVersion: Boolean) {
        lifecycleScope.launch {
            try {
                val mediaId = UUID.randomUUID().toString().replace("-", "")
                uploadAs(uri, mediaId)
                if (asVersion) {
                    val rootId = lastDocumentMediaId ?: throw IllegalStateException("Dokumen utama tidak ditemukan")
                    Net.apiRequest("media/$rootId/versions", "POST", JSONObject().put("mediaId", mediaId).put("note", "Versi baru dari Android"))
                    toast("Versi dokumen baru ditambahkan")
                } else {
                    lastDocumentMediaId = mediaId
                    val preview = Net.apiRequest("media/$mediaId/preview").optJSONObject("preview") ?: JSONObject()
                    MaterialAlertDialogBuilder(this@MediaToolsActivity).setTitle(preview.optString("name")).setMessage("Jenis: ${preview.optString("previewType")}\nFormat: ${preview.optString("mime")}\nUkuran: ${preview.optLong("size")} byte\n\n${preview.optString("text").take(3000)}")
                        .setNeutralButton("Buka / preview") { _, _ -> lifecycleScope.launch { try { val file = Net.downloadMediaFile(mediaId, preview.optString("name")); openFile(this@MediaToolsActivity, file.absolutePath, preview.optString("name")) } catch (e: Exception) { toast(e.message ?: "Dokumen gagal dibuka") } } }
                        .setPositiveButton("Lihat riwayat versi") { _, _ -> showVersions(mediaId) }.setNegativeButton("Tutup", null).show()
                }
            } catch (e: Exception) { toast(e.message ?: "Dokumen gagal diproses") }
        }
    }

    private fun showVersions(id: String) {
        lifecycleScope.launch { try { val r = Net.apiRequest("media/$id/versions"); val rows = r.optJSONArray("versions") ?: JSONArray(); val text = (0 until rows.length()).joinToString("\n") { i -> val v = rows.optJSONObject(i)!!; "v${v.optInt("version")} · ${v.optString("name")} · ${v.optLong("size")} byte${if (v.optBoolean("current")) " · TERBARU" else ""}" }; MaterialAlertDialogBuilder(this@MediaToolsActivity).setTitle("Riwayat versi").setMessage(text).setPositiveButton("Tutup", null).show() } catch (e: Exception) { toast(e.message ?: "Riwayat versi gagal") } }
    }
}
