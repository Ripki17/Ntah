package id.my.rkadesign.rkachat

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.res.ColorStateList
import android.graphics.Typeface
import android.view.Gravity
import android.view.View
import android.widget.ImageButton
import android.widget.LinearLayout
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import androidx.lifecycle.lifecycleScope
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject

/** Halaman "Bot saya": buat, atur, pairing, dan hapus bot native R,K,A CHAT. */
class BotsActivity : PageActivity() {
    override fun pageTitle() = "Bot saya"
    private var list: JSONArray? = null
    private var loading = true

    override fun headerAction(): View = ImageButton(this).apply {
        setImageResource(R.drawable.ic_add); setBackgroundResource(0); imageTintList = ColorStateList.valueOf(accent())
        background = UiKit.round(androidx.core.graphics.ColorUtils.setAlphaComponent(accent(), 36), 22, this@BotsActivity); setOnClickListener { createSheet() }
        layoutParams = LinearLayout.LayoutParams(dp(44), dp(44))
    }

    override fun onResume() { super.onResume(); load() }

    private fun load() = lifecycleScope.launch {
        val r = Net.rpc(JSONObject().put("t", "bot_list")); loading = false
        list = r?.optJSONArray("list"); refresh()
        if (r == null) toast("Belum tersambung ke server")
    }

    override fun build(box: LinearLayout) {
        box.addView(UiKit.row(this, R.drawable.ic_bot, "Deploy bot native", "Pair HAWIYA dari Pterodactyl menggunakan kode sekali pakai R,K,A CHAT", trailing = UiKit.chevron(this).also { it.setImageResource(R.drawable.ic_copy) }) {
            clip("npm start  # RKA HAWIYA native runtime di Pterodactyl"); toast("Info startup RKA disalin")
        })
        box.addView(Guide.row(this, "bot-buat", "Tutorial lengkap membuat bot"))
        box.addView(Guide.row(this, "bot-server", "Menjalankan bot di server sendiri"))
        box.addView(UiKit.section(this, "Bot kamu"))
        val l = list
        when {
            loading -> box.addView(UiKit.body(this, "Memuat…").apply { setPadding(dp(4), dp(8), 0, 0) })
            l == null || l.length() == 0 -> {
                box.addView(UiKit.body(this, "Belum ada bot. Ketuk + untuk membuat identitas bot native. Setelah itu buat kode pairing untuk menghubungkan runtime HAWIYA di Pterodactyl.").apply { setPadding(dp(4), dp(6), dp(4), dp(14)) })
                box.addView(UiKit.primary(this, "Buat bot") { createSheet() })
            }
            else -> for (i in 0 until l.length()) { val b = l.getJSONObject(i)
                box.addView(UiKit.row(this, R.drawable.ic_bot, b.optString("name"), b.optString("id") + (if (b.optBoolean("pub")) "  •  publik" else "  •  tersembunyi"), trailing = UiKit.chevron(this)) { manage(b) })
            }
        }
        box.addView(UiKit.section(this, "Kemampuan"))
        box.addView(UiKit.body(this, "Bot native R,K,A CHAT dapat merespons pesan pribadi yang dikirim pengguna ke bot. Runtime HAWIYA berjalan di Pterodactyl, menggunakan Rich Message RKA, tanpa akun atau transport WhatsApp.").apply { setPadding(dp(4), 0, dp(4), 0) })
    }

    private fun clip(t: String) { (getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager).setPrimaryClip(ClipData.newPlainText("bot", t)) }

    private fun createSheet() {
        UiKit.sheet(this, "Buat bot", "ID bot harus diakhiri _bot dan tidak bisa diganti setelah dibuat.") { box, dlg ->
            val name = UiKit.field(this, "Nama bot", max = 40); box.addView(name)
            val id = UiKit.field(this, "ID bot, mis. cuaca_bot", max = 32); box.addView(id)
            val about = UiKit.field(this, "Deskripsi singkat (opsional)", max = 140); box.addView(about)
            box.addView(UiKit.primary(this, "Buat bot") {
                lifecycleScope.launch {
                    val r = Net.rpc(JSONObject().put("t", "bot_create").put("name", name.text.toString().trim()).put("username", id.text.toString().trim().lowercase()).put("about", about.text.toString().trim()))
                    if (r?.optString("t") == "bot_create_ok") {
                        dlg.dismiss()
                        val botId = r.getJSONObject("bot").getString("id")
                        lifecycleScope.launch {
                            val pairing = Net.rpc(JSONObject().put("t", "bot_pair_code").put("id", botId))
                            if (pairing?.optString("t") == "bot_pair_code_ok") pairCodeSheet(botId, pairing.getString("code"))
                            else toast(pairing?.optString("error") ?: "Bot dibuat, tetapi kode pairing belum berhasil dibuat. Buka menu bot untuk mencoba lagi.")
                            load()
                        }
                    } else toast(r?.optString("error") ?: "Belum tersambung ke server")
                }
            })
        }
    }

    private fun pairCodeSheet(id: String, code: String) {
        UiKit.sheet(this, "Kode pairing HAWIYA", "Tempel kode ini langsung ke console Pterodactyl saat HAWIYA meminta kode pairing. Kode hanya bisa dipakai sekali dan berlaku 10 menit.") { box, _ ->
            box.addView(UiKit.section(this, "ID bot: $id"))
            box.addView(TextView(this).apply {
                text = code
                textSize = 26f
                letterSpacing = 0.18f
                typeface = Typeface.MONOSPACE
                gravity = Gravity.CENTER
                setTextColor(getColor(R.color.ck_text))
                background = UiKit.round(getColor(R.color.ck_chip), 14, this@BotsActivity)
                setPadding(dp(16), dp(20), dp(16), dp(20))
                setTextIsSelectable(true)
            })
            box.addView(UiKit.primary(this, "Salin kode pairing") { clip(code); toast("Kode pairing disalin") }, LinearLayout.LayoutParams(-1, dp(52)).apply { topMargin = dp(14) })
            box.addView(UiKit.body(this, "Penting: jangan kirim kode ini ke chat atau orang lain. Tempel kode ke console Pterodactyl saat diminta. Setelah pairing berhasil, token tersimpan terenkripsi di volume server dan tidak perlu memasukkan kode lagi saat restart.").apply { setPadding(dp(4), dp(10), dp(4), 0) })
        }
    }

    private fun manage(b: JSONObject) {
        val id = b.getString("id")
        UiKit.sheet(this, b.optString("name"), id) { box, dlg ->
            box.addView(UiKit.row(this, R.drawable.ic_copy, "Salin ID bot", id) { dlg.dismiss(); clip(id); toast("ID disalin") })
            box.addView(UiKit.row(this, R.drawable.ic_link, "Pair ke Pterodactyl", "Pair akun bot RKA ke runtime HAWIYA di Pterodactyl") {
                lifecycleScope.launch {
                    val r = Net.rpc(JSONObject().put("t", "bot_pair_code").put("id", id))
                    if (r?.optString("t") == "bot_pair_code_ok") { dlg.dismiss(); pairCodeSheet(id, r.getString("code")) }
                    else toast(r?.optString("error") ?: "Gagal membuat kode pairing")
                }
            })
            box.addView(UiKit.row(this, R.drawable.ic_chat, "Buka obrolan dengan bot", "Coba bot langsung") { dlg.dismiss(); Net.lookup(id); openChatSoon(id) })
            box.addView(UiKit.row(this, R.drawable.ic_edit, "Ubah nama dan deskripsi", b.optString("about")) { dlg.dismiss(); editSheet(b) })
            box.addView(UiKit.row(this, R.drawable.ic_text, "Daftar perintah", "Tampil sebagai bantuan di profil bot") { dlg.dismiss(); cmdsSheet(b) })
            box.addView(UiKit.row(this, R.drawable.ic_eye, "Tampil di Jelajahi bot", if (b.optBoolean("pub")) "Pengguna bisa menemukan bot ini" else "Hanya bisa dibuka lewat ID", trailing = switchView(b.optBoolean("pub")) { on ->
                lifecycleScope.launch { Net.rpc(JSONObject().put("t", "bot_edit").put("id", id).put("pub", on)); load() }
            }))
            box.addView(UiKit.row(this, R.drawable.ic_lock, "Buat ulang kode pairing", "Kode lama akan diganti; runtime aktif tetap tersambung", tint = 0xFFF59E0B.toInt()) {
                lifecycleScope.launch {
                    val r = Net.rpc(JSONObject().put("t", "bot_pair_code").put("id", id))
                    if (r?.optString("t") == "bot_pair_code_ok") { dlg.dismiss(); pairCodeSheet(id, r.getString("code")) }
                    else toast(r?.optString("error") ?: "Gagal membuat kode pairing")
                }
            })
            box.addView(UiKit.row(this, R.drawable.ic_delete, "Hapus bot", "Bot dan percakapannya dihapus permanen", tint = 0xFFE5484D.toInt()) {
                dlg.dismiss()
                MaterialAlertDialogBuilder(this).setTitle("Hapus bot?").setMessage("$id akan dihapus permanen dan tidak bisa dikembalikan.").setNegativeButton("Batal", null).setPositiveButton("Hapus") { _, _ ->
                    lifecycleScope.launch { val r = Net.rpc(JSONObject().put("t", "bot_delete").put("id", id)); if (r?.optString("t") == "bot_delete_ok") { toast("Bot dihapus"); load() } else toast(r?.optString("error") ?: "Gagal") }
                }.show()
            })
        }
    }

    private fun openChatSoon(id: String) = lifecycleScope.launch { repeat(20) { if (Repo.contact(id) != null) { ChatActivity.open(this@BotsActivity, id); return@launch }; delay(150) }; toast("Gagal membuka bot") }

    private fun editSheet(b: JSONObject) {
        UiKit.sheet(this, "Profil bot") { box, dlg ->
            val name = UiKit.field(this, "Nama bot", b.optString("name"), max = 40); box.addView(name)
            val about = UiKit.field(this, "Deskripsi", b.optString("about"), multi = true, max = 140); box.addView(about)
            box.addView(UiKit.primary(this, "Simpan") {
                lifecycleScope.launch { val r = Net.rpc(JSONObject().put("t", "bot_edit").put("id", b.getString("id")).put("name", name.text.toString().trim()).put("about", about.text.toString().trim()))
                    if (r?.optString("t") == "bot_edit_ok") { dlg.dismiss(); load() } else toast(r?.optString("error") ?: "Gagal") }
            })
        }
    }

    private fun cmdsSheet(b: JSONObject) {
        val cur = b.optJSONArray("cmds") ?: JSONArray()
        val text = (0 until cur.length()).joinToString("\n") { val o = cur.getJSONObject(it); o.optString("c") + " - " + o.optString("d") }
        UiKit.sheet(this, "Daftar perintah", "Satu perintah per baris, format: perintah - penjelasan. Contoh: cuaca - Lihat cuaca kota") { box, dlg ->
            val f = UiKit.field(this, "start - Mulai bot\nmenu - Buka menu", text, multi = true); f.minLines = 6; box.addView(f)
            box.addView(UiKit.primary(this, "Simpan") {
                val arr = JSONArray(); f.text.toString().lines().map { it.trim() }.filter { it.isNotEmpty() }.forEach { ln -> val p = ln.split(" - ", limit = 2); arr.put(JSONObject().put("c", p[0].trim().removePrefix("/")).put("d", p.getOrElse(1) { "" }.trim())) }
                lifecycleScope.launch { val r = Net.rpc(JSONObject().put("t", "bot_edit").put("id", b.getString("id")).put("cmds", arr)); if (r?.optString("t") == "bot_edit_ok") { dlg.dismiss(); load(); toast("Perintah disimpan") } else toast(r?.optString("error") ?: "Gagal") }
            })
        }
    }
}

object BotTools {
    /** Direktori bot publik: cari, lalu ketuk untuk membuka percakapan. */
    fun directory(act: AppCompatActivity) {
        UiKit.sheet(act, "Jelajahi bot", "Bot buatan pengguna R,K,A CHAT. Bot hanya melihat pesan yang kamu kirim kepadanya.") { box, dlg ->
            val q = UiKit.field(act, "Cari bot"); box.addView(q)
            val results = LinearLayout(act).apply { orientation = LinearLayout.VERTICAL }; box.addView(results)
            var job: kotlinx.coroutines.Job? = null
            fun load() {
                job?.cancel()
                job = act.lifecycleScope.launch {
                    delay(250)
                    val r = Net.rpc(JSONObject().put("t", "bot_dir").put("q", q.text.toString().trim()))
                    results.removeAllViews()
                    val l = r?.optJSONArray("list")
                    if (l == null || l.length() == 0) { results.addView(UiKit.body(act, if (r == null) "Belum tersambung ke server" else "Belum ada bot yang cocok.").apply { setPadding(act.dp(4), act.dp(8), 0, 0) }); return@launch }
                    for (i in 0 until l.length()) { val b = l.getJSONObject(i)
                        results.addView(UiKit.row(act, R.drawable.ic_bot, b.optString("name"), b.optString("about").ifEmpty { b.optString("id") } + "  •  ${b.optInt("users")} pengguna", trailing = UiKit.chevron(act)) {
                            dlg.dismiss(); Net.lookup(b.getString("id"))
                            act.lifecycleScope.launch { repeat(20) { if (Repo.contact(b.getString("id")) != null) { ChatActivity.open(act, b.getString("id")); return@launch }; delay(150) } }
                        })
                    }
                }
            }
            q.addTextChangedListener(object : android.text.TextWatcher { override fun afterTextChanged(s: android.text.Editable?) { load() }; override fun beforeTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) {}; override fun onTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) {} })
            load()
        }
    }
}
