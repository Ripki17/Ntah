package id.my.rkadesign.rkachat

import android.os.Bundle
import android.view.Gravity
import android.view.View
import android.widget.*
import androidx.lifecycle.lifecycleScope
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import com.google.android.material.textfield.TextInputEditText
import kotlinx.coroutines.launch
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/** Public discovery hub: public channels, events calendar, profile lookup and mutual context. */
class SocialDiscoveryActivity : BaseActivity() {
    private lateinit var body: LinearLayout
    private lateinit var query: EditText
    private lateinit var searchKind: Spinner

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val root = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; background = getDrawable(R.drawable.bg_app_canvas) }
        val head = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL; background = getDrawable(R.drawable.bg_glass_surface); elevation = dp(8).toFloat(); setPadding(dp(18), dp(12), dp(12), dp(8)) }
        head.addView(TextView(this).apply { text = "Temukan komunitas"; textSize = 20f; setTypeface(typeface, 1); setTextColor(getColor(R.color.ck_text)) }, LinearLayout.LayoutParams(0, -2, 1f))
        head.addView(TextView(this).apply { text = "Tutup"; textSize = 13f; setTextColor(accent()); setPadding(dp(12), dp(10), dp(8), dp(10)); setOnClickListener { finish() } })
        root.addView(head)
        val search = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL; background = getDrawable(R.drawable.bg_glass_surface); setPadding(dp(14), dp(4), dp(14), dp(8)) }
        query = EditText(this).apply { hint = "Cari channel atau @handle"; setSingleLine(true); textSize = 14f; setTextColor(getColor(R.color.ck_text)); setHintTextColor(getColor(R.color.ck_text2)); background = getDrawable(R.drawable.bg_input_pill); setPadding(dp(12), dp(10), dp(12), dp(10)); layoutParams = LinearLayout.LayoutParams(0, -2, 1f) }
        val searchButton = TextView(this).apply { text = "Cari"; textSize = 13f; setTextColor(accent()); setPadding(dp(12), dp(12), dp(8), dp(12)); setOnClickListener { search() } }
        search.addView(query); search.addView(searchButton); root.addView(search)
        val tabs = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL; setPadding(dp(14), 0, dp(14), dp(8)) }
        tabs.addView(action("Channel") { loadChannels() }); tabs.addView(action("Kalender") { loadEvents() }); tabs.addView(action("Buat acara") { createEvent() }); root.addView(tabs)
        val scroll = ScrollView(this).apply { clipToPadding = false; setPadding(0, 0, 0, dp(20)) }
        body = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(14), dp(4), dp(14), dp(12)) }
        scroll.addView(body); root.addView(scroll, LinearLayout.LayoutParams(-1, 0, 1f))
        setContentView(root); root.insets(top = true, bottom = true)
        loadChannels(); loadEvents()
    }

    private fun action(label: String, click: () -> Unit) = TextView(this).apply {
        text = label; textSize = 12.5f; setTextColor(accent()); setPadding(dp(10), dp(10), dp(12), dp(10));
        background = getDrawable(R.drawable.bg_card); setOnClickListener { click() }
    }

    private fun section(label: String) { body.addView(TextView(this).apply { text = label.uppercase(); textSize = 11f; letterSpacing = .1f; setTypeface(typeface, 1); setTextColor(getColor(R.color.ck_text2)); setPadding(dp(4), dp(18), dp(4), dp(8)) }) }
    private fun card(title: String, subtitle: String, actions: List<Pair<String, () -> Unit>> = emptyList()) {
        val box = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; background = getDrawable(R.drawable.bg_card); setPadding(dp(14), dp(12), dp(14), dp(10)); layoutParams = LinearLayout.LayoutParams(-1, -2).apply { bottomMargin = dp(8) } }
        box.addView(TextView(this).apply { text = title; textSize = 15f; setTypeface(typeface, 1); setTextColor(getColor(R.color.ck_text)) })
        if (subtitle.isNotBlank()) box.addView(TextView(this).apply { text = subtitle; textSize = 12.5f; setTextColor(getColor(R.color.ck_text2)); setPadding(0, dp(4), 0, dp(6)) })
        if (actions.isNotEmpty()) { val row = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.END }; actions.forEach { (label, click) -> row.addView(action(label, click)) }; box.addView(row) }
        body.addView(box)
    }

    private fun search() {
        val text = query.text?.toString()?.trim().orEmpty()
        if (text.isBlank()) return toast("Masukkan nama channel atau @handle")
        lifecycleScope.launch {
            try {
                if (text.startsWith("@")) {
                    val handle = text.removePrefix("@").lowercase(Locale.ROOT)
                    val p = Net.apiRequest("public/profiles/${java.net.URLEncoder.encode(handle, "UTF-8")}").optJSONObject("profile") ?: throw IllegalStateException("Profil tidak ditemukan")
                    body.removeAllViews(); section("Profil publik")
                    card("@${p.optString("handle")}", "${p.optString("displayName")}\n${p.optString("bio")}", listOf("Mutual" to { loadMutual(p.optString("id")) }, "Salin ID" to { copyText(p.optString("id")) }))
                } else loadChannels(text)
            } catch (e: Exception) { toast(e.message ?: "Pencarian gagal") }
        }
    }

    private fun loadChannels(q: String = "") {
        lifecycleScope.launch {
            try {
                val encoded = java.net.URLEncoder.encode(q, "UTF-8")
                val rows = Net.apiRequest("channels/discover?q=$encoded&sort=popular").optJSONArray("channels") ?: org.json.JSONArray()
                body.removeAllViews(); section("Channel publik · ${rows.length()}")
                for (i in 0 until rows.length()) {
                    val ch = rows.optJSONObject(i) ?: continue
                    val id = ch.optString("id")
                    val title = ch.optString("name").ifBlank { "Channel" }
                    card(title, "${ch.optString("category")} · ${ch.optInt("memberCount")} anggota\n${ch.optString("description")}", listOf((if (ch.optBoolean("joined")) "Buka" else "Gabung") to {
                        lifecycleScope.launch { try { if (!ch.optBoolean("joined")) Net.apiRequest("channels/$id/join", "POST", JSONObject()); toast("Channel: $title"); loadChannels(q) } catch (e: Exception) { toast(e.message ?: "Tidak dapat bergabung") } }
                    }))
                }
                if (rows.length() == 0) card("Belum ada channel publik", "Coba kata kunci lain atau buat channel di komunitasmu.")
            } catch (e: Exception) { toast("Channel gagal dimuat: ${e.message}") }
        }
    }

    private fun loadEvents() {
        lifecycleScope.launch {
            try {
                val rows = Net.apiRequest("community/events").optJSONArray("events") ?: org.json.JSONArray()
                body.removeAllViews(); section("Kalender komunitas · ${rows.length()}")
                for (i in 0 until rows.length()) {
                    val event = rows.optJSONObject(i) ?: continue
                    val id = event.optString("id")
                    val start = runCatching { SimpleDateFormat("EEE, d MMM · HH:mm", Locale("id", "ID")).format(Date(java.time.Instant.parse(event.optString("startsAt")).toEpochMilli())) }.getOrDefault(event.optString("startsAt"))
                    card(event.optString("title"), "$start\n${event.optString("location")}\n${event.optString("description")}\nHadir ${event.optJSONObject("attendees")?.optInt("going") ?: 0}", listOf("Hadir" to { rsvp(id, "going") }, "Mungkin" to { rsvp(id, "maybe") }))
                }
                if (rows.length() == 0) card("Kalender masih kosong", "Acara publik atau acara dari komunitas yang kamu ikuti akan tampil di sini.")
            } catch (e: Exception) { toast("Kalender gagal dimuat: ${e.message}") }
        }
    }

    private fun rsvp(id: String, status: String) { lifecycleScope.launch { try { Net.apiRequest("community/events/$id/rsvp", "POST", JSONObject().put("status", status)); toast("RSVP diperbarui"); loadEvents() } catch (e: Exception) { toast(e.message ?: "RSVP gagal") } } }

    private fun createEvent() {
        val title = TextInputEditText(this).apply { hint = "Nama acara" }
        val description = TextInputEditText(this).apply { hint = "Deskripsi (opsional)" }
        val box = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(22), dp(6), dp(22), 0); addView(title); addView(description) }
        MaterialAlertDialogBuilder(this).setTitle("Buat acara publik").setView(box).setNegativeButton("Batal", null).setPositiveButton("Buat") { _, _ ->
            lifecycleScope.launch {
                try {
                    val start = java.time.Instant.now().plusSeconds(3600)
                    Net.apiRequest("community/events", "POST", JSONObject().put("title", title.text?.toString().orEmpty()).put("description", description.text?.toString().orEmpty()).put("startsAt", start.toString()).put("endsAt", start.plusSeconds(3600).toString()).put("visibility", "public"))
                    toast("Acara dibuat · mulai sekitar satu jam lagi"); loadEvents()
                } catch (e: Exception) { toast(e.message ?: "Acara gagal dibuat") }
            }
        }.show()
    }

    private fun loadMutual(userId: String) {
        lifecycleScope.launch {
            try {
                val result = Net.apiRequest("users/$userId/mutual")
                val groups = result.optJSONArray("mutualGroups") ?: org.json.JSONArray()
                val contacts = result.optJSONArray("mutualContacts") ?: org.json.JSONArray()
                val text = buildString {
                    append("Grup bersama: ${groups.length()}\n")
                    for (i in 0 until groups.length()) { val g = groups.optJSONObject(i) ?: continue; append("• ${g.optString("name")} (${g.optInt("memberCount")})\n") }
                    append("\nKontak bersama: "); append(if (result.isNull("mutualContactCount")) "disembunyikan oleh pengaturan privasi" else result.optInt("mutualContactCount"))
                    for (i in 0 until contacts.length()) { val c = contacts.optJSONObject(i) ?: continue; append("\n• ${c.optString("displayName")} @${c.optString("handle")}") }
                }
                MaterialAlertDialogBuilder(this@SocialDiscoveryActivity).setTitle("Koneksi bersama").setMessage(text).setPositiveButton("Tutup", null).show()
            } catch (e: Exception) { toast(e.message ?: "Data mutual gagal dimuat") }
        }
    }

    private fun copyText(text: String) { val clip = getSystemService(CLIPBOARD_SERVICE) as android.content.ClipboardManager; clip.setPrimaryClip(android.content.ClipData.newPlainText("R,K,A CHAT", text)); toast("Disalin") }
}
