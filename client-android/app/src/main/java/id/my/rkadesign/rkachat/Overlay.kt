package id.my.rkadesign.rkachat

import android.app.Activity
import androidx.appcompat.app.AlertDialog
import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.launch
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/** Dialog global dari server: pemberitahuan, pembaruan aplikasi, maintenance, dan pemblokiran akun. */
object Overlay {
    class Spec(
        val key: String, val title: String, val body: String, val btn: String, val url: String,
        val cancelable: () -> Boolean, val closeApp: Boolean = false, val ackId: String? = null, val sha256: String? = null
    )

    val queue = MutableStateFlow<List<Spec>>(emptyList())
    @Volatile var verTitle = "Akun Resmi Terverifikasi"
    @Volatile var verBody = "Centang emas menandakan akun, grup, atau saluran ini resmi dikelola oleh organisasi R,K,A CHAT (R,K,A COMPANY)."
    @Volatile var features: Map<String, Boolean> = emptyMap()
    @Volatile var limits: Map<String, Boolean> = emptyMap()

    private val fmt = SimpleDateFormat("d MMM yyyy HH:mm", Locale("id", "ID"))
    private fun at(ts: Long) = fmt.format(Date(ts))

    fun showVerified(act: Activity, note: String = "") {
        val d = act.resources.displayMetrics.density
        val col = android.widget.LinearLayout(act).apply { orientation = android.widget.LinearLayout.VERTICAL; gravity = android.view.Gravity.CENTER_HORIZONTAL; setPadding((24 * d).toInt(), (24 * d).toInt(), (24 * d).toInt(), (8 * d).toInt()) }
        col.addView(android.widget.TextView(act).apply { text = verTitle; textSize = 19f; setTypeface(typeface, android.graphics.Typeface.BOLD); setTextColor(act.getColor(R.color.ck_text)); gravity = android.view.Gravity.CENTER; setPadding(0, (8 * d).toInt(), 0, (10 * d).toInt()); setCompoundDrawablesRelativeWithIntrinsicBounds(null, GlowSealDrawable(act, (72 * d).toInt()).also { it.setBounds(0, 0, (72 * d).toInt(), (72 * d).toInt()) }, null, null); compoundDrawablePadding = (10 * d).toInt() })
        col.addView(android.widget.TextView(act).apply { text = verBody + (if (note.isNotBlank()) "\n\n" + note else ""); textSize = 14.5f; setTextColor(act.getColor(R.color.ck_text2)); gravity = android.view.Gravity.CENTER; setLineSpacing(3 * d, 1f) })
        col.getChildAt(0).let { tv -> if (tv is android.widget.TextView) Glow.register(tv) }
        com.google.android.material.dialog.MaterialAlertDialogBuilder(act).setView(col).setPositiveButton("Mengerti", null).show()
    }

    fun versionCode(c: Context): Long = try { c.packageManager.getPackageInfo(c.packageName, 0).longVersionCode } catch (_: Exception) { 0 }

    fun put(s: Spec) { queue.value = queue.value.filter { it.key != s.key } + s }
    fun remove(key: String) { if (queue.value.any { it.key == key }) queue.value = queue.value.filter { it.key != key } }

    /** Pesan `config` dari server: maintenance, kebijakan pembaruan, saklar fitur. */
    private var notifiedUpdate = 0L
    fun onConfig(c: Context, o: JSONObject) {
        o.optJSONObject("verInfo")?.let { v -> verTitle = v.optString("title", verTitle); verBody = v.optString("body", verBody) }
        o.optJSONObject("features")?.let { f -> features = f.keys().asSequence().associateWith { f.optBoolean(it, true) } }
        o.optJSONObject("limits")?.let { f -> limits = f.keys().asSequence().associateWith { f.optBoolean(it, true) } }
        onMaintenance(o.optJSONObject("maint"))
        val u = o.optJSONObject("update")
        val cur = versionCode(c); val latest = u?.optLong("latest") ?: 0; val min = u?.optLong("min") ?: 0; val deadline = u?.optLong("deadline") ?: 0
        if (u == null || (latest <= cur && min <= cur)) { remove("update"); return }
        val name = u.optString("latest_name").ifEmpty { "terbaru" }
        val notes = u.optString("notes")
        val mandatory = { min > cur || (deadline > 0 && System.currentTimeMillis() >= deadline) }
        val extra = when {
            min > cur -> "\n\nPembaruan ini wajib agar R,K,A CHAT dapat dipakai."
            deadline > 0 && System.currentTimeMillis() < deadline -> "\n\nBatas pembaruan: ${at(deadline)}. Setelah itu pembaruan menjadi wajib."
            deadline > 0 -> "\n\nBatas waktu pembaruan sudah lewat. Pembaruan wajib."
            else -> ""
        }
        if (!AppState.foreground && notifiedUpdate != maxOf(latest, min)) { notifiedUpdate = maxOf(latest, min); showSystem(c, "Pembaruan R,K,A CHAT $name", if (notes.isNotEmpty()) notes else "Versi baru tersedia. Buka R,K,A CHAT untuk memperbarui.", 7001) }
        val sha256 = u.optString("sha256").trim().lowercase().takeIf { it.matches(Regex("[a-f0-9]{64}")) }
        put(Spec("update", "Pembaruan R,K,A CHAT $name", (if (notes.isNotEmpty()) notes else "Versi baru tersedia dengan perbaikan dan fitur baru.") + extra + (if (sha256 == null) "\n\nCatatan: paket belum memiliki checksum SHA-256 yang dikonfigurasi." else ""), "Perbarui sekarang", u.optString("url"), { !mandatory() }, sha256 = sha256))
    }

    fun onMaintenance(m: JSONObject?) {
        if (m == null || !m.optBoolean("on")) { remove("maint"); return }
        val eta = m.optLong("eta")
        put(Spec("maint", "R,K,A CHAT sedang dirawat", m.optString("message").ifEmpty { "Silakan coba lagi nanti." } + (if (eta > System.currentTimeMillis()) "\n\nPerkiraan selesai: ${at(eta)}" else ""), "Tutup aplikasi", "", { false }, closeApp = true))
    }

    fun onNotice(c: Context, n: JSONObject) {
        val id = n.optString("id"); val deadline = n.optLong("deadline"); val force = n.optString("kind") == "force"
        val btn = n.optString("btn").ifEmpty { if (n.optString("url").isNotEmpty()) "Buka" else "Mengerti" }
        val extra = if (deadline > 0) (if (System.currentTimeMillis() < deadline) "\n\nBatas waktu: ${at(deadline)}. Setelah itu pemberitahuan ini wajib dibaca." else "") else ""
        put(Spec("n$id", n.optString("title"), n.optString("body") + extra, btn, n.optString("url"), { !(force || (deadline > 0 && System.currentTimeMillis() >= deadline)) }, ackId = id))
        if (!AppState.foreground) showSystem(c, n.optString("title"), n.optString("body"), id.hashCode())
    }

    fun onBanned(o: JSONObject) {
        val until = o.optLong("until"); val reason = o.optString("reason")
        put(Spec("banned", if (until > 0) "Akun dibatasi sementara" else "Akun diblokir", (if (reason.isNotEmpty()) "Alasan: $reason\n\n" else "") + (if (until > 0) "Pembatasan berakhir pada ${at(until)}." else "Akun ini diblokir secara permanen. Hubungi kanal bantuan pada website resmi R,K,A CHAT bila menurutmu ini keliru."), "Tutup aplikasi", "", { false }, closeApp = true))
    }

    private fun showSystem(c: Context, title: String, body: String, id: Int) {
        if (!Notif.canNotify(c)) return
        val open = android.app.PendingIntent.getActivity(c, id, Intent(c, SplashActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), android.app.PendingIntent.FLAG_IMMUTABLE or android.app.PendingIntent.FLAG_UPDATE_CURRENT)
        val n = NotificationCompat.Builder(c, Notif.CH_MSG).setSmallIcon(R.drawable.ic_chat).setColor(0xFF128C7E.toInt()).setContentTitle(title).setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body)).setContentIntent(open).setAutoCancel(true).setPriority(NotificationCompat.PRIORITY_HIGH).build()
        try { NotificationManagerCompat.from(c).notify(id, n) } catch (_: SecurityException) {}
    }

    // ---- tampilan dialog (dipanggil BaseActivity) ----
    private var shown: AlertDialog? = null
    private var shownKey: String? = null
    private var shownAct: Activity? = null

    fun render(act: Activity, list: List<Spec>) {
        val top = list.firstOrNull { !it.cancelable() } ?: list.firstOrNull()
        if (top == null) { try { shown?.dismiss() } catch (_: Exception) {}; shown = null; shownKey = null; shownAct = null; return }
        // dialog milik activity lain (mis. layar pembuka yang sudah ditutup) tidak dianggap tampil: tampilkan lagi di activity ini
        if (shownKey == top.key && shown?.isShowing == true && shownAct === act && !act.isFinishing) return
        try { shown?.dismiss() } catch (_: Exception) {}
        shown = null; shownKey = null; shownAct = null
        if (act.isFinishing || act.isDestroyed) return
        val cancelable = top.cancelable()
        val d0 = act.resources.displayMetrics.density
        fun dp(v: Int) = (v * d0).toInt()
        val (icon, tone) = when {
            top.key == "maint" -> R.drawable.ic_clock to 0xFFF59E0B.toInt()
            top.key == "update" -> R.drawable.ic_download to 0xFF10B981.toInt()
            top.key == "banned" -> R.drawable.ic_block to 0xFFEF4444.toInt()
            else -> R.drawable.ic_bell to 0xFF128C7E.toInt()
        }
        val card = android.widget.LinearLayout(act).apply { orientation = android.widget.LinearLayout.VERTICAL; gravity = android.view.Gravity.CENTER_HORIZONTAL; setPadding(dp(24), dp(28), dp(24), dp(20)) }
        card.addView(android.widget.ImageView(act).apply {
            setImageResource(icon); imageTintList = android.content.res.ColorStateList.valueOf(android.graphics.Color.WHITE); setPadding(dp(18), dp(18), dp(18), dp(18))
            background = android.graphics.drawable.GradientDrawable(android.graphics.drawable.GradientDrawable.Orientation.TL_BR, intArrayOf(tone, androidx.core.graphics.ColorUtils.blendARGB(tone, 0xFF000000.toInt(), 0.25f))).apply { shape = android.graphics.drawable.GradientDrawable.OVAL }
            elevation = dp(6).toFloat()
        }, android.widget.LinearLayout.LayoutParams(dp(72), dp(72)))
        card.addView(android.widget.TextView(act).apply { text = top.title; textSize = 20f; setTypeface(typeface, android.graphics.Typeface.BOLD); setTextColor(act.getColor(R.color.ck_text)); gravity = android.view.Gravity.CENTER; setPadding(0, dp(16), 0, dp(8)) })
        val bodyTv = android.widget.TextView(act).apply { text = top.body; textSize = 14.5f; setTextColor(act.getColor(R.color.ck_text2)); gravity = android.view.Gravity.CENTER; setLineSpacing(dp(3).toFloat(), 1f); setPadding(0, 0, 0, dp(18)) }
        card.addView(android.widget.ScrollView(act).apply { addView(bodyTv) }, android.widget.LinearLayout.LayoutParams(-1, -2))
        val primary = android.widget.TextView(act).apply {
            text = top.btn; textSize = 15.5f; setTypeface(typeface, android.graphics.Typeface.BOLD); setTextColor(android.graphics.Color.WHITE); gravity = android.view.Gravity.CENTER
            background = android.graphics.drawable.GradientDrawable().apply { cornerRadius = dp(26).toFloat(); setColor(tone) }
        }
        card.addView(primary, android.widget.LinearLayout.LayoutParams(-1, dp(52)))
        val inApp = top.key == "update" && top.url.contains(".apk")
        val prog = android.widget.ProgressBar(act, null, android.R.attr.progressBarStyleHorizontal).apply { max = 100; visibility = android.view.View.GONE; progressTintList = android.content.res.ColorStateList.valueOf(tone) }
        val pct = android.widget.TextView(act).apply { textSize = 13f; setTextColor(act.getColor(R.color.ck_text2)); gravity = android.view.Gravity.CENTER; visibility = android.view.View.GONE; setPadding(0, dp(6), 0, dp(10)) }
        card.addView(prog, card.indexOfChild(primary), android.widget.LinearLayout.LayoutParams(-1, dp(8)).apply { topMargin = dp(2) })
        card.addView(pct, card.indexOfChild(primary))
        val secondary = android.widget.TextView(act).apply { text = "Nanti"; textSize = 14.5f; setTypeface(typeface, android.graphics.Typeface.BOLD); setTextColor(act.getColor(R.color.ck_text2)); gravity = android.view.Gravity.CENTER; visibility = if (cancelable) android.view.View.VISIBLE else android.view.View.GONE }
        card.addView(secondary, android.widget.LinearLayout.LayoutParams(-1, dp(46)).apply { topMargin = dp(4) })
        val d = MaterialAlertDialogBuilder(act).setView(card).setCancelable(cancelable).create(); d.setCanceledOnTouchOutside(false)
        d.setOnDismissListener { if (shownKey == top.key && shownAct === act) { shown = null; shownKey = null; shownAct = null } }
        d.show(); shown = d; shownKey = top.key; shownAct = act
        card.alpha = 0f; card.scaleX = 0.9f; card.scaleY = 0.9f
        card.animate().alpha(1f).scaleX(1f).scaleY(1f).setDuration(280).setInterpolator(android.view.animation.OvershootInterpolator(1.1f)).start()
        var downloading = false
        primary.setOnClickListener {
            if (inApp) {
                if (downloading) return@setOnClickListener
                val ready = Updater.file(act).takeIf { it.exists() && primary.tag == "ready" }
                if (ready != null) { if (!Updater.install(act, ready)) pct.text = "Izinkan R,K,A CHAT memasang aplikasi, lalu tekan Pasang lagi." ; pct.visibility = android.view.View.VISIBLE; return@setOnClickListener }
                downloading = true; primary.alpha = 0.6f; primary.text = "Mengunduh…"; prog.visibility = android.view.View.VISIBLE; pct.visibility = android.view.View.VISIBLE; pct.text = "Menyambung…"; secondary.visibility = android.view.View.GONE
                d.setCancelable(false)
                kotlinx.coroutines.CoroutineScope(kotlinx.coroutines.SupervisorJob() + kotlinx.coroutines.Dispatchers.Main).launch {
                    val f = Updater.download(act, top.url, top.sha256) { p -> if (p >= 0) { prog.progress = p; pct.text = "$p%" } else pct.text = "Mengunduh…" }
                    downloading = false; primary.alpha = 1f
                    if (f == null) { primary.text = "Coba lagi"; pct.text = "Gagal mengunduh. Periksa koneksi lalu coba lagi."; prog.visibility = android.view.View.GONE; return@launch }
                    prog.progress = 100; primary.tag = "ready"; primary.text = "Pasang sekarang"; pct.text = "Unduhan selesai"
                    if (!Updater.install(act, f)) pct.text = "Izinkan R,K,A CHAT memasang aplikasi, lalu tekan Pasang lagi."
                }
                return@setOnClickListener
            }
            if (top.url.startsWith("http")) { try { act.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(top.url))) } catch (_: Exception) {} }
            if (top.closeApp) { act.finishAffinity(); return@setOnClickListener }
            if (top.key == "update" && !cancelable) return@setOnClickListener     // pembaruan wajib: dialog tetap tampil
            top.ackId?.let { Net.ackNotice(it) }
            remove(top.key); d.dismiss()
        }
        if (cancelable) secondary.setOnClickListener { top.ackId?.let { Net.ackNotice(it) }; remove(top.key); d.dismiss() }
    }
}
