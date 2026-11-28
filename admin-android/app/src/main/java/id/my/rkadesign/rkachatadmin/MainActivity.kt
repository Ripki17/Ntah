package id.my.rkadesign.rkachatadmin

import android.app.Activity
import android.app.AlertDialog
import android.content.Context
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Bundle
import android.text.InputType
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.widget.Button
import android.widget.CheckBox
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.HorizontalScrollView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors

class MainActivity : Activity() {
    private val executor = Executors.newSingleThreadExecutor()
    private val prefs by lazy { getSharedPreferences("rka_admin_session", MODE_PRIVATE) }
    private lateinit var page: LinearLayout
    private var serverUrl = "https://rkachat.rkadesignpanel.my.id"
    private var authToken: String? = null
    private var adminName = "admin"

    private var overviewData = JSONObject()
    private var currentUsers = JSONArray()
    private var currentGroups = JSONArray()
    private var currentReports = JSONArray()
    private var currentSettings = JSONObject()
    private var currentAudit = JSONArray()
    private var configData = JSONObject()
    private var noticesData = JSONArray()
    private var channelsData = JSONArray()
    private var botsData = JSONArray()
    private var adminApiWarnings: List<String> = emptyList()

    private var currentTab = TAB_OVERVIEW
    private var searchQuery = ""

    companion object {
        const val TAB_OVERVIEW = 0
        const val TAB_USERS = 1
        const val TAB_MAINTENANCE = 2
        const val TAB_UPDATE = 3
        const val TAB_VERIFY = 4
        const val TAB_NOTICES = 5
        const val TAB_CHANNELS = 6
        const val TAB_BOTS = 7
        const val TAB_GROUPS = 8
        const val TAB_REPORTS = 9
        const val TAB_SETTINGS = 10
        const val TAB_AUDIT = 11
        val TAB_NAMES = listOf(
            "Ringkasan", "Pengguna", "Maintenance", "Pembaruan", "Verifikasi",
            "Pengumuman", "Saluran", "Bot", "Grup", "Laporan", "Setelan", "Audit"
        )
    }

    private val green = Color.rgb(7, 94, 84)
    private val green2 = Color.rgb(18, 140, 126)
    private val bg = Color.rgb(232, 240, 248)
    private val ink = Color.rgb(17, 27, 33)
    private val muted = Color.rgb(102, 119, 129)
    private val line = Color.rgb(233, 237, 239)
    private val danger = Color.rgb(170, 35, 35)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.statusBarColor = Color.rgb(13, 31, 49)
        window.navigationBarColor = Color.rgb(10, 22, 37)
        if (android.os.Build.VERSION.SDK_INT >= 29) {
            window.isNavigationBarContrastEnforced = false
            window.isStatusBarContrastEnforced = false
        }
        serverUrl = prefs.getString("server_url", serverUrl) ?: serverUrl
        adminName = prefs.getString("admin_name", "admin") ?: "admin"
        authToken = prefs.getString("token", null)
        page = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            background = GradientDrawable(GradientDrawable.Orientation.TL_BR, intArrayOf(Color.rgb(225, 239, 250), Color.rgb(240, 235, 255), Color.rgb(232, 246, 244)))
            layoutParams = ViewGroup.LayoutParams(-1, -1)
        }
        setContentView(page)
        if (authToken.isNullOrBlank()) showLogin() else refreshDashboard()
    }

    override fun onDestroy() { executor.shutdownNow(); super.onDestroy() }

    // ═══════════════════════ LOGIN ═══════════════════════
    private fun showLogin(error: String? = null) {
        page.removeAllViews()
        val scroll = ScrollView(this).apply { isFillViewport = true }
        val body = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(18), dp(18), dp(18), dp(26))
        }
        scroll.addView(body, FrameLayout.LayoutParams(-1, -2))
        page.addView(scroll, LinearLayout.LayoutParams(-1, 0, 1f))

        body.addView(space(18))
        val brand = row(Gravity.CENTER_VERTICAL).apply { setPadding(dp(8), dp(8), dp(8), dp(8)) }
        brand.addView(text("RKA", 15f, Color.WHITE, true).apply {
            gravity = Gravity.CENTER
            setBackgroundColor(green2)
            layoutParams = LinearLayout.LayoutParams(dp(58), dp(58)).apply { marginEnd = dp(14) }
        })
        val brandCopy = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        brandCopy.addView(text("R,K,A CHAT", 25f, ink, true))
        brandCopy.addView(text("ADMIN CONSOLE", 11f, muted, true))
        brand.addView(brandCopy)
        body.addView(brand)
        body.addView(space(22))

        body.addView(card().apply {
            addView(text("Masuk sebagai admin", 21f, ink, true))
            addView(text("Kelola akun, saluran, bot, grup, maintenance, dan pembaruan aplikasi.", 13f, muted, false).apply { setPadding(0, dp(5), 0, dp(12)) })
            if (!error.isNullOrBlank()) addView(text(error, 13f, danger, false).apply { setPadding(0, 0, 0, dp(12)) })
            val url = field("Alamat server HTTPS", serverUrl, InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI)
            val username = field("Username admin", adminName, InputType.TYPE_CLASS_TEXT)
            val password = field("Password admin", "", InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD)
            addView(url.first); addView(username.first); addView(password.first)
            val login = button("Masuk", green) {}
            login.setOnClickListener {
                val base = url.second.text.toString().trim().trimEnd('/')
                val user = username.second.text.toString().trim()
                val pass = password.second.text.toString()
                if (!base.startsWith("https://")) { toast("Gunakan HTTPS."); return@setOnClickListener }
                if (user.isBlank() || pass.isBlank()) { toast("Isi username & password."); return@setOnClickListener }
                login.isEnabled = false; login.text = "Menghubungkan…"
                executor.execute {
                    try {
                        val r = request(base, "/api/admin/login", "POST", null,
                            JSONObject().put("username", user).put("password", pass))
                        val tok = r.getString("token")
                        val who = r.optJSONObject("admin")?.optString("username", user) ?: user
                        runOnUiThread {
                            serverUrl = base; authToken = tok; adminName = who
                            prefs.edit().putString("server_url", base).putString("admin_name", who).putString("token", tok).apply()
                            refreshDashboard()
                        }
                    } catch (e: Exception) {
                        runOnUiThread { login.isEnabled = true; login.text = "Masuk"; toast(e.message ?: "Gagal") }
                    }
                }
            }
            addView(login)
        })
        body.addView(space(14))
        body.addView(text("Panel ini mengelola API self-hosted R,K,A CHAT.", 12f, muted, false))
    }

    // ═══════════════════════ REFRESH ═══════════════════════
    private fun refreshDashboard() {
        val token = authToken
        if (token.isNullOrBlank()) { showLogin(); return }
        page.removeAllViews()
        val loading = ScrollView(this).apply { isFillViewport = true }
        val l = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(18), dp(18), dp(18), dp(18))
        }
        l.addView(text("Memuat dashboard…", 16f, muted, false))
        loading.addView(l)
        page.addView(loading, LinearLayout.LayoutParams(-1, -1))

        executor.execute {
            try {
                val ov = request(serverUrl, "/api/admin/overview", "GET", token, null)
                val usersQ = if (searchQuery.isBlank()) "" else "?q=" + java.net.URLEncoder.encode(searchQuery, "UTF-8")
                val users = request(serverUrl, "/api/admin/users$usersQ", "GET", token, null).optJSONArray("users") ?: JSONArray()
                val groupsQ = if (searchQuery.isBlank()) "" else "?q=" + java.net.URLEncoder.encode(searchQuery, "UTF-8")
                val groups = request(serverUrl, "/api/admin/groups$groupsQ", "GET", token, null).optJSONArray("groups") ?: JSONArray()
                val audit = request(serverUrl, "/api/admin/audit", "GET", token, null).optJSONArray("entries") ?: JSONArray()
                val settings = request(serverUrl, "/api/admin/settings", "GET", token, null).optJSONObject("settings") ?: JSONObject()
                val reports = request(serverUrl, "/api/admin/reports?status=open", "GET", token, null).optJSONArray("reports") ?: JSONArray()
                val optionalWarnings = mutableListOf<String>()
                val cfg = try { request(serverUrl, "/api/admin/config", "GET", token, null) } catch (e: Exception) { optionalWarnings.add("Konfigurasi: ${e.message}"); JSONObject() }
                val notices = try { request(serverUrl, "/api/admin/notices", "GET", token, null).optJSONArray("notices") ?: JSONArray() } catch (e: Exception) { optionalWarnings.add("Pengumuman: ${e.message}"); JSONArray() }
                val chs = try { request(serverUrl, "/api/admin/channels", "GET", token, null).optJSONArray("channels") ?: JSONArray() } catch (e: Exception) { optionalWarnings.add("Saluran: ${e.message}"); JSONArray() }
                val bts = try { request(serverUrl, "/api/admin/bots", "GET", token, null).optJSONArray("bots") ?: JSONArray() } catch (e: Exception) { optionalWarnings.add("Bot: ${e.message}"); JSONArray() }

                runOnUiThread {
                    overviewData = ov
                    currentUsers = users
                    currentGroups = groups
                    currentReports = reports
                    currentSettings = settings
                    currentAudit = audit
                    configData = cfg
                    noticesData = notices
                    channelsData = chs
                    botsData = bts
                    adminApiWarnings = optionalWarnings
                    renderDashboard()
                }
            } catch (e: Exception) {
                runOnUiThread {
                    if ((e.message ?: "").contains("401") || (e.message ?: "").contains("403") || (e.message ?: "").contains("Sesi") || (e.message ?: "").contains("Akses admin ditolak")) {
                        authToken = null; prefs.edit().remove("token").apply()
                        showLogin("Sesi admin tidak valid atau role bukan admin. Masuk kembali memakai kredensial ADMIN_USERNAME dari backend.")
                    } else {
                        page.removeAllViews()
                        val b = ScrollView(this).apply { isFillViewport = true }
                        val c = LinearLayout(this).apply {
                            orientation = LinearLayout.VERTICAL
                            setPadding(dp(18), dp(18), dp(18), dp(18))
                        }
                        c.addView(text("Tidak dapat memuat dashboard", 22f, ink, true))
                        c.addView(space(10))
                        c.addView(text(e.message ?: "Server tidak merespons", 14f, muted, false))
                        c.addView(space(16))
                        c.addView(button("Coba lagi", green) { refreshDashboard() })
                        b.addView(c); page.addView(b, LinearLayout.LayoutParams(-1, -1))
                    }
                }
            }
        }
    }

    // ═══════════════════════ DASHBOARD ═══════════════════════
    private fun renderDashboard() {
        page.removeAllViews()

        val top = row(Gravity.CENTER_VERTICAL).apply {
            setPadding(dp(16), dp(14), dp(12), dp(14))
            setBackgroundColor(green)
        }
        val titleCol = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            layoutParams = LinearLayout.LayoutParams(0, -2, 1f)
        }
        titleCol.addView(text("R,K,A CHAT · Admin", 17f, Color.WHITE, true))
        titleCol.addView(text(adminName, 12f, 0xFFD8F2E3.toInt(), false))
        top.addView(titleCol)
        top.addView(button("↻", green2) { refreshDashboard() }.apply {
            layoutParams = LinearLayout.LayoutParams(dp(44), dp(40)).apply { marginEnd = dp(6) }
        })
        top.addView(button("Keluar", green2) {
            authToken = null
            prefs.edit().remove("token").apply()
            showLogin()
        }.apply { layoutParams = LinearLayout.LayoutParams(-2, dp(40)) })
        page.addView(top)

        page.addView(tabBar(currentTab) { i -> currentTab = i; renderDashboard() })

        val scroll = ScrollView(this).apply { isFillViewport = true }
        val body = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(16), dp(12), dp(16), dp(28))
        }
        scroll.addView(body)
        page.addView(scroll, LinearLayout.LayoutParams(-1, 0, 1f))
        if (adminApiWarnings.isNotEmpty()) {
            val warning = card().apply {
                addView(text("Beberapa endpoint fitur admin belum dapat dimuat", 14f, 0xFFFFD08A.toInt(), true))
                addView(text(adminApiWarnings.joinToString("\n"), 11.5f, muted, false).apply { setPadding(0, dp(6), 0, 0) })
                addView(text("Perbarui backend R,K,A CHAT ke v3.2.0. HTTP 403 berarti token bukan role admin; login ulang dengan akun admin.", 11.5f, muted, false).apply { setPadding(0, dp(6), 0, 0) })
            }
            body.addView(warning)
        }

        when (currentTab) {
            TAB_OVERVIEW   -> renderOverview(body)
            TAB_USERS      -> renderUsers(body)
            TAB_MAINTENANCE-> renderMaintenance(body)
            TAB_UPDATE     -> renderUpdate(body)
            TAB_VERIFY     -> renderVerify(body)
            TAB_NOTICES    -> renderNotices(body)
            TAB_CHANNELS   -> renderChannels(body)
            TAB_BOTS       -> renderBots(body)
            TAB_GROUPS     -> renderGroups(body)
            TAB_REPORTS    -> renderReports(body)
            TAB_SETTINGS   -> renderSettings(body)
            TAB_AUDIT      -> renderAudit(body)
        }
    }

    private fun tabBar(selected: Int, onSelect: (Int) -> Unit): View {
        val scroll = HorizontalScrollView(this).apply {
            isHorizontalScrollBarEnabled = false
            setPadding(0, dp(8), 0, dp(8))
            setBackgroundColor(Color.WHITE)
        }
        val row = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            setPadding(dp(12), 0, dp(12), 0)
        }
        TAB_NAMES.forEachIndexed { i, name ->
            val on = i == selected
            val chip = TextView(this).apply {
                text = name; textSize = 13f; setTypeface(typeface, Typeface.BOLD)
                setTextColor(if (on) Color.WHITE else ink)
                setPadding(dp(14), dp(8), dp(14), dp(8))
                background = GradientDrawable().apply {
                    cornerRadius = dp(18).toFloat()
                    setColor(if (on) green else Color.TRANSPARENT)
                    if (!on) setStroke(dp(1), line)
                }
                layoutParams = LinearLayout.LayoutParams(-2, -2).apply {
                    marginEnd = dp(6); topMargin = dp(6); bottomMargin = dp(6)
                }
                setOnClickListener { onSelect(i) }
            }
            row.addView(chip)
        }
        scroll.addView(row)
        return scroll
    }

    // ═══════════════════════ TAB: RINGKASAN ═══════════════════════
    private fun renderOverview(body: LinearLayout) {
        body.addView(text("Ringkasan server", 23f, ink, true))
        body.addView(text("Data dari backend self-hosted.", 13f, muted, false).apply { setPadding(0, dp(4), 0, dp(14)) })

        val stats = listOf(
            "Pengguna" to overviewData.optInt("users"),
            "Ditangguhkan" to overviewData.optInt("bannedUsers"),
            "Grup" to overviewData.optInt("conversations"),
            "Pesan" to overviewData.optInt("messages"),
            "Saluran" to overviewData.optInt("channels", channelsData.length()),
            "Bot" to overviewData.optInt("bots", botsData.length()),
            "Terverifikasi" to overviewData.optInt("verifiedUsers"),
            "Laporan" to overviewData.optInt("openReports", currentReports.length())
        )
        for (chunk in stats.chunked(2)) {
            val r = row()
            chunk.forEach { (label, value) ->
                val c = card().apply {
                    layoutParams = LinearLayout.LayoutParams(0, -2, 1f).apply {
                        marginEnd = dp(7); bottomMargin = dp(8)
                    }
                }
                c.addView(text(label, 12f, muted, true))
                c.addView(text(value.toString(), 26f, green, true).apply { setPadding(0, dp(6), 0, 0) })
                r.addView(c)
            }
            body.addView(r)
        }

        val maint = configData.optJSONObject("maint")
        val update = configData.optJSONObject("update")
        val q = card()
        q.addView(text("Status cepat", 18f, ink, true))
        q.addView(text("Maintenance: " + if (maint?.optBoolean("on") == true) "AKTIF" else "nonaktif",
            13f, if (maint?.optBoolean("on") == true) danger else green2, true).apply { setPadding(0, dp(8), 0, 0) })
        q.addView(text("Update wajib dari versi ${update?.optLong("min") ?: "—"}",
            13f, muted, false).apply { setPadding(0, dp(4), 0, 0) })
        body.addView(q)

        body.addView(text("Node ${overviewData.optString("nodeVersion", "—")} · uptime ${overviewData.optLong("uptimeSeconds")} detik",
            12f, muted, false).apply { setPadding(dp(4), dp(10), 0, dp(14)) })
        body.addView(text("Backend: $serverUrl", 11f, muted, false).apply { setPadding(dp(4), 0, 0, dp(8)) })
    }

    // ═══════════════════════ TAB: PENGGUNA ═══════════════════════
    private fun renderUsers(body: LinearLayout) {
        body.addView(text("Pengelolaan pengguna", 23f, ink, true))
        body.addView(text("Cari, verifikasi, tangguhkan, atau hapus akun.", 13f, muted, false).apply { setPadding(0, dp(4), 0, dp(14)) })

        val searchCard = card()
        val search = field("Cari username / nama / ID", searchQuery, InputType.TYPE_CLASS_TEXT)
        searchCard.addView(search.first)
        val row = row()
        row.addView(button("Cari", green) { searchQuery = search.second.text.toString().trim(); refreshDashboard() }.apply {
            layoutParams = LinearLayout.LayoutParams(0, dp(42), 1f).apply { marginEnd = dp(6) }
        })
        row.addView(button("Reset", green2) { searchQuery = ""; refreshDashboard() }.apply {
            layoutParams = LinearLayout.LayoutParams(0, dp(42), 1f)
        })
        searchCard.addView(row)
        body.addView(searchCard)

        if (currentUsers.length() == 0) {
            body.addView(text("Tidak ada pengguna.", 13f, muted, false).apply { setPadding(dp(8), dp(8), 0, 0) })
            return
        }

        for (i in 0 until currentUsers.length()) {
            val u = currentUsers.optJSONObject(i) ?: continue
            val uid = u.optString("id")
            val banned = u.optBoolean("banned")
            val verified = u.optBoolean("ver")
            val vnote = u.optString("vnote", "")

            val c = card()
            c.addView(text(u.optString("displayName", "Pengguna"), 15.5f, ink, true))
            c.addView(text("@${u.optString("username")} · ${uid}", 11f, muted, false).apply { setPadding(0, dp(3), 0, dp(6)) })
            c.addView(text(
                (if (banned) "Ditangguhkan" else "Aktif") + "  •  " + (if (verified) "Terverifikasi" else "Belum terverifikasi"),
                12.5f, if (banned) danger else if (verified) green2 else muted, true
            ))
            if (vnote.isNotBlank()) c.addView(text("Catatan verifikasi: $vnote", 11.5f, muted, false).apply { setPadding(0, dp(4), 0, 0) })

            val actions1 = row()
            actions1.addView(button(if (verified) "Cabut verifikasi" else "Verifikasi", if (verified) danger else green2) {
                verifyDialog(uid, !verified, vnote)
            }.apply { layoutParams = LinearLayout.LayoutParams(0, dp(42), 1f).apply { marginEnd = dp(6) } })
            actions1.addView(button(if (banned) "Pulihkan" else "Tangguhkan", if (banned) green2 else danger) {
                banAction(uid, banned)
            }.apply { layoutParams = LinearLayout.LayoutParams(0, dp(42), 1f) })
            c.addView(actions1)

            val actions2 = row().apply { setPadding(0, dp(6), 0, 0) }
            actions2.addView(button("Perangkat", green2) { showDevices(uid) }.apply {
                layoutParams = LinearLayout.LayoutParams(0, dp(42), 1f).apply { marginEnd = dp(6) }
            })
            actions2.addView(button("Reset PIN", Color.rgb(99, 50, 50)) { confirmResetPin(uid) }.apply {
                layoutParams = LinearLayout.LayoutParams(0, dp(42), 1f).apply { marginEnd = dp(6) }
            })
            actions2.addView(button("Hapus", Color.rgb(155, 45, 45)) { confirmDeleteUser(uid, u.optString("username")) }.apply {
                layoutParams = LinearLayout.LayoutParams(0, dp(42), 1f)
            })
            c.addView(actions2)

            body.addView(c)
        }
    }

    private fun verifyDialog(uid: String, toVerified: Boolean, currentNote: String) {
        val box = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(20), dp(10), dp(20), 0)
        }
        box.addView(text(if (toVerified) "Verifikasi akun ini? Centang emas akan muncul di profil." else "Cabut verifikasi akun ini?", 13.5f, muted, false))
        val note = EditText(this).apply {
            setText(currentNote); hint = "Catatan internal (opsional, tidak tampil ke user)"
            setSingleLine(false); minLines = 2; setPadding(dp(10), dp(8), dp(10), dp(8))
            setTextColor(ink); setHintTextColor(muted)
            background = GradientDrawable().apply {
                setColor(Color.rgb(248, 250, 250)); cornerRadius = dp(10).toFloat(); setStroke(dp(1), line)
            }
            layoutParams = LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(10) }
        }
        box.addView(note)
        AlertDialog.Builder(this)
            .setTitle(if (toVerified) "Verifikasi akun" else "Cabut verifikasi")
            .setView(box)
            .setNegativeButton("Batal", null)
            .setPositiveButton(if (toVerified) "Verifikasi" else "Cabut") { _, _ ->
                runAdminAction {
                    request(serverUrl, "/api/admin/users/${urlEncode(uid)}/verify", "POST", authToken,
                        JSONObject().put("ver", toVerified).put("vnote", note.text.toString().trim()))
                }
            }.show()
    }

    private fun banAction(uid: String, banned: Boolean) {
        runAdminAction {
            request(serverUrl, "/api/admin/users/${urlEncode(uid)}/${if (banned) "unban" else "ban"}", "POST", authToken, JSONObject())
        }
    }

    private fun confirmDeleteUser(uid: String, username: String) {
        AlertDialog.Builder(this)
            .setTitle("Hapus akun?")
            .setMessage("Akun @$username beserta pesan, grup, dan saluran miliknya akan dihapus permanen.")
            .setNegativeButton("Batal", null)
            .setPositiveButton("Hapus") { _, _ ->
                runAdminAction { request(serverUrl, "/api/admin/users/${urlEncode(uid)}", "DELETE", authToken, null) }
            }.show()
    }

    private fun confirmResetPin(uid: String) {
        AlertDialog.Builder(this)
            .setTitle("Reset PIN pemulihan?")
            .setMessage("PIN pemulihan akun ini akan dihapus. Pengguna harus mengatur ulang PIN dari aplikasi.")
            .setNegativeButton("Batal", null)
            .setPositiveButton("Reset") { _, _ ->
                runAdminAction {
                    request(serverUrl, "/api/admin/users/${urlEncode(uid)}/pin-reset", "POST", authToken, JSONObject())
                }
            }.show()
    }

    private fun showDevices(uid: String) {
        executor.execute {
            try {
                val r = request(serverUrl, "/api/admin/users/${urlEncode(uid)}/devices", "GET", authToken, null)
                val list = r.optJSONArray("devices") ?: JSONArray()
                runOnUiThread {
                    if (isFinishing) return@runOnUiThread
                    val box = LinearLayout(this).apply {
                        orientation = LinearLayout.VERTICAL
                        setPadding(dp(18), dp(12), dp(18), dp(12))
                    }
                    box.addView(text("Perangkat tertaut (${list.length()}/2)", 15f, ink, true))
                    if (list.length() == 0) {
                        box.addView(text("Belum ada perangkat aktif.", 13f, muted, false).apply { setPadding(0, dp(8), 0, 0) })
                    }
                    for (j in 0 until list.length()) {
                        val d = list.optJSONObject(j) ?: continue
                        val did = d.optString("did")
                        val item = LinearLayout(this).apply {
                            orientation = LinearLayout.VERTICAL
                            setPadding(dp(12), dp(10), dp(12), dp(10))
                            background = GradientDrawable().apply {
                                setColor(Color.rgb(248, 250, 250)); cornerRadius = dp(11).toFloat()
                                setStroke(dp(1), line)
                            }
                            layoutParams = LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(8) }
                        }
                        item.addView(text(d.optString("name", "Perangkat"), 14f, ink, true))
                        item.addView(text("did: $did  •  " + (if (d.optBoolean("online")) "online" else "offline"), 11.5f, muted, false).apply { setPadding(0, dp(3), 0, dp(6)) })
                        if (!d.optBoolean("current")) {
                            item.addView(button("Keluarkan perangkat", danger) {
                                runAdminAction {
                                    request(serverUrl, "/api/admin/users/${urlEncode(uid)}/devices/${urlEncode(did)}", "DELETE", authToken, null)
                                }
                            })
                        }
                        box.addView(item)
                    }
                    AlertDialog.Builder(this).setTitle("Perangkat").setView(ScrollView(this).apply { addView(box) })
                        .setPositiveButton("Tutup", null).show()
                }
            } catch (e: Exception) {
                runOnUiThread { toast(e.message ?: "Gagal memuat perangkat") }
            }
        }
    }

    // ═══════════════════════ TAB: MAINTENANCE ═══════════════════════
    private fun renderMaintenance(body: LinearLayout) {
        body.addView(text("Maintenance lock", 23f, ink, true))
        body.addView(text("Saat aktif, semua user terkunci di popup sampai maintenance dimatikan.", 13f, muted, false).apply { setPadding(0, dp(4), 0, dp(14)) })

        val maint = configData.optJSONObject("maint") ?: JSONObject()
        val on = maint.optBoolean("on", false)
        val msg = maint.optString("message", "R,K,A CHAT sedang dalam perawatan.")
        val eta = maint.optLong("eta", 0)

        val c = card()
        c.addView(text("Status: " + if (on) "AKTIF" else "nonaktif", 15f, if (on) danger else green2, true))
        c.addView(button(if (on) "Matikan maintenance" else "Aktifkan maintenance", if (on) green2 else danger) {
            if (!on) {
                AlertDialog.Builder(this).setTitle("Aktifkan maintenance?").setMessage("Semua user aktif akan melihat popup terkunci.")
                    .setNegativeButton("Batal", null).setPositiveButton("Aktifkan") { _, _ ->
                        runAdminAction {
                            val m = configData.optJSONObject("maint") ?: JSONObject()
                            putConfig(JSONObject().put("maint", JSONObject(m.toString())
                                .put("on", true)
                                .put("message", m.optString("message", "R,K,A CHAT sedang dalam perawatan."))
                                .put("eta", m.optLong("eta", 0))))
                        }
                    }.show()
            } else runAdminAction {
                putConfig(JSONObject().put("maint", JSONObject().put("on", false)))
            }
        }.apply { layoutParams = LinearLayout.LayoutParams(-1, dp(44)).apply { topMargin = dp(8) } })

        val msgF = field("Pesan maintenance", msg, InputType.TYPE_CLASS_TEXT)
        c.addView(msgF.first)
        val etaF = field("ETA (timestamp ms, 0 = tanpa ETA)", if (eta > 0) eta.toString() else "", InputType.TYPE_CLASS_NUMBER)
        c.addView(etaF.first)
        c.addView(button("Simpan pesan & ETA", green) {
            val m = msgF.second.text.toString().trim()
            val e = etaF.second.text.toString().toLongOrNull() ?: 0L
            runAdminAction {
                putConfig(JSONObject().put("maint", JSONObject().put("on", on).put("message", m).put("eta", e)))
            }
        })
        body.addView(c)
    }

    // ═══════════════════════ TAB: UPDATE ═══════════════════════
    private fun renderUpdate(body: LinearLayout) {
        body.addView(text("Pembaruan aplikasi", 23f, ink, true))
        body.addView(text("Klien akan memunculkan popup unduh APK otomatis. `min` > versi klien atau deadline lewat = wajib.", 13f, muted, false).apply { setPadding(0, dp(4), 0, dp(14)) })

        val up = configData.optJSONObject("update") ?: JSONObject()
        val latest = up.optLong("latest", 0)
        val latestName = up.optString("latest_name", "")
        val min = up.optLong("min", 0)
        val deadline = up.optLong("deadline", 0)
        val url = up.optString("url", "")
        val notes = up.optString("notes", "")
        val sha256 = up.optString("sha256", "")

        val c = card()
        c.addView(text("Versi terbaru: $latest ${if (latestName.isNotEmpty()) "($latestName)" else ""}", 14f, ink, true))
        c.addView(text("Versi minimum: $min", 12.5f, muted, false).apply { setPadding(0, dp(4), 0, 0) })
        c.addView(text("Deadline wajib: " + (if (deadline == 0L) "—" else java.text.SimpleDateFormat("d MMM yyyy HH:mm", java.util.Locale("id", "ID")).format(java.util.Date(deadline))), 12.5f, muted, false).apply { setPadding(0, dp(2), 0, dp(8)) })

        val latestF = field("latest (versionCode)", latest.toString(), InputType.TYPE_CLASS_NUMBER)
        val nameF = field("latest_name (mis. 2.1.0)", latestName, InputType.TYPE_CLASS_TEXT)
        val minF = field("min (wajib dari versi)", min.toString(), InputType.TYPE_CLASS_NUMBER)
        val dlF = field("deadline (ms, 0 = tidak ada)", if (deadline > 0) deadline.toString() else "", InputType.TYPE_CLASS_NUMBER)
        val urlF = field("URL APK (https, .apk)", url, InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI)
        val hashF = field("SHA-256 APK (64 karakter hex)", sha256, InputType.TYPE_CLASS_TEXT)
        val notesF = field("Catatan rilis", notes, InputType.TYPE_CLASS_TEXT)
        notesF.second.setSingleLine(false); notesF.second.minLines = 3
        c.addView(latestF.first); c.addView(nameF.first)
        c.addView(minF.first); c.addView(dlF.first)
        c.addView(urlF.first); c.addView(hashF.first); c.addView(notesF.first)

        c.addView(button("Simpan konfigurasi update", green) {
            val latestV = latestF.second.text.toString().toLongOrNull() ?: 0L
            val minV = minF.second.text.toString().toLongOrNull() ?: 0L
            if (latestV <= 0) { toast("latest harus > 0"); return@button }
            if (minV > latestV) { toast("min tidak boleh > latest"); return@button }
            val u = urlF.second.text.toString().trim()
            if (u.isNotEmpty() && !u.startsWith("https://")) { toast("URL harus HTTPS"); return@button }
            val hash = hashF.second.text.toString().trim().lowercase()
            if (hash.isNotEmpty() && !hash.matches(Regex("[a-f0-9]{64}"))) { toast("SHA-256 harus 64 karakter hex"); return@button }
            val deadlineV = dlF.second.text.toString().toLongOrNull() ?: 0L
            runAdminAction {
                putConfig(JSONObject().put("update", JSONObject()
                    .put("latest", latestV)
                    .put("latest_name", nameF.second.text.toString().trim())
                    .put("min", minV)
                    .put("deadline", deadlineV)
                    .put("url", u)
                    .put("sha256", hash)
                    .put("notes", notesF.second.text.toString().trim())))
            }
        }.apply { setPadding(0, dp(8), 0, dp(4)) })
        body.addView(c)

        body.addView(button("Hapus konfigurasi update", danger) {
            runAdminAction { putConfig(JSONObject().put("update", JSONObject.NULL)) }
        }.apply { setPadding(0, dp(4), 0, dp(10)) })
    }

    // ═══════════════════════ TAB: VERIFIKASI ═══════════════════════
    private fun renderVerify(body: LinearLayout) {
        body.addView(text("Verifikasi & centang emas", 23f, ink, true))
        body.addView(text("Atur teks popup verifikasi, lalu verifikasi user satu per satu di tab Pengguna.", 13f, muted, false).apply { setPadding(0, dp(4), 0, dp(14)) })

        val vi = configData.optJSONObject("verInfo") ?: JSONObject()
        val title = vi.optString("title", "Akun Resmi Terverifikasi")
        val bodyText = vi.optString("body", "Centang emas menandakan akun, grup, atau saluran ini resmi dikelola oleh R,K,A CHAT (RAFFX STUDIOS).")

        val c = card()
        val tf = field("Judul popup verifikasi", title, InputType.TYPE_CLASS_TEXT)
        val bf = field("Isi popup verifikasi", bodyText, InputType.TYPE_CLASS_TEXT)
        bf.second.setSingleLine(false); bf.second.minLines = 3
        c.addView(tf.first); c.addView(bf.first)
        c.addView(button("Simpan teks verifikasi", green) {
            runAdminAction {
                putConfig(JSONObject().put("verInfo", JSONObject()
                    .put("title", tf.second.text.toString().trim())
                    .put("body", bf.second.text.toString().trim())))
            }
        })
        body.addView(c)
    }

    // ═══════════════════════ TAB: PENGUMUMAN ═══════════════════════
    private fun renderNotices(body: LinearLayout) {
        body.addView(text("Pengumuman global", 23f, ink, true))
        body.addView(text("Notifikasi in-app yang muncul sebagai dialog di semua klien.", 13f, muted, false).apply { setPadding(0, dp(4), 0, dp(14)) })

        val c = card()
        c.addView(text("Buat pengumuman baru", 15f, ink, true))
        val titleF = field("Judul", "", InputType.TYPE_CLASS_TEXT)
        val bodyF = field("Isi", "", InputType.TYPE_CLASS_TEXT)
        bodyF.second.setSingleLine(false); bodyF.second.minLines = 3
        val urlF = field("URL (opsional)", "", InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI)
        val btnF = field("Label tombol (default: Oke/Buka)", "", InputType.TYPE_CLASS_TEXT)
        val dlF = field("Deadline ms (0 = tidak ada)", "", InputType.TYPE_CLASS_NUMBER)
        val forceCb = CheckBox(this).apply {
            text = "Paksa baca (force)"; textSize = 13f; setTextColor(ink)
            buttonTintList = android.content.res.ColorStateList.valueOf(green2)
        }
        c.addView(titleF.first); c.addView(bodyF.first)
        c.addView(urlF.first); c.addView(btnF.first); c.addView(dlF.first); c.addView(forceCb)
        c.addView(button("Kirim pengumuman", green) {
            val t = titleF.second.text.toString().trim()
            val b = bodyF.second.text.toString().trim()
            if (t.isBlank() || b.isBlank()) { toast("Judul dan isi wajib"); return@button }
            val u = urlF.second.text.toString().trim()
            if (u.isNotEmpty() && !u.startsWith("http://") && !u.startsWith("https://")) { toast("URL tidak valid"); return@button }
            val deadlineV = dlF.second.text.toString().toLongOrNull() ?: 0L
            runAdminAction {
                request(serverUrl, "/api/admin/notices", "POST", authToken, JSONObject()
                    .put("title", t).put("body", b).put("url", u)
                    .put("btn", btnF.second.text.toString().trim())
                    .put("deadline", deadlineV)
                    .put("kind", if (forceCb.isChecked) "force" else "info"))
            }
        })
        body.addView(c)

        body.addView(text("Pengumuman aktif (${noticesData.length()})", 15f, ink, true).apply { setPadding(dp(4), dp(10), 0, dp(8)) })
        if (noticesData.length() == 0) {
            body.addView(text("Belum ada pengumuman aktif.", 13f, muted, false))
        }
        for (i in 0 until noticesData.length()) {
            val n = noticesData.optJSONObject(i) ?: continue
            val nid = n.optString("id")
            val nc = card()
            nc.addView(text(n.optString("title", "—"), 14.5f, ink, true))
            nc.addView(text(n.optString("body"), 12.5f, muted, false).apply { setPadding(0, dp(4), 0, dp(6)) })
            nc.addView(button("Hapus pengumuman", danger) {
                runAdminAction {
                    request(serverUrl, "/api/admin/notices/${urlEncode(nid)}", "DELETE", authToken, null)
                }
            })
            body.addView(nc)
        }
    }

    private fun resetGroupInvite(gid: String) {
        executor.execute {
            try {
                val response = request(serverUrl, "/api/admin/groups/${urlEncode(gid)}/reset-invite", "POST", authToken, JSONObject())
                val invite = response.optJSONObject("invite") ?: JSONObject()
                val url = invite.optString("url", "")
                runOnUiThread {
                    refreshDashboard()
                    if (url.isNotBlank()) {
                        AlertDialog.Builder(this)
                            .setTitle("Link undangan baru")
                            .setMessage(url + "\n\nBerlaku sampai: " + invite.optString("expiresAt", "7 hari"))
                            .setPositiveButton("Salin") { _, _ ->
                                val cm = getSystemService(android.content.ClipboardManager::class.java)
                                cm.setPrimaryClip(android.content.ClipData.newPlainText("invite", url))
                                toast("Link undangan disalin")
                            }
                            .setNegativeButton("Tutup", null).show()
                    } else toast("Link berhasil dibuat, tetapi URL tidak diterima server.")
                }
            } catch (e: Exception) {
                runOnUiThread { toast(e.message ?: "Gagal membuat link undangan") }
            }
        }
    }

    // ═══════════════════════ TAB: SALURAN ═══════════════════════
    private fun renderChannels(body: LinearLayout) {
        body.addView(text("Pengelolaan saluran", 23f, ink, true))
        body.addView(text("Verifikasi centang emas saluran, atau hapus saluran yang melanggar.", 13f, muted, false).apply { setPadding(0, dp(4), 0, dp(14)) })

        if (channelsData.length() == 0) {
            body.addView(text("Belum ada saluran.", 13f, muted, false))
            return
        }
        for (i in 0 until channelsData.length()) {
            val ch = channelsData.optJSONObject(i) ?: continue
            val cid = ch.optString("id")
            val verified = ch.optBoolean("verified")
            val c = card()
            val nameRow = row()
            nameRow.addView(text(ch.optString("name", "Saluran"), 15f, ink, true).apply { layoutParams = LinearLayout.LayoutParams(0, -2, 1f) })
            if (verified) nameRow.addView(text("✓ emas", 12f, green2, true))
            c.addView(nameRow)
            c.addView(text("@${cid} · ${ch.optInt("subs")} pengikut · ${ch.optString("cat", "umum")}", 11.5f, muted, false).apply { setPadding(0, dp(3), 0, dp(6)) })
            c.addView(text("Pemilik: ${ch.optString("owner", "—")}", 11.5f, muted, false))
            val actions = row().apply { setPadding(0, dp(8), 0, 0) }
            actions.addView(button(if (verified) "Cabut verifikasi" else "Verifikasi saluran", if (verified) danger else green2) {
                runAdminAction {
                    request(serverUrl, "/api/admin/channels/${urlEncode(cid)}/verify", "POST", authToken, JSONObject().put("ver", !verified))
                }
            }.apply { layoutParams = LinearLayout.LayoutParams(0, dp(42), 1f).apply { marginEnd = dp(6) } })
            actions.addView(button("Hapus saluran", danger) {
                AlertDialog.Builder(this)
                    .setTitle("Hapus saluran?")
                    .setMessage("Saluran ${ch.optString("name")} dan semua posting-nya akan dihapus permanen.")
                    .setNegativeButton("Batal", null)
                    .setPositiveButton("Hapus") { _, _ ->
                        runAdminAction {
                            request(serverUrl, "/api/admin/channels/${urlEncode(cid)}", "DELETE", authToken, null)
                        }
                    }.show()
            }.apply { layoutParams = LinearLayout.LayoutParams(0, dp(42), 1f) })
            c.addView(actions)
            body.addView(c)
        }
    }

    // ═══════════════════════ TAB: BOT ═══════════════════════
    private fun renderBots(body: LinearLayout) {
        body.addView(text("Pengelolaan bot", 23f, ink, true))
        body.addView(text("Bot pihak ketiga (npm rka-chat-bot). Verifikasi bot resmi, atau hapus.", 13f, muted, false).apply { setPadding(0, dp(4), 0, dp(14)) })

        if (botsData.length() == 0) {
            body.addView(text("Belum ada bot.", 13f, muted, false))
            return
        }
        for (i in 0 until botsData.length()) {
            val bt = botsData.optJSONObject(i) ?: continue
            val bid = bt.optString("id")
            val verified = bt.optBoolean("verified") || bt.optBoolean("ver")
            val c = card()
            c.addView(text(bt.optString("name", "Bot"), 15f, ink, true))
            c.addView(text("@$bid · ${bt.optInt("users")} pengguna · ${if (bt.optBoolean("pub")) "publik" else "tersembunyi"}", 11.5f, muted, false).apply { setPadding(0, dp(3), 0, dp(4)) })
            c.addView(text("Pemilik: ${bt.optString("owner", "—")}", 11.5f, muted, false))
            if (verified) c.addView(text("✓ Terverifikasi", 12f, green2, true).apply { setPadding(0, dp(3), 0, 0) })
            val actions = row().apply { setPadding(0, dp(8), 0, 0) }
            actions.addView(button(if (verified) "Cabut verifikasi" else "Verifikasi bot", if (verified) danger else green2) {
                runAdminAction {
                    request(serverUrl, "/api/admin/bots/${urlEncode(bid)}/verify", "POST", authToken, JSONObject().put("ver", !verified))
                }
            }.apply { layoutParams = LinearLayout.LayoutParams(0, dp(42), 1f).apply { marginEnd = dp(6) } })
            actions.addView(button("Hapus bot", danger) {
                AlertDialog.Builder(this)
                    .setTitle("Hapus bot?")
                    .setMessage("Bot ${bt.optString("name")} dan seluruh percakapannya akan dihapus.")
                    .setNegativeButton("Batal", null)
                    .setPositiveButton("Hapus") { _, _ ->
                        runAdminAction {
                            request(serverUrl, "/api/admin/bots/${urlEncode(bid)}", "DELETE", authToken, null)
                        }
                    }.show()
            }.apply { layoutParams = LinearLayout.LayoutParams(0, dp(42), 1f) })
            c.addView(actions)
            body.addView(c)
        }
    }

    // ═══════════════════════ TAB: GRUP ═══════════════════════
    private fun renderGroups(body: LinearLayout) {
        body.addView(text("Pengelolaan grup", 23f, ink, true))
        body.addView(text("Verifikasi grup, kelola link undangan, atau hapus grup.", 13f, muted, false).apply { setPadding(0, dp(4), 0, dp(14)) })

        val verifiedCount = currentGroups.length().let { n -> (0 until n).count { currentGroups.getJSONObject(it).optBoolean("verified") } }
        val withInviteCount = currentGroups.length().let { n -> (0 until n).count { currentGroups.getJSONObject(it).optString("inviteCode", "").isNotEmpty() } }
        val statsCard = card()
        statsCard.addView(rowStats("Total grup", currentGroups.length().toString(), "Terverifikasi", verifiedCount.toString(), "Ada link", withInviteCount.toString()))
        body.addView(statsCard)

        val searchCard = card()
        val s = field("Cari grup (nama / ID / owner)", searchQuery, InputType.TYPE_CLASS_TEXT)
        searchCard.addView(s.first)
        val sr = row()
        sr.addView(button("Cari", green) { searchQuery = s.second.text.toString().trim(); refreshDashboard() }.apply {
            layoutParams = LinearLayout.LayoutParams(0, dp(42), 1f).apply { marginEnd = dp(6) }
        })
        sr.addView(button("Reset", green2) { searchQuery = ""; refreshDashboard() }.apply {
            layoutParams = LinearLayout.LayoutParams(0, dp(42), 1f)
        })
        searchCard.addView(sr)
        body.addView(searchCard)

        if (currentGroups.length() == 0) {
            body.addView(text("Belum ada grup.", 13f, muted, false).apply { setPadding(dp(8), dp(8), 0, 0) })
            return
        }

        for (i in 0 until minOf(currentGroups.length(), 200)) {
            val g = currentGroups.optJSONObject(i) ?: continue
            val gid = g.optString("id")
            val name = g.optString("name", "Grup")
            val verified = g.optBoolean("verified")
            val manualVerify = g.optBoolean("manualVerify")
            val ownerVer = g.optInt("ownerVer") == 1
            val inviteCode = g.optString("inviteCode", "")
            val inviteUrl = g.optString("inviteUrl", "")
            val members = g.optInt("members", 0)
            val ownerName = g.optString("ownerName", "-")

            if (searchQuery.isNotBlank()) {
                val q = searchQuery.lowercase()
                if (!name.lowercase().contains(q) && !gid.lowercase().contains(q) && !ownerName.lowercase().contains(q)) continue
            }

            val c = card()
            val nameRow = row()
            nameRow.addView(text(name, 15.5f, ink, true).apply { layoutParams = LinearLayout.LayoutParams(0, -2, 1f) })
            if (verified) {
                nameRow.addView(text("✓ emas", 12f, green2, true).apply {
                    setPadding(dp(8), dp(3), dp(8), dp(3))
                    background = GradientDrawable().apply {
                        cornerRadius = dp(10).toFloat()
                        setColor(Color.rgb(255, 245, 210))
                    }
                })
            }
            c.addView(nameRow)

            c.addView(text("$members anggota · Owner: $ownerName", 11.5f, muted, false).apply { setPadding(0, dp(3), 0, dp(4)) })

            val badges = row()
            if (ownerVer) badges.addView(badgeChip("Owner verified", Color.rgb(245, 182, 10)))
            if (manualVerify) badges.addView(badgeChip("Admin verified", green2))
            if (!verified && !ownerVer && !manualVerify) badges.addView(badgeChip("Belum verifikasi", Color.rgb(150, 160, 165)))
            if (inviteCode.isNotEmpty()) badges.addView(badgeChip("Link aktif", green2))
            c.addView(badges)

            if (inviteCode.isNotEmpty() || inviteUrl.isNotEmpty()) {
                val inviteBox = LinearLayout(this).apply {
                    orientation = LinearLayout.VERTICAL
                    setPadding(dp(10), dp(8), dp(10), dp(8))
                    background = GradientDrawable().apply {
                        setColor(Color.rgb(245, 250, 250))
                        cornerRadius = dp(10).toFloat()
                        setStroke(dp(1), line)
                    }
                }
                inviteBox.addView(text("Link undangan grup", 10f, muted, true))
                inviteBox.addView(text(if (inviteUrl.isNotBlank()) inviteUrl else "Link aktif tersimpan secara aman dan tidak dapat dibaca ulang. Tekan Reset untuk membuat link baru.", 11f, ink, false).apply { setPadding(0, dp(2), 0, dp(6)) })
                val urlRow = row()
                if (inviteUrl.isNotBlank()) {
                    urlRow.addView(button("Salin", green2) {
                        val cm = getSystemService(android.content.ClipboardManager::class.java)
                        cm.setPrimaryClip(android.content.ClipData.newPlainText("invite", inviteUrl))
                        toast("Link disalin")
                    }.apply { layoutParams = LinearLayout.LayoutParams(0, dp(36), 1f).apply { marginEnd = dp(4) } })
                    urlRow.addView(button("Buka", Color.rgb(60, 100, 160)) {
                        try { startActivity(android.content.Intent(android.content.Intent.ACTION_VIEW, android.net.Uri.parse(inviteUrl))) } catch (_: Exception) { toast("Tidak bisa buka") }
                    }.apply { layoutParams = LinearLayout.LayoutParams(0, dp(36), 1f).apply { marginEnd = dp(4) } })
                }
                urlRow.addView(button(if (inviteCode.isNotEmpty()) "Reset" else "Buat link", Color.rgb(200, 100, 30)) {
                    AlertDialog.Builder(this).setTitle("Buat ulang link undangan?")
                        .setMessage("Link lama akan dicabut. Anggota grup yang sudah ada tetap bergabung.")
                        .setNegativeButton("Batal", null)
                        .setPositiveButton("Lanjutkan") { _, _ -> resetGroupInvite(gid) }.show()
                }.apply { layoutParams = LinearLayout.LayoutParams(0, dp(36), 1f) })
                inviteBox.addView(urlRow)
                c.addView(inviteBox, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(8) })
            } else {
                c.addView(button("Buat link undangan", Color.rgb(200, 100, 30)) {
                    AlertDialog.Builder(this).setTitle("Buat link undangan?")
                        .setMessage("Link undangan baru berlaku selama 7 hari. Link hanya ditampilkan sekali.")
                        .setNegativeButton("Batal", null)
                        .setPositiveButton("Buat") { _, _ -> resetGroupInvite(gid) }.show()
                }.apply { setPadding(dp(8), dp(4), dp(8), dp(4)) })
            }

            val actions = row().apply { setPadding(0, dp(8), 0, 0) }
            actions.addView(button(
                if (verified) "Cabut verifikasi" else "Verifikasi grup",
                if (verified) danger else green2
            ) {
                val newVer = !verified
                AlertDialog.Builder(this)
                    .setTitle(if (newVer) "Verifikasi grup?" else "Cabut verifikasi?")
                    .setMessage(if (newVer) "Grup akan mendapat centang emas di semua member." else "Centang emas akan dicabut, kecuali owner masih verified.")
                    .setNegativeButton("Batal", null)
                    .setPositiveButton(if (newVer) "Verifikasi" else "Cabut") { _, _ ->
                        runAdminAction {
                            request(serverUrl, "/api/admin/groups/${urlEncode(gid)}/verify", "POST", authToken,
                                JSONObject().put("ver", newVer))
                        }
                    }.show()
            }.apply { layoutParams = LinearLayout.LayoutParams(0, dp(42), 1f).apply { marginEnd = dp(6) } })

            actions.addView(button("Hapus grup", danger) {
                AlertDialog.Builder(this)
                    .setTitle("Hapus grup?")
                    .setMessage("Grup \"$name\" dan seluruh riwayat pesan akan dihapus untuk semua member.")
                    .setNegativeButton("Batal", null)
                    .setPositiveButton("Hapus") { _, _ ->
                        runAdminAction {
                            request(serverUrl, "/api/admin/groups/${urlEncode(gid)}", "DELETE", authToken, null)
                        }
                    }.show()
            }.apply { layoutParams = LinearLayout.LayoutParams(0, dp(42), 1f) })

            c.addView(actions)
            body.addView(c)
        }
    }

    // ═══════════════════════ TAB: LAPORAN ═══════════════════════
    private fun renderReports(body: LinearLayout) {
        body.addView(text("Moderasi laporan", 23f, ink, true))
        body.addView(text("Laporan terbuka dari pengguna dan saluran.", 13f, muted, false).apply { setPadding(0, dp(4), 0, dp(14)) })

        if (currentReports.length() == 0) {
            body.addView(text("Tidak ada laporan yang menunggu.", 13f, muted, false))
            return
        }
        for (i in 0 until minOf(currentReports.length(), 100)) {
            val r = currentReports.optJSONObject(i) ?: continue
            val id = r.optString("id")
            val reporter = r.optJSONObject("reporter")?.optString("username", r.optString("reporterId", "—")) ?: r.optString("reporterId", "—")
            val tObj = r.optJSONObject("target")
            val target = tObj?.optString("username")?.takeIf { it.isNotBlank() }
                ?: tObj?.optString("name")?.takeIf { it.isNotBlank() }
                ?: r.optString("targetUserId", r.optString("channelId", "—"))
            val c = card()
            c.addView(text("${r.optString("kind", "laporan").uppercase()} · ${r.optString("reason", "Tanpa alasan")}", 14.5f, ink, true))
            c.addView(text("Pelapor: $reporter\nTarget: $target\nID: $id", 11.5f, muted, false).apply { setPadding(0, dp(5), 0, dp(8)) })
            val actions = row()
            actions.addView(button("Tinjau", green2) { reviewReport(id, "reviewing") }.apply {
                layoutParams = LinearLayout.LayoutParams(0, dp(42), 1f).apply { marginEnd = dp(4) }
            })
            actions.addView(button("Selesai", green) { reviewReport(id, "resolved") }.apply {
                layoutParams = LinearLayout.LayoutParams(0, dp(42), 1f).apply { marginEnd = dp(4) }
            })
            actions.addView(button("Abaikan", Color.rgb(100, 110, 115)) { reviewReport(id, "dismissed") }.apply {
                layoutParams = LinearLayout.LayoutParams(0, dp(42), 1f)
            })
            c.addView(actions)
            if (r.optString("kind") == "user" && tObj != null) {
                c.addView(button("Kelola tag akun", Color.rgb(65, 89, 130)) {
                    editModerationTags(tObj.optString("id"), tObj.optJSONArray("tags") ?: JSONArray())
                }.apply { layoutParams = LinearLayout.LayoutParams(-1, dp(42)).apply { topMargin = dp(6) } })
            }
            body.addView(c)
        }
    }

    private fun reviewReport(id: String, status: String) {
        runAdminAction {
            request(serverUrl, "/api/admin/reports/${urlEncode(id)}", "PATCH", authToken, JSONObject().put("status", status))
        }
    }

    private fun editModerationTags(userId: String, existing: JSONArray) {
        if (userId.isBlank()) return
        val tags = arrayOf("verified", "scam", "fake", "impersonation", "spam")
        val labels = arrayOf("Terverifikasi", "Scam / penipuan", "Akun palsu", "Penyamaran identitas", "Spam")
        val selected = BooleanArray(tags.size) { i -> (0 until existing.length()).any { existing.optString(it) == tags[i] } }
        AlertDialog.Builder(this)
            .setTitle("Tag moderasi akun")
            .setMultiChoiceItems(labels, selected) { _, which, checked -> selected[which] = checked }
            .setNegativeButton("Batal", null)
            .setPositiveButton("Simpan") { _, _ ->
                val values = JSONArray()
                tags.indices.filter { selected[it] }.forEach { values.put(tags[it]) }
                runAdminAction {
                    request(serverUrl, "/api/admin/users/${urlEncode(userId)}/tags", "PATCH", authToken, JSONObject().put("tags", values))
                }
            }
            .show()
    }

    // ═══════════════════════ TAB: SETELAN ═══════════════════════
    private fun renderSettings(body: LinearLayout) {
        body.addView(text("Konfigurasi server", 23f, ink, true))
        body.addView(text("Pendaftaran, limit, dan feature toggle.", 13f, muted, false).apply { setPadding(0, dp(4), 0, dp(14)) })

        val regOpen = currentSettings.optBoolean("registrationOpen", true)
        val maxMessage = currentSettings.optInt("maxMessageLength", 4000)
        val editMinutes = currentSettings.optInt("messageEditMinutes", 15)
        val statusHours = currentSettings.optInt("statusLifetimeHours", 24)

        val c = card()
        c.addView(text("Pendaftaran akun: " + if (regOpen) "Aktif" else "Ditutup", 14f, ink, true))
        c.addView(button(if (regOpen) "Tutup pendaftaran" else "Buka pendaftaran", if (regOpen) danger else green2) {
            runAdminAction {
                request(serverUrl, "/api/admin/settings", "PATCH", authToken, JSONObject().put("registrationOpen", !regOpen))
            }
        }.apply { setPadding(0, dp(4), 0, dp(10)) })

        val maxF = field("Batas karakter pesan (100–10000)", maxMessage.toString(), InputType.TYPE_CLASS_NUMBER)
        val editF = field("Batas edit pesan (menit, 1–120)", editMinutes.toString(), InputType.TYPE_CLASS_NUMBER)
        val stF = field("Masa berlaku status (jam, 1–168)", statusHours.toString(), InputType.TYPE_CLASS_NUMBER)
        c.addView(maxF.first); c.addView(editF.first); c.addView(stF.first)

        val featureLabels = linkedMapOf(
            "messages" to "Pesan", "groups" to "Grup", "media" to "Media",
            "calls" to "Panggilan", "statuses" to "Status", "bots" to "Bot", "stickers" to "Stiker"
        )
        val curFeatures = configData.optJSONObject("features") ?: currentSettings.optJSONObject("features") ?: JSONObject()
        val checks = linkedMapOf<String, CheckBox>()
        c.addView(text("Feature toggle", 13.5f, ink, true).apply { setPadding(0, dp(12), 0, dp(4)) })
        for ((key, label) in featureLabels) {
            val cb = CheckBox(this).apply {
                text = label; textSize = 13f; setTextColor(ink)
                isChecked = curFeatures.optBoolean(key, true)
                buttonTintList = android.content.res.ColorStateList.valueOf(green2)
            }
            checks[key] = cb; c.addView(cb)
        }

        c.addView(button("Simpan konfigurasi", green) {
            val m = maxF.second.text.toString().toIntOrNull()
            val e = editF.second.text.toString().toIntOrNull()
            val s = stF.second.text.toString().toIntOrNull()
            if (m == null || m !in 100..10000) { toast("maxMessageLength tidak valid"); return@button }
            if (e == null || e !in 1..120) { toast("messageEditMinutes tidak valid"); return@button }
            if (s == null || s !in 1..168) { toast("statusLifetimeHours tidak valid"); return@button }
            val f = JSONObject(); checks.forEach { (k, cb) -> f.put(k, cb.isChecked) }
            runAdminAction {
                request(serverUrl, "/api/admin/settings", "PATCH", authToken,
                    JSONObject().put("maxMessageLength", m)
                        .put("messageEditMinutes", e)
                        .put("statusLifetimeHours", s)
                        .put("features", f))
            }
        }.apply { setPadding(0, dp(8), 0, dp(4)) })
        body.addView(c)
    }

    // ═══════════════════════ TAB: AUDIT ═══════════════════════
    private fun renderAudit(body: LinearLayout) {
        body.addView(text("Aktivitas terbaru", 23f, ink, true))
        if (currentAudit.length() == 0) {
            body.addView(text("Belum ada aktivitas.", 13f, muted, false).apply { setPadding(0, dp(10), 0, 0) })
            return
        }
        for (i in 0 until minOf(currentAudit.length(), 100)) {
            val a = currentAudit.optJSONObject(i) ?: continue
            val c = card()
            c.addView(text(a.optString("action") + " · " + a.optString("target"), 13.5f, ink, true))
            c.addView(text(a.optString("actor") + " · " + a.optString("createdAt"), 11.5f, muted, false).apply { setPadding(0, dp(3), 0, 0) })
            body.addView(c)
        }
    }

    // ═══════════════════════ HELPERS ═══════════════════════
    private fun rowStats(label1: String, val1: String, label2: String, val2: String, label3: String, val3: String): LinearLayout {
        val r = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            layoutParams = LinearLayout.LayoutParams(-1, -2)
        }
        listOf(
            Triple(label1, val1, green),
            Triple(label2, val2, green2),
            Triple(label3, val3, Color.rgb(200, 130, 30))
        ).forEach { (label, value, color) ->
            val col = LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                layoutParams = LinearLayout.LayoutParams(0, -2, 1f)
            }
            col.addView(text(value, 18f, color, true))
            col.addView(text(label, 10.5f, muted, true).apply { setPadding(0, dp(2), 0, 0) })
            r.addView(col)
        }
        return r
    }

    private fun badgeChip(label: String, color: Int): TextView {
        return TextView(this).apply {
            text = label
            textSize = 10.5f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(color)
            setPadding(dp(8), dp(3), dp(8), dp(3))
            background = GradientDrawable().apply {
                cornerRadius = dp(8).toFloat()
                setColor(Color.argb(30, Color.red(color), Color.green(color), Color.blue(color)))
            }
            layoutParams = LinearLayout.LayoutParams(-2, -2).apply { marginEnd = dp(4); topMargin = dp(2) }
        }
    }

    private fun putConfig(partial: JSONObject) {
        request(serverUrl, "/api/admin/config", "PUT", authToken, partial)
    }

    private fun field(label: String, value: String, type: Int): Pair<LinearLayout, EditText> {
        val col = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(0, dp(7), 0, dp(7))
        }
        col.addView(text(label, 12f, muted, true).apply { setPadding(0, 0, 0, dp(5)) })
        val input = EditText(this).apply {
            setSingleLine(true); setText(value); inputType = type; textSize = 14f
            setTextColor(ink); setHintTextColor(muted)
            setPadding(dp(12), dp(11), dp(12), dp(11))
            background = GradientDrawable().apply {
                setColor(Color.rgb(250, 252, 252)); cornerRadius = dp(11).toFloat(); setStroke(dp(1), line)
            }
        }
        col.addView(input, LinearLayout.LayoutParams(-1, -2))
        return col to input
    }

    private fun card(): LinearLayout = LinearLayout(this).apply {
        orientation = LinearLayout.VERTICAL
        setPadding(dp(15), dp(15), dp(15), dp(15))
        background = GradientDrawable(GradientDrawable.Orientation.TL_BR, intArrayOf(Color.argb(238, 255, 255, 255), Color.argb(220, 245, 250, 255))).apply {
            cornerRadius = dp(22).toFloat(); setStroke(dp(1), Color.argb(190, 255, 255, 255))
        }
        elevation = dp(5).toFloat()
        layoutParams = LinearLayout.LayoutParams(-1, -2).apply { bottomMargin = dp(13) }
    }

    private fun row(gravityValue: Int = Gravity.CENTER_VERTICAL) = LinearLayout(this).apply {
        orientation = LinearLayout.HORIZONTAL; gravity = gravityValue
        layoutParams = LinearLayout.LayoutParams(-1, -2)
    }

    private fun text(value: String, size: Float, color: Int, bold: Boolean): TextView = TextView(this).apply {
        text = value; textSize = size; setTextColor(color); if (bold) setTypeface(typeface, Typeface.BOLD)
        includeFontPadding = true
    }

    private fun button(label: String, color: Int, onClick: () -> Unit): Button = Button(this).apply {
        text = label; textSize = 12f; isAllCaps = false; setTextColor(Color.WHITE)
        background = GradientDrawable().apply { setColor(color); cornerRadius = dp(11).toFloat() }
        minHeight = dp(44); setPadding(dp(10), dp(7), dp(10), dp(7))
        setOnClickListener { onClick() }
    }

    private fun space(h: Int) = View(this).apply { layoutParams = LinearLayout.LayoutParams(1, dp(h)) }
    private fun dp(v: Int) = (v * resources.displayMetrics.density).toInt()
    private fun toast(s: String) = Toast.makeText(this, s, Toast.LENGTH_LONG).show()
    private fun urlEncode(s: String) = java.net.URLEncoder.encode(s, "UTF-8")

    private fun request(base: String, route: String, method: String, token: String?, body: JSONObject?): JSONObject {
        val conn = (URL(base.trimEnd('/') + route).openConnection() as HttpURLConnection).apply {
            requestMethod = method
            connectTimeout = 10000
            readTimeout = 15000
            setRequestProperty("Accept", "application/json")
            if (token != null) setRequestProperty("Authorization", "Bearer $token")
            if (body != null) {
                doOutput = true
                setRequestProperty("Content-Type", "application/json; charset=utf-8")
            }
        }
        try {
            if (body != null) conn.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
            val code = conn.responseCode
            val stream = if (code in 200..299) conn.inputStream else conn.errorStream
            val raw = stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }.orEmpty()
            val result = try { JSONObject(raw) } catch (_: Exception) { JSONObject() }
            if (code !in 200..299) {
                val serverMessage = result.optString("error", "Permintaan ditolak server")
                val diagnostic = when (code) {
                    403 -> "Akses admin ditolak. Pastikan masuk melalui menu login panel admin dan alamat server mengarah ke backend R,K,A CHAT yang benar."
                    404 -> "Endpoint tidak ditemukan. Backend belum diperbarui atau URL server salah. Pasang backend R,K,A CHAT versi yang menyertakan Admin Panel Routes."
                    401 -> "Sesi admin tidak valid atau kedaluwarsa. Silakan login kembali."
                    else -> serverMessage
                }
                throw IOException("HTTP $code: $diagnostic")
            }
            return result
        } finally { conn.disconnect() }
    }

    private fun runAdminAction(block: () -> Unit) {
        executor.execute {
            try {
                block()
                runOnUiThread { toast("Tersimpan."); refreshDashboard() }
            } catch (e: Exception) {
                runOnUiThread { toast(e.message ?: "Tindakan gagal") }
            }
        }
    }
}