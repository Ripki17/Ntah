package id.my.rkadesign.rkachat

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.view.Gravity
import android.view.View
import android.widget.LinearLayout
import android.widget.TextView
import androidx.lifecycle.LifecycleOwner
import androidx.lifecycle.lifecycleScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject

/** Fitur tambahan di dalam obrolan: asisten AI, pesan terjadwal, pengingat, dan pesan hilang. Semua berbicara dengan server lewat Net.rpc. */
object Ext {
    // ---------------------------------------------------------------- AI
    /** Hasil teks, atau pesan galat. */
    suspend fun ai(kind: String, texts: List<String>, lang: String? = null, tone: String? = null): Pair<String?, String?> {
        val o = JSONObject().put("t", "ai_task").put("kind", kind).put("texts", JSONArray(texts))
        lang?.let { o.put("lang", it) }; tone?.let { o.put("tone", it) }
        val r = Net.rpc(o, 70_000) ?: return null to "Tidak tersambung ke server. Coba lagi."
        return if (r.optString("t") == "ai_task_ok") r.optString("text") to null else null to r.optString("error", "Asisten AI gagal")
    }

    val LANGS = listOf("Indonesia", "Inggris", "Jawa", "Sunda", "Arab", "Mandarin", "Jepang", "Korea", "Spanyol", "Prancis", "Jerman", "Melayu")
    val TONES = listOf("formal" to "Formal", "santai" to "Santai", "singkat" to "Singkat", "ramah" to "Ramah", "jelas" to "Lebih jelas")

    private fun nameOf(m: Msg): String = if (m.outgoing) "Saya" else (Repo.contact(m.sender)?.name ?: "Lawan bicara")
    private fun lines(chat: String, n: Int): List<String> = Repo.messages(chat).filter { it.type == Msg.TEXT && !it.deleted && !it.body.startsWith("[sys]") && CallTag.kind(it.body) == 0 }
        .takeLast(n).map { nameOf(it) + ": " + it.body.take(500) }

    /** Lembar "Asisten AI" untuk satu obrolan. [input] adalah teks yang sedang diketik; [use] mengisi kolom pesan. */
    fun showAssistant(act: androidx.appcompat.app.AppCompatActivity, chat: String, input: String, use: (String) -> Unit) {
        val ctx: Context = act
        UiKit.sheet(ctx, "Asisten AI", "Bantuan cerdas untuk obrolan ini. Teks yang dipilih dikirim ke server R,K,A CHAT untuk diproses dan tidak disimpan.") { box, dlg ->
            box.addView(UiKit.row(ctx, R.drawable.ic_sparkle, "Ringkas obrolan", "Rangkum 100 pesan terakhir menjadi poin penting") { dlg.dismiss(); summarize(act, chat) })
            box.addView(UiKit.row(ctx, R.drawable.ic_tasks, "Ambil tugas dari obrolan", "Ubah pembicaraan jadi daftar tugas bersama") { dlg.dismiss(); tasksFromChat(act, chat) })
            box.addView(UiKit.row(ctx, R.drawable.ic_reply, "Saran balasan", "Tiga pilihan balasan singkat untuk pesan terakhir") { dlg.dismiss(); suggestReplies(act, chat, use) })
            box.addView(UiKit.row(ctx, R.drawable.ic_edit, "Perbaiki tulisan", if (input.isBlank()) "Ketik pesan dulu, lalu pilih gaya bahasa" else "Ubah gaya tulisanmu: formal, santai, singkat, dan lainnya") { dlg.dismiss(); rewrite(act, input, use) })
            box.addView(Guide.row(ctx, "ai", "Cara pakai Asisten AI"))
            box.addView(UiKit.row(ctx, R.drawable.ic_translate, "Terjemahkan tulisan", if (input.isBlank()) "Ketik pesan dulu, lalu pilih bahasa" else "Terjemahkan pesan yang kamu ketik", onClick = { dlg.dismiss(); translateInput(act, input, use) }))
        }
    }

    private fun runWithProgress(act: androidx.appcompat.app.AppCompatActivity, label: String, job: suspend () -> Pair<String?, String?>, onOk: (String) -> Unit) {
        val dlg = androidx.appcompat.app.AlertDialog.Builder(act).setView(LinearLayout(act).apply {
            orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL; setPadding(act.dp(24), act.dp(22), act.dp(24), act.dp(22))
            addView(android.widget.ProgressBar(act).apply { isIndeterminate = true }, LinearLayout.LayoutParams(act.dp(32), act.dp(32)))
            addView(TextView(act).apply { text = label; textSize = 15f; setTextColor(act.getColor(R.color.ck_text)) }, LinearLayout.LayoutParams(-2, -2).apply { marginStart = act.dp(16) })
        }).setCancelable(true).show()
        val j = act.lifecycleScope.launch {
            val (ok, err) = job()
            try { dlg.dismiss() } catch (_: Exception) {}
            if (ok != null) onOk(ok) else act.toast(err ?: "Gagal")
        }
        dlg.setOnCancelListener { j.cancel() }
    }

    private fun resultSheet(act: androidx.appcompat.app.AppCompatActivity, title: String, text: String, primaryLabel: String? = null, primary: (() -> Unit)? = null) {
        UiKit.sheet(act, title) { box, dlg ->
            box.addView(TextView(act).apply {
                this.text = text; textSize = 15f; setTextColor(act.getColor(R.color.ck_text)); setLineSpacing(act.dp(3).toFloat(), 1f); setTextIsSelectable(true)
                background = UiKit.round(act.getColor(R.color.ck_chip), 18, act); setPadding(act.dp(16), act.dp(14), act.dp(16), act.dp(14))
            }, LinearLayout.LayoutParams(-1, -2).apply { bottomMargin = act.dp(14) })
            if (primaryLabel != null && primary != null) box.addView(UiKit.primary(act, primaryLabel) { dlg.dismiss(); primary() })
            box.addView(UiKit.soft(act, "Salin") { (act.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager).setPrimaryClip(ClipData.newPlainText("ai", text)); act.toast("Disalin") },
                LinearLayout.LayoutParams(-1, act.dp(46)).apply { topMargin = act.dp(8) })
        }
    }

    fun summarize(act: androidx.appcompat.app.AppCompatActivity, chat: String) {
        val l = lines(chat, 100); if (l.size < 3) { act.toast("Pesan teks terlalu sedikit untuk diringkas"); return }
        runWithProgress(act, "Meringkas ${l.size} pesan…", { ai("summarize", l) }) { resultSheet(act, "Ringkasan obrolan", it) }
    }

    fun tasksFromChat(act: androidx.appcompat.app.AppCompatActivity, chat: String) {
        val l = lines(chat, 80); if (l.size < 2) { act.toast("Pesan terlalu sedikit"); return }
        runWithProgress(act, "Mencari tugas…", { ai("tasks", l) }) { t ->
            val items = t.lines().map { it.trim().removePrefix("-").removePrefix("•").trim() }.filter { it.isNotEmpty() && !it.equals("TIDAK ADA", true) }.take(30)
            if (items.isEmpty()) act.toast("Tidak ada tugas yang ditemukan") else Rich.createTasks(act, chat, items)
        }
    }

    fun suggestReplies(act: androidx.appcompat.app.AppCompatActivity, chat: String, use: (String) -> Unit) {
        val l = lines(chat, 12); if (l.isEmpty()) { act.toast("Belum ada pesan untuk dibalas"); return }
        runWithProgress(act, "Menyusun saran…", { ai("reply", l) }) { t ->
            val opts = t.lines().map { it.trim().trim('"', '-', '•', ' ') }.filter { it.isNotEmpty() }.take(3)
            if (opts.isEmpty()) { act.toast("Tidak ada saran"); return@runWithProgress }
            UiKit.sheet(act, "Saran balasan", "Ketuk salah satu untuk mengisi kolom pesan, lalu kirim atau ubah dulu.") { box, dlg ->
                for (o in opts) box.addView(UiKit.row(act, R.drawable.ic_reply, o) { dlg.dismiss(); use(o) })
            }
        }
    }

    fun rewrite(act: androidx.appcompat.app.AppCompatActivity, input: String, use: (String) -> Unit) {
        if (input.isBlank()) { act.toast("Ketik pesannya dulu di kolom pesan"); return }
        UiKit.sheet(act, "Perbaiki tulisan", "Pilih gaya bahasa yang diinginkan.") { box, dlg ->
            for ((k, label) in TONES) box.addView(UiKit.row(act, R.drawable.ic_edit, label) {
                dlg.dismiss()
                runWithProgress(act, "Menulis ulang…", { ai("rewrite", listOf(input), tone = k) }) { out -> resultSheet(act, "Hasil: $label", out, "Pakai tulisan ini") { use(out) } }
            })
        }
    }

    fun translateInput(act: androidx.appcompat.app.AppCompatActivity, input: String, use: (String) -> Unit) {
        if (input.isBlank()) { act.toast("Ketik pesannya dulu di kolom pesan"); return }
        pickLang(act) { lang -> runWithProgress(act, "Menerjemahkan…", { ai("translate", listOf(input), lang = lang) }) { out -> resultSheet(act, "Terjemahan ($lang)", out, "Pakai terjemahan ini") { use(out) } } }
    }

    fun translateMessage(act: androidx.appcompat.app.AppCompatActivity, text: String) {
        pickLang(act, "Terjemahkan ke") { lang -> runWithProgress(act, "Menerjemahkan…", { ai("translate", listOf(text), lang = lang) }) { out -> resultSheet(act, "Terjemahan ($lang)", out) } }
    }

    private fun pickLang(act: androidx.appcompat.app.AppCompatActivity, title: String = "Pilih bahasa", onPick: (String) -> Unit) {
        UiKit.sheet(act, title) { box, dlg ->
            val grid = LinearLayout(act).apply { orientation = LinearLayout.VERTICAL }
            LANGS.chunked(2).forEach { pair ->
                val r = LinearLayout(act).apply { orientation = LinearLayout.HORIZONTAL }
                pair.forEachIndexed { i, l -> r.addView(UiKit.soft(act, l) { dlg.dismiss(); onPick(l) }, LinearLayout.LayoutParams(0, act.dp(46), 1f).apply { if (i == 0) marginEnd = act.dp(6) else marginStart = act.dp(6) }) }
                grid.addView(r, LinearLayout.LayoutParams(-1, -2).apply { bottomMargin = act.dp(8) })
            }
            box.addView(grid)
        }
    }

    // ---------------------------------------------------------------- terjadwal
    private fun quickTimes(): List<Pair<String, Long>> {
        val c = java.util.Calendar.getInstance(); val now = System.currentTimeMillis()
        fun at(addDays: Int, h: Int, m: Int = 0) = java.util.Calendar.getInstance().apply { add(java.util.Calendar.DAY_OF_YEAR, addDays); set(java.util.Calendar.HOUR_OF_DAY, h); set(java.util.Calendar.MINUTE, m); set(java.util.Calendar.SECOND, 0); set(java.util.Calendar.MILLISECOND, 0) }.timeInMillis
        val out = ArrayList<Pair<String, Long>>()
        out.add("1 jam lagi" to now + 3600_000)
        if (c.get(java.util.Calendar.HOUR_OF_DAY) < 19) out.add("Nanti malam, 19.00" to at(0, 19))
        out.add("Besok pagi, 08.00" to at(1, 8))
        out.add("Besok siang, 12.00" to at(1, 12))
        return out
    }

    /** Menjadwalkan pesan teks (atau pesan kaya bila [k] = 7) ke obrolan [chat]. */
    fun scheduleSheet(act: androidx.appcompat.app.AppCompatActivity, chat: String, body: String, k: Int = 0, ch: String? = null, onDone: () -> Unit = {}) {
        fun go(at: Long, recurrence: JSONObject? = null) = act.lifecycleScope.launch {
            val g = Repo.contact(chat)?.isGroup == true
            val o = JSONObject().put("t", "sched_add").put("k", k).put("body", body).put("at", at)
            if (recurrence != null) o.put("recurrence", recurrence)
            if (ch != null) o.put("ch", ch) else o.put("to", chat).put("g", g)
            val r = Net.rpc(o)
            if (r?.optString("t") == "sched_add_ok") { act.toast(if (recurrence == null) "Dijadwalkan: ${UiKit.fmtWhen(at)}" else "Pengulangan dijadwalkan: ${UiKit.fmtWhen(at)}"); onDone() } else act.toast(r?.optString("error") ?: "Tidak tersambung ke server")
        }
        fun recurring() {
            val box = LinearLayout(act).apply { orientation = LinearLayout.VERTICAL; setPadding(act.dp(20), act.dp(8), act.dp(20), act.dp(4)) }
            val frequency = android.widget.Spinner(act).apply { adapter = android.widget.ArrayAdapter(act, android.R.layout.simple_spinner_dropdown_item, listOf("daily", "weekly", "monthly")) }
            val interval = android.widget.EditText(act).apply { hint = "Interval (1–12)"; inputType = android.text.InputType.TYPE_CLASS_NUMBER; setText("1") }
            val occurrences = android.widget.EditText(act).apply { hint = "Jumlah pengiriman (2–100)"; inputType = android.text.InputType.TYPE_CLASS_NUMBER; setText("5") }
            box.addView(TextView(act).apply { text = "Frekuensi" }); box.addView(frequency)
            box.addView(TextView(act).apply { text = "Setiap berapa interval?" }); box.addView(interval)
            box.addView(TextView(act).apply { text = "Jumlah total pengiriman" }); box.addView(occurrences)
            androidx.appcompat.app.AlertDialog.Builder(act).setTitle("Pesan berulang").setView(box)
                .setPositiveButton("Pilih waktu mulai") { _, _ ->
                    val every = interval.text.toString().toIntOrNull()?.coerceIn(1, 12) ?: 1
                    val count = occurrences.text.toString().toIntOrNull()?.coerceIn(2, 100) ?: 5
                    val rule = JSONObject().put("frequency", frequency.selectedItem.toString()).put("interval", every).put("occurrences", count)
                    UiKit.pickDateTime(act, 60_000, "Pengiriman pertama") { at -> go(at, rule) }
                }.setNegativeButton("Batal", null).show()
        }
        UiKit.sheet(act, "Jadwalkan pesan", "Dikirim otomatis oleh server pada waktu yang dipilih, meski ponselmu mati.") { box, dlg ->
            if (k == 0) box.addView(TextView(act).apply { text = body.take(160); textSize = 14.5f; setTextColor(act.getColor(R.color.ck_text)); background = UiKit.round(act.getColor(R.color.ck_chip), 16, act); setPadding(act.dp(14), act.dp(12), act.dp(14), act.dp(12)); maxLines = 3; ellipsize = android.text.TextUtils.TruncateAt.END }, LinearLayout.LayoutParams(-1, -2).apply { bottomMargin = act.dp(12) })
            for ((label, at) in quickTimes()) box.addView(UiKit.row(act, R.drawable.ic_clock, label, UiKit.fmtWhen(at)) { dlg.dismiss(); go(at) })
            box.addView(UiKit.row(act, R.drawable.ic_event, "Pilih tanggal dan jam", "Atur sendiri waktunya", trailing = UiKit.chevron(act)) { dlg.dismiss(); UiKit.pickDateTime(act, 60_000, "Kirim pada") { at -> go(at) } })
            box.addView(UiKit.row(act, R.drawable.ic_repeat, "Jadwalkan berulang", "Harian, mingguan, atau bulanan", trailing = UiKit.chevron(act)) { dlg.dismiss(); recurring() })
        }
    }

    /** Daftar pesan terjadwal dan pengingat milik pengguna, dengan tombol hapus. */
    fun showScheduled(act: androidx.appcompat.app.AppCompatActivity) {
        act.lifecycleScope.launch {
            val s = Net.rpc(JSONObject().put("t", "sched_list"))?.optJSONArray("list") ?: JSONArray()
            val r = Net.rpc(JSONObject().put("t", "remind_list"))?.optJSONArray("list") ?: JSONArray()
            UiKit.sheet(act, "Terjadwal dan pengingat") { box, dlg ->
                if (s.length() == 0 && r.length() == 0) box.addView(UiKit.body(act, "Belum ada pesan terjadwal atau pengingat.\n\nTekan lama tombol kirim untuk menjadwalkan pesan, atau pilih pesan lalu \"Ingatkan saya\".").apply { setPadding(act.dp(4), act.dp(8), act.dp(4), act.dp(8)) })
                if (s.length() > 0) box.addView(UiKit.section(act, "Pesan terjadwal"))
                for (i in 0 until s.length()) {
                    val o = s.getJSONObject(i); val to = o.optString("to"); val name = if (o.optString("ch").isNotEmpty()) "Saluran" else (Repo.contact(to)?.name ?: to)
                    box.addView(UiKit.row(act, R.drawable.ic_send, "$name: " + o.optString("body").take(60), UiKit.fmtWhen(o.getLong("at")), trailing = UiKit.chevron(act).also { it.setImageResource(R.drawable.ic_delete) }) {
                        androidx.appcompat.app.AlertDialog.Builder(act).setMessage("Batalkan pesan terjadwal ini?").setNegativeButton("Tidak", null).setPositiveButton("Batalkan") { _, _ -> act.lifecycleScope.launch { Net.rpc(JSONObject().put("t", "sched_del").put("id", o.getString("id"))); dlg.dismiss(); showScheduled(act) } }.show()
                    })
                }
                if (r.length() > 0) box.addView(UiKit.section(act, "Pengingat"))
                for (i in 0 until r.length()) {
                    val o = r.getJSONObject(i)
                    box.addView(UiKit.row(act, R.drawable.ic_bell, o.optString("text").take(70), UiKit.fmtWhen(o.getLong("at")), trailing = UiKit.chevron(act).also { it.setImageResource(R.drawable.ic_delete) }) {
                        androidx.appcompat.app.AlertDialog.Builder(act).setMessage("Hapus pengingat ini?").setNegativeButton("Tidak", null).setPositiveButton("Hapus") { _, _ -> act.lifecycleScope.launch { Net.rpc(JSONObject().put("t", "remind_del").put("id", o.getString("id"))); dlg.dismiss(); showScheduled(act) } }.show()
                    })
                }
            }
        }
    }

    // ---------------------------------------------------------------- pengingat
    fun remindSheet(act: androidx.appcompat.app.AppCompatActivity, text: String) {
        fun go(at: Long) = act.lifecycleScope.launch {
            val r = Net.rpc(JSONObject().put("t", "remind_add").put("text", text.take(280)).put("at", at))
            if (r?.optString("t") == "remind_add_ok") act.toast("Akan diingatkan: " + UiKit.fmtWhen(at)) else act.toast(r?.optString("error") ?: "Tidak tersambung ke server")
        }
        UiKit.sheet(act, "Ingatkan saya", "Pengingat dikirim oleh Asisten R,K,A CHAT sebagai notifikasi.") { box, dlg ->
            box.addView(TextView(act).apply { this.text = text.take(160); textSize = 14.5f; setTextColor(act.getColor(R.color.ck_text)); background = UiKit.round(act.getColor(R.color.ck_chip), 16, act); setPadding(act.dp(14), act.dp(12), act.dp(14), act.dp(12)); maxLines = 3; ellipsize = android.text.TextUtils.TruncateAt.END }, LinearLayout.LayoutParams(-1, -2).apply { bottomMargin = act.dp(12) })
            for ((label, at) in quickTimes()) box.addView(UiKit.row(act, R.drawable.ic_bell, label, UiKit.fmtWhen(at)) { dlg.dismiss(); go(at) })
            box.addView(UiKit.row(act, R.drawable.ic_event, "Pilih tanggal dan jam", "Atur sendiri waktunya", trailing = UiKit.chevron(act)) { dlg.dismiss(); UiKit.pickDateTime(act, 30_000, "Ingatkan pada") { at -> go(at) } })
        }
    }

    // ---------------------------------------------------------------- pesan hilang
    fun timerLabel(sec: Int) = when (sec) { 0 -> "Mati"; 3600 -> "1 jam"; 86400 -> "24 jam"; 604800 -> "7 hari"; 2592000 -> "30 hari"; else -> "$sec detik" }

    fun timerSheet(act: androidx.appcompat.app.AppCompatActivity, chat: String) {
        val cur = Prefs.timerOf(chat)
        UiKit.sheet(act, "Pesan hilang", "Pesan baru di obrolan ini terhapus sendiri dari semua perangkat setelah waktu yang dipilih. Pesan lama tidak berubah.") { box, dlg ->
            for (sec in listOf(0, 3600, 86400, 604800, 2592000)) box.addView(UiKit.row(act, R.drawable.ic_timer, timerLabel(sec), if (sec == cur) "Dipilih saat ini" else "",
                trailing = if (sec == cur) android.widget.ImageView(act).apply { setImageResource(R.drawable.ic_check_circle); imageTintList = android.content.res.ColorStateList.valueOf(act.accent()); layoutParams = LinearLayout.LayoutParams(act.dp(22), act.dp(22)) } else null) {
                dlg.dismiss()
                act.lifecycleScope.launch {
                    try {
                        Net.apiRequest("/conversations/${java.net.URLEncoder.encode(chat, "UTF-8")}/settings", "PATCH", JSONObject().put("disappearingSeconds", sec))
                        Prefs.timers = Prefs.timers + (chat to sec)
                        act.toast(if (sec == 0) "Pesan hilang dimatikan" else "Pesan baru hilang setelah ${timerLabel(sec)}")
                    } catch (error: Exception) { act.toast(error.message ?: "Pengaturan pesan hilang gagal disimpan") }
                }
            })
        }
    }
}
