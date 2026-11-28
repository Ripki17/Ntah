package id.my.rkadesign.rkachat

import android.content.Context
import android.content.res.ColorStateList
import android.graphics.Typeface
import android.view.Gravity
import android.view.View
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.lifecycle.lifecycleScope
import com.google.android.material.bottomsheet.BottomSheetDialog
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

/** Halaman "Toko saya": profil toko, daftar produk, dan balasan cepat. */
class ShopActivity : PageActivity() {
    override fun pageTitle() = "Toko saya"
    private var shop: JSONObject? = null
    private var products: JSONArray = JSONArray()
    private var replies: JSONArray = JSONArray()
    private var loading = true
    private var pendingPhoto: ((String?) -> Unit)? = null

    private val pickPhoto = registerForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri ->
        val cb = pendingPhoto; pendingPhoto = null
        if (uri == null) { cb?.invoke(null); return@registerForActivityResult }
        lifecycleScope.launch(Dispatchers.IO) {
            val id = Repo.newId(); val f = File(Repo.mediaDir(), "$id.jpg")
            val ok = Bitmaps.saveScaled(this@ShopActivity, uri, f, 900) && Net.uploadFile(id, f.absolutePath)
            withContext(Dispatchers.Main) { if (ok) cb?.invoke(id) else { toast("Gagal mengunggah foto"); cb?.invoke(null) } }
        }
    }

    override fun onResume() { super.onResume(); load() }

    private fun load() = lifecycleScope.launch {
        val g = Net.rpc(JSONObject().put("t", "shop_get")); val q = Net.rpc(JSONObject().put("t", "qr_list")); loading = false
        shop = g?.optJSONObject("shop"); products = g?.optJSONArray("products") ?: JSONArray(); replies = q?.optJSONArray("list") ?: JSONArray()
        if (g == null) toast("Belum tersambung ke server")
        refresh()
    }

    override fun build(box: LinearLayout) {
        val s = shop
        if (loading) { box.addView(UiKit.body(this, "Memuat…")); return }
        box.addView(Guide.row(this, "toko", "Cara pakai Toko"))
        if (s == null) {
            box.addView(UiKit.row(this, R.drawable.ic_store, "Buka tokomu di R,K,A CHAT", "Pasang katalog produk di profilmu. Pembeli memesan langsung lewat obrolan dan kamu menerima, mengirim, lalu menyelesaikan pesanan dengan satu ketukan."))
            box.addView(UiKit.primary(this, "Aktifkan toko") { shopSheet(null) }, LinearLayout.LayoutParams(-1, dp(52)).apply { topMargin = dp(8) })
        } else {
            box.addView(UiKit.row(this, R.drawable.ic_store, s.optString("name"), (if (s.optBoolean("open")) "Buka" else "Tutup") + (s.optString("hours").takeIf { it.isNotEmpty() }?.let { "  •  $it" } ?: ""), trailing = UiKit.chevron(this).also { it.setImageResource(R.drawable.ic_edit) }) { shopSheet(s) })
            box.addView(UiKit.section(this, "Produk (${products.length()})"))
            for (i in 0 until products.length()) { val p = products.getJSONObject(i)
                val stock = p.optInt("stock", -1)
                box.addView(UiKit.row(this, R.drawable.ic_store, p.optString("name"), UiKit.rupiah(p.optLong("price")) + (if (stock >= 0) "  •  stok $stock" else "") + (if (!p.optBoolean("active")) "  •  disembunyikan" else ""), trailing = UiKit.chevron(this)) { productSheet(p) })
            }
            box.addView(UiKit.soft(this, "+  Tambah produk") { productSheet(null) }, LinearLayout.LayoutParams(-1, dp(46)).apply { topMargin = dp(4) })
            box.addView(UiKit.section(this, "Balasan cepat"))
            box.addView(UiKit.body(this, "Pesan siap pakai untuk membalas pembeli dengan satu ketukan lewat Lampiran, Balasan cepat.").apply { setPadding(dp(4), 0, dp(4), dp(8)) })
            for (i in 0 until replies.length()) { val r = replies.getJSONObject(i)
                box.addView(UiKit.row(this, R.drawable.ic_chat, "/" + r.optString("shortcut"), r.optString("body").take(80), trailing = UiKit.chevron(this)) { replySheet(r) })
            }
            box.addView(UiKit.soft(this, "+  Tambah balasan cepat") { replySheet(null) }, LinearLayout.LayoutParams(-1, dp(46)).apply { topMargin = dp(4) })
        }
    }

    private fun shopSheet(s: JSONObject?) {
        UiKit.sheet(this, if (s == null) "Aktifkan toko" else "Profil toko") { box, dlg ->
            val name = UiKit.field(this, "Nama toko", s?.optString("name").orEmpty(), max = 50); box.addView(name)
            val about = UiKit.field(this, "Deskripsi toko", s?.optString("about").orEmpty(), multi = true, max = 300); box.addView(about)
            val hours = UiKit.field(this, "Jam buka (mis. 08.00 - 20.00)", s?.optString("hours").orEmpty(), max = 80); box.addView(hours)
            var open = s?.optBoolean("open") ?: true
            box.addView(UiKit.row(this, R.drawable.ic_store, "Toko buka", "Saat tutup, katalog tersembunyi dan pesanan baru ditolak", trailing = switchView(open) { open = it }))
            box.addView(UiKit.primary(this, "Simpan") {
                lifecycleScope.launch {
                    val r = Net.rpc(JSONObject().put("t", "shop_save").put("name", name.text.toString().trim()).put("about", about.text.toString().trim()).put("hours", hours.text.toString().trim()).put("open", open))
                    if (r?.optString("t") == "shop_save_ok") { dlg.dismiss(); load() } else toast(r?.optString("error") ?: "Belum tersambung ke server")
                }
            })
        }
    }

    private fun productSheet(p: JSONObject?) {
        UiKit.sheet(this, if (p == null) "Produk baru" else "Ubah produk") { box, dlg ->
            val name = UiKit.field(this, "Nama produk", p?.optString("name").orEmpty(), max = 80); box.addView(name)
            val price = UiKit.field(this, "Harga (Rp)", p?.optLong("price")?.toString().orEmpty(), number = true, max = 11); box.addView(price)
            val stockV = p?.optInt("stock", -1) ?: -1
            val stock = UiKit.field(this, "Stok (kosongkan bila tak terbatas)", if (stockV >= 0) stockV.toString() else "", number = true, max = 6); box.addView(stock)
            val descr = UiKit.field(this, "Deskripsi (opsional)", p?.optString("descr").orEmpty(), multi = true, max = 400); box.addView(descr)
            var media: String? = null
            val photoBtn = UiKit.soft(this, if (p?.optString("media").isNullOrEmpty() || p?.isNull("media") == true) "Pilih foto produk" else "Ganti foto produk") {}
            photoBtn.setOnClickListener { pendingPhoto = { id -> if (id != null) { media = id; photoBtn.text = "Foto dipilih" } }; pickPhoto.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) }
            box.addView(photoBtn, LinearLayout.LayoutParams(-1, dp(46)).apply { bottomMargin = dp(8) })
            var active = p?.optBoolean("active") ?: true
            box.addView(UiKit.row(this, R.drawable.ic_eye, "Tampil di katalog", "", trailing = switchView(active) { active = it }))
            box.addView(UiKit.primary(this, "Simpan produk") {
                val pr = price.text.toString().toLongOrNull(); if (name.text.isNullOrBlank() || pr == null) { toast("Isi nama dan harga"); return@primary }
                lifecycleScope.launch {
                    val o = JSONObject().put("t", "prod_save").put("name", name.text.toString().trim()).put("price", pr).put("descr", descr.text.toString().trim()).put("active", active)
                    if (stock.text.isNullOrBlank()) o.put("stock", JSONObject.NULL) else o.put("stock", stock.text.toString().toInt())
                    p?.let { o.put("id", it.getString("id")) }; media?.let { o.put("media", it) }
                    val r = Net.rpc(o); if (r?.optString("t") == "prod_save_ok") { dlg.dismiss(); load() } else toast(r?.optString("error") ?: "Belum tersambung ke server")
                }
            })
            if (p != null) box.addView(UiKit.row(this, R.drawable.ic_delete, "Hapus produk", "", tint = 0xFFE5484D.toInt()) {
                dlg.dismiss(); MaterialAlertDialogBuilder(this).setMessage("Hapus ${p.optString("name")}?").setNegativeButton("Batal", null).setPositiveButton("Hapus") { _, _ -> lifecycleScope.launch { Net.rpc(JSONObject().put("t", "prod_del").put("id", p.getString("id"))); load() } }.show()
            }, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(10) })
        }
    }

    private fun replySheet(r: JSONObject?) {
        UiKit.sheet(this, if (r == null) "Balasan cepat baru" else "Ubah balasan cepat") { box, dlg ->
            val sc = UiKit.field(this, "Jalan pintas (mis. salam)", r?.optString("shortcut").orEmpty(), max = 24); box.addView(sc)
            val body = UiKit.field(this, "Isi pesan", r?.optString("body").orEmpty(), multi = true, max = 1000); box.addView(body)
            box.addView(UiKit.primary(this, "Simpan") {
                lifecycleScope.launch {
                    val o = JSONObject().put("t", "qr_save").put("shortcut", sc.text.toString().trim()).put("body", body.text.toString().trim()); r?.let { o.put("id", it.getString("id")) }
                    val x = Net.rpc(o); if (x?.optString("t") == "qr_save_ok") { dlg.dismiss(); load() } else toast(x?.optString("error") ?: "Gagal")
                }
            })
            if (r != null) box.addView(UiKit.row(this, R.drawable.ic_delete, "Hapus balasan", "", tint = 0xFFE5484D.toInt()) { dlg.dismiss(); lifecycleScope.launch { Net.rpc(JSONObject().put("t", "qr_del").put("id", r.getString("id"))); load() } }, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(10) })
        }
    }
}

object ShopTools {
    /** Katalog toko penjual: pilih jumlah tiap produk lalu kirim pesanan lewat obrolan. */
    fun view(act: AppCompatActivity, sellerId: String) {
        act.lifecycleScope.launch {
            val r = Net.rpc(JSONObject().put("t", "shop_get").put("uid", sellerId))
            val shop = r?.optJSONObject("shop")
            if (r == null) { act.toast("Belum tersambung ke server"); return@launch }
            if (shop == null) { act.toast("Toko ini tidak tersedia"); return@launch }
            val list = r.optJSONArray("products") ?: JSONArray()
            val qty = HashMap<String, Int>()
            val dlg = BottomSheetDialog(act)
            val root = LinearLayout(act).apply { orientation = LinearLayout.VERTICAL; layoutParams = android.view.ViewGroup.LayoutParams(-1, (act.resources.displayMetrics.heightPixels * 0.86f).toInt()) }
            val head = LinearLayout(act).apply { orientation = LinearLayout.VERTICAL; setPadding(act.dp(20), act.dp(16), act.dp(20), act.dp(8)) }
            head.addView(UiKit.title(act, shop.optString("name")))
            val sub = listOfNotNull(shop.optString("hours").takeIf { it.isNotEmpty() }, if (shop.optBoolean("open")) "Buka" else "Tutup").joinToString("  •  ")
            head.addView(UiKit.body(act, sub, 13.5f))
            if (shop.optString("about").isNotEmpty()) head.addView(UiKit.body(act, shop.optString("about"), 14f).apply { setPadding(0, act.dp(6), 0, 0) })
            root.addView(head)
            val items = LinearLayout(act).apply { orientation = LinearLayout.VERTICAL; setPadding(act.dp(16), act.dp(4), act.dp(16), act.dp(12)) }
            val total = TextView(act); val orderBtn = UiKit.primary(act, "Pilih produk dulu") {}
            fun recalc() {
                var t = 0L; var n = 0
                for (i in 0 until list.length()) { val p = list.getJSONObject(i); val q = qty[p.getString("id")] ?: 0; t += q * p.optLong("price"); n += q }
                total.text = if (n == 0) "Belum ada produk dipilih" else "$n produk  •  " + UiKit.rupiah(t)
                orderBtn.text = if (n == 0) "Pilih produk dulu" else "Pesan sekarang  •  " + UiKit.rupiah(t); orderBtn.alpha = if (n == 0) 0.5f else 1f
            }
            if (list.length() == 0) items.addView(UiKit.body(act, "Belum ada produk di toko ini.").apply { setPadding(act.dp(4), act.dp(12), 0, 0) })
            for (i in 0 until list.length()) { val p = list.getJSONObject(i); val id = p.getString("id"); val stock = p.optInt("stock", -1)
                val row = LinearLayout(act).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL; setPadding(act.dp(12), act.dp(12), act.dp(12), act.dp(12)); background = UiKit.round(act.getColor(R.color.ck_chip), 20, act) }
                val img = ImageView(act).apply { scaleType = ImageView.ScaleType.CENTER_CROP; background = UiKit.round(androidx.core.graphics.ColorUtils.setAlphaComponent(act.accent(), 30), 14, act); clipToOutline = true
                    outlineProvider = object : android.view.ViewOutlineProvider() { override fun getOutline(v: View, o: android.graphics.Outline) { o.setRoundRect(0, 0, v.width, v.height, act.dp(14).toFloat()) } } }
                if (!p.isNull("media")) act.lifecycleScope.launch { val path = withContext(Dispatchers.IO) { Net.fetchMedia(p.getString("media"), ".jpg") }; if (path != null) img.setImageBitmap(Bitmaps.load(path, 200)) }
                else img.setImageResource(R.drawable.ic_store).also { img.imageTintList = ColorStateList.valueOf(act.accent()); img.setPadding(act.dp(14), act.dp(14), act.dp(14), act.dp(14)) }
                row.addView(img, LinearLayout.LayoutParams(act.dp(64), act.dp(64)))
                val tx = LinearLayout(act).apply { orientation = LinearLayout.VERTICAL; setPadding(act.dp(12), 0, act.dp(8), 0) }
                tx.addView(TextView(act).apply { text = p.optString("name"); textSize = 15.5f; setTypeface(typeface, Typeface.BOLD); setTextColor(act.getColor(R.color.ck_text)) })
                tx.addView(TextView(act).apply { text = UiKit.rupiah(p.optLong("price")); textSize = 14f; setTextColor(act.accent()); setTypeface(typeface, Typeface.BOLD) })
                if (p.optString("descr").isNotEmpty()) tx.addView(TextView(act).apply { text = p.optString("descr"); textSize = 12.5f; setTextColor(act.getColor(R.color.ck_text2)); maxLines = 2; ellipsize = android.text.TextUtils.TruncateAt.END })
                if (stock in 0..5) tx.addView(TextView(act).apply { text = if (stock == 0) "Stok habis" else "Sisa $stock"; textSize = 12f; setTextColor(0xFFE5484D.toInt()) })
                row.addView(tx, LinearLayout.LayoutParams(0, -2, 1f))
                val num = TextView(act).apply { text = "0"; textSize = 16f; setTypeface(typeface, Typeface.BOLD); setTextColor(act.getColor(R.color.ck_text)); gravity = Gravity.CENTER }
                fun step(label: String, d: Int) = TextView(act).apply { text = label; textSize = 20f; setTypeface(typeface, Typeface.BOLD); setTextColor(act.accent()); gravity = Gravity.CENTER; background = UiKit.round(androidx.core.graphics.ColorUtils.setAlphaComponent(act.accent(), 36), 18, act)
                    setOnClickListener { val cur = qty[id] ?: 0; val max = if (stock >= 0) minOf(stock, 99) else 99; val nv = (cur + d).coerceIn(0, max); qty[id] = nv; num.text = nv.toString(); recalc() } }
                if (stock != 0) {
                    row.addView(step("−", -1), LinearLayout.LayoutParams(act.dp(34), act.dp(34))); row.addView(num, LinearLayout.LayoutParams(act.dp(30), -2)); row.addView(step("+", 1), LinearLayout.LayoutParams(act.dp(34), act.dp(34)))
                }
                items.addView(row, LinearLayout.LayoutParams(-1, -2).apply { bottomMargin = act.dp(10) })
            }
            root.addView(ScrollView(act).apply { addView(items) }, LinearLayout.LayoutParams(-1, 0, 1f))
            val bar = LinearLayout(act).apply { orientation = LinearLayout.VERTICAL; setPadding(act.dp(20), act.dp(10), act.dp(20), act.dp(18)); background = act.getDrawable(R.drawable.bg_glass_surface) }
            total.apply { textSize = 13.5f; setTextColor(act.getColor(R.color.ck_text2)); setPadding(act.dp(4), 0, 0, act.dp(8)) }
            bar.addView(total); bar.addView(orderBtn)
            root.addView(bar)
            orderBtn.setOnClickListener {
                val chosen = (0 until list.length()).map { list.getJSONObject(it) }.filter { (qty[it.getString("id")] ?: 0) > 0 }
                if (chosen.isEmpty()) { act.toast("Pilih produk dulu"); return@setOnClickListener }
                if (!shop.optBoolean("open")) { act.toast("Toko sedang tutup"); return@setOnClickListener }
                dlg.dismiss()
                UiKit.sheet(act, "Konfirmasi pesanan", "Penjual akan menerima pesananmu di obrolan dan memberi kabar lewat status pesanan.") { box, d2 ->
                    for (p in chosen) box.addView(UiKit.row(act, R.drawable.ic_store, "${qty[p.getString("id")]}x  ${p.optString("name")}", UiKit.rupiah((qty[p.getString("id")] ?: 0) * p.optLong("price"))))
                    val note = UiKit.field(act, "Catatan untuk penjual (opsional)", max = 200); box.addView(note)
                    box.addView(UiKit.primary(act, "Kirim pesanan") {
                        val arr = JSONArray(); chosen.forEach { arr.put(JSONObject().put("id", it.getString("id")).put("q", qty[it.getString("id")])) }
                        Chat.sendRich(sellerId, JSONObject().put("k", "order").put("shop", shop.optString("name")).put("items", arr).put("note", note.text.toString().trim()).toString())
                        d2.dismiss(); ChatActivity.open(act, sellerId)
                    })
                }
            }
            recalc()
            dlg.setContentView(root); dlg.show()
            dlg.behavior.state = com.google.android.material.bottomsheet.BottomSheetBehavior.STATE_EXPANDED; dlg.behavior.skipCollapsed = true
        }
    }

    /** Daftar balasan cepat milik pengguna; mengetuk satu mengisi kolom pesan. */
    fun quickReplies(act: AppCompatActivity, use: (String) -> Unit) {
        act.lifecycleScope.launch {
            val l = Net.rpc(JSONObject().put("t", "qr_list"))?.optJSONArray("list") ?: JSONArray()
            UiKit.sheet(act, "Balasan cepat", "Ketuk untuk mengisi kolom pesan.") { box, dlg ->
                if (l.length() == 0) box.addView(UiKit.body(act, "Belum ada balasan cepat. Buat di Setelan, Toko saya.").apply { setPadding(act.dp(4), 0, 0, act.dp(8)) })
                for (i in 0 until l.length()) { val r = l.getJSONObject(i); box.addView(UiKit.row(act, R.drawable.ic_chat, "/" + r.optString("shortcut"), r.optString("body").take(90)) { dlg.dismiss(); use(r.optString("body")) }) }
                box.addView(UiKit.soft(act, "Kelola balasan cepat") { dlg.dismiss(); act.startActivity(android.content.Intent(act, ShopActivity::class.java)) }, LinearLayout.LayoutParams(-1, act.dp(46)).apply { topMargin = act.dp(6) })
            }
        }
    }
}
