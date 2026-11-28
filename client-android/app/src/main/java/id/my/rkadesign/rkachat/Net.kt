package id.my.rkadesign.rkachat

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.util.Base64
import kotlinx.coroutines.*
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import okhttp3.*
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.concurrent.TimeUnit

/** Klien server R,K,A CHAT (WebSocket + HTTP media). Menggantikan P2P. */
object Net {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    // WebSocket client intentionally has an unlimited read timeout; media REST uses a
    // separate bounded client so a stalled upload/download cannot leave a bubble pending forever.
    private val http = OkHttpClient.Builder().pingInterval(10, TimeUnit.SECONDS).connectTimeout(8, TimeUnit.SECONDS)
        .readTimeout(0, TimeUnit.MILLISECONDS).writeTimeout(30, TimeUnit.SECONDS).build()
    private val mediaHttp = OkHttpClient.Builder()
        .connectTimeout(12, TimeUnit.SECONDS).readTimeout(35, TimeUnit.SECONDS)
        .writeTimeout(35, TimeUnit.SECONDS).callTimeout(45, TimeUnit.SECONDS).build()
    private val wake = Channel<Unit>(Channel.CONFLATED)
    private lateinit var app: Context
    @Volatile private var ws: WebSocket? = null
    @Volatile private var restJwt: String? = null
    @Volatile private var restJwtFetchedAt = 0L
    @Volatile private var restJwtAccount = ""
    private val restJwtMutex = Mutex()
    @Volatile var authed = false
    @Volatile var running = false
    val connected = MutableStateFlow(false)
    val statusText = MutableStateFlow("Belum tersambung")
    val notice = kotlinx.coroutines.flow.MutableSharedFlow<String>(extraBufferCapacity = 8)
    data class UploadProgress(val percent: Int, val state: String, val detail: String = "")
    val uploadProgress = MutableStateFlow<Map<String, UploadProgress>>(emptyMap())
    private val sendingIds = java.util.concurrent.ConcurrentHashMap.newKeySet<String>()
    private val retryingIds = java.util.concurrent.ConcurrentHashMap.newKeySet<String>()
    val devices = MutableStateFlow<List<DeviceInfo>>(emptyList())
    val streaks = MutableStateFlow<Map<String, StreakInfo>>(emptyMap())
    val pinState = MutableStateFlow(Prefs.hasPin)
    val linkEvents = kotlinx.coroutines.flow.MutableSharedFlow<JSONObject>(extraBufferCapacity = 8)
    val profilePreviews = kotlinx.coroutines.flow.MutableSharedFlow<JSONObject>(extraBufferCapacity = 8)
    val revoked = MutableStateFlow(false)
    val groupGone = MutableSharedFlow<String>(extraBufferCapacity = 4)
    @Volatile private var closedRevoked = false
    @Volatile private var stopReconnect = false
    private var attempt = 0
    private const val DEV_ID = "d836358e127f"

    private val base: String get() = BuildConfig.SERVER_BASE_URL.trimEnd('/')
    fun webUrl(path: String): String = base + (if (path.startsWith("/")) path else "/$path")
    private val wsUrl get() = base.replaceFirst("https://", "wss://").replaceFirst("http://", "ws://") + "/native"

    fun start(ctx: Context) {
        if (running) return
        if (!base.startsWith("https://")) { statusText.value = "Alamat server harus HTTPS"; return }
        running = true
        app = ctx.applicationContext
        Notif.init(app)
        try {
            val cm = app.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
            cm.registerDefaultNetworkCallback(object : ConnectivityManager.NetworkCallback() {
                override fun onAvailable(n: Network) { if (!authed) wake.trySend(Unit) }
            })
        } catch (_: Exception) {}
        scope.launch { loop() }
        scope.launch { while (true) { kotlinx.coroutines.delay(20000); try { Repo.purgeExpired() } catch (_: Exception) {} } }
    }

    fun openSocket(l: WebSocketListener): WebSocket = http.newWebSocket(Request.Builder().url(wsUrl).build(), l)

    fun reconnect() { ws?.cancel(); wake.trySend(Unit) }

    private suspend fun loop() {
        while (true) {
            val closed = CompletableDeferred<Unit>()
            statusText.value = "Menyambung…"
            try {
                ws = http.newWebSocket(Request.Builder().url(wsUrl).build(), object : WebSocketListener() {
                    override fun onOpen(webSocket: WebSocket, response: Response) { sendAuth(webSocket) }
                    override fun onMessage(webSocket: WebSocket, text: String) { scope.launch { try { handle(text) } catch (e: Exception) { e.printStackTrace() } } }
                    override fun onClosing(webSocket: WebSocket, code: Int, reason: String) { if (code == 4004) closedRevoked = true; if (code == 4008) stopReconnect = true; webSocket.close(code, null) }
                    override fun onClosed(webSocket: WebSocket, code: Int, reason: String) { if (code == 4004) closedRevoked = true; if (code == 4008) stopReconnect = true; closed.complete(Unit) }
                    override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) { statusText.value = "Gagal: tidak dapat terhubung, periksa koneksi internet"; closed.complete(Unit) }
                })
            } catch (e: Exception) { statusText.value = "Gagal: koneksi tidak dapat dibuat"; closed.complete(Unit) }
            closed.await()
            authed = false; connected.value = false
            if (closedRevoked) { closedRevoked = false; accountRevoked(); return }
            if (stopReconnect) { stopReconnect = false; statusText.value = "Akun dibatasi"; running = false; return }
            if (CallManager.busy) CallManager.fail("Koneksi ke server terputus")
            for (id in Repo.online.value) Repo.setOnline(id, false, updateLastSeen = false)
            if (!statusText.value.startsWith("Gagal") && !statusText.value.startsWith("Token")) statusText.value = "Terputus, mencoba lagi…"
            attempt++
            val d = minOf(30L, 1L shl minOf(attempt, 5))
            withTimeoutOrNull(d * 1000) { wake.receive() }
        }
    }

    private fun sendAuth(w: WebSocket) {
        val o = JSONObject().put("t", "auth").put("id", Prefs.myId).put("did", Prefs.deviceId).put("device", android.os.Build.MODEL ?: "Perangkat").put("v", Overlay.versionCode(app)).put("active", AppState.foreground)
        if (!Prefs.needProfile) {
            o.put("name", Prefs.name).put("about", Prefs.about).put("color", Prefs.color)
            thumb()?.let { o.put("photo", it) }
        }
        Prefs.token?.let { o.put("token", it) }
        w.send(o.toString())
    }

    private fun thumb(): String? = Prefs.photo?.let { p -> try { Base64.encodeToString(Bitmaps.thumbBytes(p, 128), Base64.NO_WRAP) } catch (_: Exception) { null } }

    fun raw(o: JSONObject): Boolean = out(o)

    fun setActive(v: Boolean) { out(JSONObject().put("t", "active").put("v", v)) }

    fun sendPushToken() { val t = Prefs.pushToken ?: return; scope.launch { out(JSONObject().put("t", "push_register").put("token", t)) } }
    fun updatePrivacySettings(lastSeen: String? = null, onlineStatus: String? = null, typingIndicators: Boolean? = null) {
        scope.launch {
            val req = JSONObject().put("t", "privacy_settings")
            lastSeen?.let { req.put("lastSeen", it) }
            onlineStatus?.let { req.put("onlineStatus", it) }
            typingIndicators?.let { req.put("typingIndicators", it) }
            val result = rpc(req)
            if (result == null || result.optString("t") == "err") notice.tryEmit("Pengaturan privasi gagal disimpan. Periksa koneksi lalu coba lagi.")
        }
    }
    fun updateNotificationSettings(
        enabled: Boolean? = null, messages: Boolean? = null, calls: Boolean? = null,
        reminders: Boolean? = null, showPreview: Boolean? = null
    ) {
        scope.launch {
            try {
                val values = JSONObject()
                enabled?.let { values.put("enabled", it) }
                messages?.let { values.put("messages", it) }
                calls?.let { values.put("calls", it) }
                reminders?.let { values.put("reminders", it) }
                showPreview?.let { values.put("showPreview", it) }
                apiRequest("/me/settings", "PATCH", JSONObject().put("notificationPreferences", values))
            } catch (error: Exception) {
                notice.tryEmit(error.message ?: "Pengaturan notifikasi gagal disimpan.")
            }
        }
    }
    private suspend fun syncStarredState() {
        try {
            val result = apiRequest("/starred")
            val items = result.optJSONArray("items") ?: JSONArray()
            val ids = buildSet { for (i in 0 until items.length()) items.optJSONObject(i)?.optString("messageId")?.takeIf { it.isNotBlank() }?.let(::add) }
            Repo.syncStarred(ids)
        } catch (_: Exception) { /* cache lokal dipertahankan sampai sinkronisasi berikutnya */ }
    }
    fun reconnectIfNeeded() { if (!authed) wake.trySend(Unit) }

    fun sendRaw(o: JSONObject) { scope.launch { out(o) } }
    private fun out(o: JSONObject): Boolean = authed && ws?.send(o.toString()) == true

    private val rpcPending = java.util.concurrent.ConcurrentHashMap<String, CompletableDeferred<JSONObject>>()
    private var rpcSeq = 0
    suspend fun rpc(o: JSONObject, timeoutMs: Long = 15000): JSONObject? {
        val rid = "c${++rpcSeq}"; o.put("rid", rid)
        val d = CompletableDeferred<JSONObject>(); rpcPending[rid] = d
        if (!out(o)) { rpcPending.remove(rid); return null }
        return withTimeoutOrNull(timeoutMs) { d.await() }.also { if (it == null) rpcPending.remove(rid) }
    }

    private suspend fun handle(text: String) {
        val o = JSONObject(text)
        o.optString("rid").takeIf { it.isNotEmpty() }?.let { rpcPending.remove(it)?.complete(o) }
        when (o.getString("t")) {
            "authok" -> {
                Prefs.token = o.getString("token")
                Prefs.deviceId = o.optString("did", Prefs.deviceId)
                restJwt = null; restJwtFetchedAt = 0L; restJwtAccount = ""
                CallManager.configureIceServers(o.optJSONArray("ice_servers"))
                Prefs.hasPin = o.optBoolean("has_pin"); pinState.value = Prefs.hasPin
                o.optJSONObject("me")?.let { Prefs.ver = it.optInt("ver") == 1 }
                o.optJSONObject("privacy")?.let { privacy ->
                    Prefs.lastSeenVisibility = privacy.optString("lastSeen", Prefs.lastSeenVisibility)
                    Prefs.onlineStatusVisibility = privacy.optString("onlineStatus", Prefs.onlineStatusVisibility)
                    Prefs.typingIndicators = privacy.optBoolean("typingIndicators", Prefs.typingIndicators)
                }
                o.optJSONObject("notifications")?.let { notifications ->
                    Prefs.notificationsEnabled = notifications.optBoolean("enabled", true)
                    Prefs.messageNotifications = notifications.optBoolean("messages", true)
                    Prefs.callNotifications = notifications.optBoolean("calls", true)
                    Prefs.reminderNotifications = notifications.optBoolean("reminders", true)
                    Prefs.pushPreviewEnabled = notifications.optBoolean("showPreview", false)
                    Prefs.hideNotif = !Prefs.pushPreviewEnabled
                }
                if (Prefs.needProfile) { o.optJSONObject("me")?.let { adoptProfile(it) }; Prefs.needProfile = false }
                authed = true; connected.value = true; attempt = 0
                // Do not leave the previous account's in-memory UI state visible after an account switch.
                Repo.openChat = null
                streaks.value = emptyMap()
                Repo.typing.value = emptyMap()
                Channels.mine.value = emptyList()
                Channels.viewing = null
                statusText.value = "Tersambung"
                // ★ Server hanya kirim developer (dan kadang beberapa profil) di users.
                val users = o.optJSONArray("users") ?: JSONArray()
                val onlineIds = HashSet<String>()
                for (i in 0 until users.length()) { val u = users.getJSONObject(i); applyUser(u); if (u.optBoolean("online") && u.getString("id") != Prefs.myId) onlineIds.add(u.getString("id")) }
                Repo.online.value = onlineIds
                setActive(AppState.foreground)
                syncGroups()
                sendPushToken()
                scope.launch { syncStarredState() }
                flushPending()
                requestSync()
                Channels.refreshMine()
            }
            "ch_post", "ch_upd", "ch_post_del", "ch_info", "ch_left" -> Channels.onEvent(app, o)
            "config" -> Overlay.onConfig(app, o)
            "notice" -> o.optJSONObject("n")?.let { Overlay.onNotice(app, it) }
            "maintenance" -> Overlay.onMaintenance(o)
            "banned" -> Overlay.onBanned(o)
            "err" -> {
                val code = o.optString("code")
                if (code == "restricted") notice.tryEmit(when (o.optString("feature")) { "media" -> "Kirim media dinonaktifkan untuk akunmu"; "call" -> "Panggilan dinonaktifkan untuk akunmu"; "group" -> "Fitur grup dinonaktifkan untuk akunmu"; "bot" -> "Asisten R,K,A CHAT dinonaktifkan untuk akunmu"; "status" -> "Status dinonaktifkan untuk akunmu"; "stickers" -> "Stiker dinonaktifkan untuk akunmu"; else -> "Pengiriman pesan dinonaktifkan untuk akunmu" })
                if (code == "deleted" || code == "renamed") accountRevoked()
                if (code == "banned") { stopReconnect = true }
                if (code == "notadmin") notice.tryEmit("Hanya admin yang dapat melakukan ini")
                if (code == "notallowed") notice.tryEmit("Tindakan tidak diizinkan")
                if (code == "nouser") notice.tryEmit("ID tidak ditemukan")
                if (code == "ratelimit") notice.tryEmit("Terlalu banyak percobaan, coba lagi nanti")
                if (code == "badtoken") { statusText.value = "Token ditolak server (akun sudah dipakai perangkat lain?)"; ws?.close(1000, "badtoken") }
            }
            "user" -> { applyUser(o.getJSONObject("u")); if (o.optBoolean("added")) notice.tryEmit("Kontak ditambahkan: " + o.getJSONObject("u").optString("name")) }
            "profile_preview" -> o.optJSONObject("u")?.let { profilePreviews.tryEmit(it) }
            "presence" -> {
                val id = o.getString("id")
                if (id != Prefs.myId) {
                    if (o.optBoolean("hiddenOnline")) Repo.setOnline(id, false, updateLastSeen = false)
                    else Repo.setOnline(id, o.optBoolean("online"))
                    if (o.optBoolean("hiddenSeen")) Repo.clearSeen(id)
                    else if (o.has("seen")) Repo.updateSeen(id, o.optLong("seen"))
                }
            }
            "privacy_settings_ok" -> o.optJSONObject("settings")?.let { privacy ->
                Prefs.lastSeenVisibility = privacy.optString("lastSeen", Prefs.lastSeenVisibility)
                Prefs.onlineStatusVisibility = privacy.optString("onlineStatus", Prefs.onlineStatusVisibility)
                Prefs.typingIndicators = privacy.optBoolean("typingIndicators", Prefs.typingIndicators)
                notice.tryEmit("Pengaturan privasi diperbarui")
            }
            "star_event" -> Repo.setStarred(o.optString("mid"), o.optBoolean("starred"))
            "pin_event" -> Repo.setPinned(o.optString("mid"), o.optBoolean("pinned"))
            "pin_ok" -> { val h = o.optBoolean("has"); Prefs.hasPin = h; pinState.value = h; notice.tryEmit(if (h) "PIN pemulihan tersimpan" else "PIN pemulihan dihapus") }
            "pin_fail" -> notice.tryEmit(when (o.optString("reason")) {
                "format" -> "PIN harus 6 angka"
                "locked" -> "Terlalu banyak salah. Coba lagi dalam ${(o.optInt("wait") + 59) / 60} menit"
                else -> "PIN lama salah" + (if (o.has("left")) " (sisa ${o.optInt("left")} percobaan)" else "")
            })
            "blocks" -> { val a = o.getJSONArray("list"); Prefs.blocked = (0 until a.length()).map { a.getString(it) }.toSet(); Repo.notifyChange() }
            "report_ok" -> notice.tryEmit("Laporan terkirim. Terima kasih.")
            "groups" -> { val a = o.getJSONArray("list"); for (i in 0 until a.length()) applyGroup(a.getJSONObject(i)) }
            "group" -> applyGroup(o.getJSONObject("g"))
            "group_removed" -> { val gid = o.getString("id"); if (Repo.openChat == gid) groupGone.tryEmit(gid); Repo.deleteContact(gid); notice.tryEmit(if (o.optBoolean("deleted")) "Grup dihapus" else "Kamu tidak lagi berada di grup") }
            "account_deleted" -> accountRevoked()
            "batch" -> {
                val first = Prefs.lastSync == 0L
                val ms = o.getJSONArray("msgs")
                for (i in 0 until ms.length()) applyMsg(ms.getJSONObject(i), notify = !first)
                val st = o.getJSONArray("statuses")
                for (i in 0 until st.length()) applyStatus(st.getJSONObject(i))
                val ss = o.optJSONArray("streaks")
                if (ss != null) for (i in 0 until ss.length()) applyStreak(ss.getJSONObject(i))
                if (o.optBoolean("more")) requestSync()
            }
            "msg" -> applyMsg(o.getJSONObject("m"), notify = true)
            "ack" -> { val mid = o.getString("id"); Repo.updateStatus(mid, o.getInt("s")); setUploadProgress(mid, null) }
            "typing" -> Repo.setTyping(o.getString("chat"), o.getString("from"), o.optBoolean("rec"))
            "status" -> applyStatus(o.getJSONObject("s"))
            "streak" -> applyStreak(o.optJSONObject("s") ?: JSONObject())
            "devices" -> { val a = o.getJSONArray("list"); devices.value = (0 until a.length()).map { val d = a.getJSONObject(it); DeviceInfo(d.getString("did"), d.optString("name"), d.optLong("created"), d.optLong("seen"), d.optBoolean("current"), d.optBoolean("online")) } }
            "link_info", "link_result" -> linkEvents.tryEmit(o)
            "timers" -> { val mp = o.getJSONObject("map"); Prefs.timers = mp.keys().asSequence().associateWith { mp.getInt(it) }; Repo.notifyChange() }
            "timer" -> { val cur = Prefs.timers.toMutableMap(); val sec = o.getInt("sec"); if (sec == 0) cur.remove(o.getString("chat")) else cur[o.getString("chat")] = sec; Prefs.timers = cur; Repo.notifyChange() }
            "rich" -> Rich.onState(o.getString("id"), o.getJSONObject("st"))
            "call_invite", "call_ringing", "call_accept", "call_reject", "call_end", "call_sdp", "call_ice" -> CallManager.onSignal(o)
        }
    }

    private fun applyStreak(st: JSONObject) {
        val chat = st.optString("chat")
        if (chat.isBlank()) return
        val todayMine = st.optBoolean("todayMine")
        val todayPeer = st.optBoolean("todayPeer")
        val senderCount = st.optJSONArray("todaySenders")?.length() ?: ((if (todayMine) 1 else 0) + (if (todayPeer) 1 else 0))
        val lastDay = st.optString("lastCompletedDay").takeIf { it.isNotBlank() && it != "null" }
        val cur = streaks.value.toMutableMap()
        cur[chat] = StreakInfo(st.optInt("count"), todayMine, todayPeer, senderCount, lastDay, st.optString("updatedAt"))
        streaks.value = cur
    }

    private fun requestSync() { out(JSONObject().put("t", "sync").put("since", Prefs.lastSync)) }

    private fun adoptProfile(me: JSONObject) {
        Prefs.name = me.optString("name", Prefs.name); Prefs.about = me.optString("about", Prefs.about); Prefs.color = me.optInt("color", Prefs.color)
        val pic = me.optString("photo")
        if (pic.isNotEmpty()) try {
            val f = File(Repo.avatarDir(), "me_${System.currentTimeMillis()}.jpg"); f.writeBytes(Base64.decode(pic, Base64.DEFAULT)); Prefs.photo = f.absolutePath
        } catch (_: Exception) {}
    }

    private fun accountRevoked() {
        restJwt = null; restJwtFetchedAt = 0L; restJwtAccount = ""
        statusText.value = "Sesi berakhir"
        scope.launch(Dispatchers.IO) {
            Repo.wipe()
            Prefs.resetAccount()
            try { Repo.init(app) } catch (_: Exception) {}   // ★ reinit DB dengan myId baru
            revoked.value = true
        }
        try { ChatService.stop(app) } catch (_: Exception) {}
        running = false
    }

    val cbMap = java.util.concurrent.ConcurrentHashMap<String, String>()

    private fun applyUser(u: JSONObject) {
        val id = u.getString("id")
        if (id == Prefs.myId) {
            if (u.has("ver")) Prefs.ver = u.optInt("ver") == 1
            if (!Prefs.needProfile) return
            adoptProfile(u); return
        }
        Repo.upsertPeer(id, u.optString("name", "Pengguna"), u.optString("about"), u.optInt("color", Palette.avatar[0]), null, 0, u.optString("photo").ifEmpty { null }, if (u.has("ver")) u.optInt("ver") == 1 else null, if (u.has("vnote")) u.optString("vnote") else null, if (u.has("bot")) u.optInt("bot") == 1 else null, if (u.has("shop")) u.optInt("shop") == 1 else null)
        val seen = u.optLong("seen"); if (seen > 0) Repo.updateSeen(id, seen)
    }

    private fun applyGroup(g: JSONObject) {
        val id = g.getString("id")
        val arr = g.getJSONArray("members")
        val real = (0 until arr.length()).map { arr.getString(it) }.filter { it != Prefs.myId }
        // ★ Grup boleh punya placeholder anggota, tapi JANGAN bikin kontak masuk daftar "Pengguna" kecuali developer
        real.forEach { if (it == DEV_ID) Repo.ensurePlaceholder(it) }
        val old = Repo.contact(id)
        val ro = g.optJSONObject("roles"); val roles = HashMap<String, String>()
        ro?.keys()?.forEach { roles[it] = ro.optString(it, "member") }
        var photo = old?.photo
        if (g.has("photo")) {
            val pic = g.optString("photo")
            if (pic.isEmpty()) photo = null else try {
                val f = File(Repo.avatarDir(), "grp_$id.jpg"); f.writeBytes(Base64.decode(pic.substringAfter("base64,"), Base64.DEFAULT)); photo = f.absolutePath
            } catch (_: Exception) {}
        }
        Repo.saveContact(Contact(id, g.optString("name", "Grup"), "", g.optInt("color", Palette.avatar[0]), photo, false, true, real.distinct(), null, 0,
            old?.lastSeen ?: Repo.now(), old?.pinned ?: false, old?.muted ?: false, old?.archived ?: false, roles, g.optInt("ver") == 1, g.optString("vnote")))
    }

    private suspend fun applyStatus(s: JSONObject) {
        val id = s.getString("id")
        if (s.optBoolean("deleted")) { Repo.deleteStatus(id); return }
        val author = s.getString("author")
        // Server hanya mengirim story yang lolos audience control; jangan buang story
        // publik dari non-kontak di sisi Android karena itu merusak parity Web/Native.
        val k = s.optInt("k"); var media: String? = null
        if (k > 0 && s.optString("media").isNotEmpty() && s.optString("media") != "null") media = fetchMedia(s.getString("media"), when (k) { 1 -> ".jpg"; 2 -> ".m4a"; else -> ".mp4" })
        Repo.insertStatus(StatusItem(id, author, s.optString("text"), s.optInt("color"), s.getLong("ts"), author == Prefs.myId, k, media, s.optLong("dur"),
            s.optString("musicTitle"), s.optString("musicArtist"), s.optString("musicUrl"), s.optString("musicProvider")))
        bumpSync(s.optLong("upd"))
    }

    private fun bumpSync(upd: Long) { if (upd > Prefs.lastSync) Prefs.lastSync = upd }

    private fun canAutoDownloadMedia(): Boolean {
        return try {
            val cm = app.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
            val network = cm.activeNetwork ?: return false
            val caps = cm.getNetworkCapabilities(network) ?: return false
            when {
                caps.hasTransport(android.net.NetworkCapabilities.TRANSPORT_WIFI) || caps.hasTransport(android.net.NetworkCapabilities.TRANSPORT_ETHERNET) -> Prefs.autoDownloadWifi
                caps.hasTransport(android.net.NetworkCapabilities.TRANSPORT_CELLULAR) -> Prefs.autoDownloadMobile
                else -> false
            }
        } catch (_: Exception) { false }
    }

    private suspend fun applyMsg(m: JSONObject, notify: Boolean) {
        val id = m.getString("id")
        val chat = m.getString("chat"); val sender = m.getString("sender")
        val mine = sender == Prefs.myId
        val isGroup = m.optBoolean("g")
        val deleted = m.optBoolean("deleted")
        val s = if (m.isNull("s")) 0 else m.optInt("s")
        val body = m.optString("body"); val edited = m.optBoolean("edited"); val reactions = m.optString("reactions", "{}")
        val ex = Repo.msg(id)
        if (ex == null) {
            // ★ PRIVASI: abaikan pesan dari user non-kontak (kecuali developer & grup)
            if (!mine && !isGroup && sender != DEV_ID && Repo.contact(sender) == null) return

            if (isGroup) {
                if (Repo.contact(chat) == null) Repo.saveContact(Contact(chat, "Grup", "", Palette.avatar[1], null, false, true, emptyList(), null, 0, Repo.now(), false, false, false))
                // anggota grup tidak perlu jadi kontak global kecuali developer
                if (sender == DEV_ID && Repo.contact(DEV_ID) == null) Repo.ensurePlaceholder(DEV_ID)
            } else {
                if (Repo.contact(chat) == null) Repo.ensurePlaceholder(chat)
            }

            val type = m.optInt("k")
            var media: String? = null
            val onceFlag = m.optInt("once"); val viewed = m.optBoolean("viewed")
            if (type != 0 && !deleted && !viewed && !(mine && onceFlag != 0) && m.optString("media").isNotEmpty() && (mine || canAutoDownloadMedia())) media = download(m.getString("media"), extFor(type, body))
            val reading = !mine && Repo.openChat == chat
            val status = if (mine) maxOf(1, s) else if (reading) 3 else 2
            val inserted = Repo.insertMsg(Msg(id, chat, sender, type, body, media, m.optLong("dur"), m.optLong("ts", Repo.now()), status,
                m.optString("reply").ifEmpty { null }, false, false, false, "{}", m.optBoolean("fwd"), Repo.now(), if (reading) Repo.now() else 0,
                if (onceFlag == 0) 0 else if (viewed) 2 else 1, m.optLong("exp"), m.optBoolean("pinned")))
            if (inserted) Repo.applyRemote(id, body, edited, deleted, reactions)
            Repo.setPinned(id, m.optBoolean("pinned"))
            if (inserted && !mine) {
                out(JSONObject().put("t", if (reading) "read" else "recv").put("ids", JSONArray().put(id)))
                if (notify && !deleted) Notif.showMessage(app, chat)
            }
        } else {
            Repo.applyRemote(id, body, edited, deleted, reactions)
            Repo.setPinned(id, m.optBoolean("pinned"))
            if (m.optInt("once") != 0 && m.optBoolean("viewed") && ex.once != 2) Repo.markOnceOpened(id)
            if (s > 0) Repo.updateStatus(id, s)
        }
        bumpSync(m.optLong("upd"))
    }

    /**
     * Native device credentials are not JWTs. Exchange them for a short-lived
     * user JWT before calling regular REST routes; never send the raw device
     * token to endpoints that expect a browser/user JWT.
     */
    private suspend fun restAuthorization(): String = withContext(Dispatchers.IO) {
        restJwtMutex.withLock {
            val uid = Prefs.myId
            val deviceToken = Prefs.token ?: throw java.io.IOException("Sesi belum aktif. Silakan login kembali.")
            val did = Prefs.deviceId
            val cached = restJwt
            if (!cached.isNullOrBlank() && restJwtAccount == uid && System.currentTimeMillis() - restJwtFetchedAt < 6L * 24 * 60 * 60 * 1000) {
                return@withLock "Bearer $cached"
            }
            val body = JSONObject().put("deviceName", "R,K,A CHAT Android · ${android.os.Build.MODEL ?: "Android"}")
                .toString().toRequestBody("application/json; charset=utf-8".toMediaType())
            val request = Request.Builder().url(webUrl("/api/auth/native-exchange"))
                .header("Authorization", "Bearer $uid:$deviceToken:$did").post(body).build()
            http.newCall(request).execute().use { response ->
                val raw = response.body?.string().orEmpty()
                val json = try { JSONObject(raw) } catch (_: Exception) { JSONObject() }
                val jwt = json.optString("token")
                if (!response.isSuccessful || jwt.isBlank()) throw java.io.IOException(json.optString("error").ifBlank { "Sesi REST tidak dapat diperbarui (${response.code})" })
                restJwt = jwt; restJwtFetchedAt = System.currentTimeMillis(); restJwtAccount = uid
                "Bearer $jwt"
            }
        }
    }

    /** Authenticated REST helper shared by native parity screens. */
    suspend fun apiRequest(path: String, method: String = "GET", body: JSONObject? = null): JSONObject = withContext(Dispatchers.IO) {
        val authorization = restAuthorization()
        val url = webUrl(if (path.startsWith("/api/")) path else "/api/$path")
        val requestBody = body?.toString()?.toRequestBody("application/json; charset=utf-8".toMediaType())
        val builder = Request.Builder().url(url).header("Authorization", authorization).header("X-RKA-Client-Version", "391")
        when (method.uppercase()) {
            "GET" -> builder.get()
            "POST" -> builder.post(requestBody ?: "{}".toRequestBody("application/json; charset=utf-8".toMediaType()))
            "PUT" -> builder.put(requestBody ?: "{}".toRequestBody("application/json; charset=utf-8".toMediaType()))
            "PATCH" -> builder.patch(requestBody ?: "{}".toRequestBody("application/json; charset=utf-8".toMediaType()))
            "DELETE" -> if (requestBody == null) builder.delete() else builder.delete(requestBody)
            else -> throw IllegalArgumentException("HTTP method tidak didukung")
        }
        http.newCall(builder.build()).execute().use { response ->
            val raw = response.body?.string().orEmpty()
            val json = try { JSONObject(raw) } catch (_: Exception) { JSONObject() }
            if (!response.isSuccessful) throw java.io.IOException(json.optString("error").ifBlank { "Permintaan gagal (${response.code})" })
            json
        }
    }

    /** Download a JWT-protected media item for a native preview or external document viewer. */
    suspend fun downloadMediaFile(mediaId: String, originalName: String): File = withContext(Dispatchers.IO) {
        require(mediaId.matches(Regex("[A-Za-z0-9_-]{3,120}"))) { "ID media tidak valid." }
        val authorization = restAuthorization()
        val safeName = originalName.substringAfterLast('/').substringAfterLast('\\')
            .replace(Regex("[^A-Za-z0-9._-]"), "_").take(100).ifBlank { "document.bin" }
        val documentsDir = File(app.cacheDir, "documents").also { it.mkdirs() }
        val target = File(documentsDir, "preview_${mediaId}_$safeName")
        if (target.isFile && target.length() > 0L) return@withContext target
        val request = Request.Builder().url(webUrl("/api/media/$mediaId")).header("Authorization", authorization).get().build()
        mediaHttp.newCall(request).execute().use { response ->
            if (!response.isSuccessful) throw java.io.IOException("Dokumen gagal diunduh (${response.code}).")
            val tmp = File(target.parentFile, target.name + ".part")
            try {
                tmp.outputStream().use { output -> response.body?.byteStream()?.copyTo(output) ?: throw java.io.IOException("Isi dokumen kosong.") }
                if (!tmp.renameTo(target)) throw java.io.IOException("File preview tidak dapat disimpan.")
            } finally { tmp.delete() }
        }
        target
    }

    private fun authHeader() = "Bearer ${Prefs.myId}:${Prefs.token ?: ""}:${Prefs.deviceId}"

    private fun setUploadProgress(id: String, value: UploadProgress?) {
        synchronized(uploadProgress) {
            val next = uploadProgress.value.toMutableMap()
            if (value == null) next.remove(id) else next[id] = value
            uploadProgress.value = next
        }
    }

    private class UploadHttpException(message: String, val retryable: Boolean) : java.io.IOException(message)

    private fun <T> withUploadRetry(label: String, block: () -> T): T {
        var attemptNo = 0
        while (true) {
            try { return block() }
            catch (error: Exception) {
                val retryable = error !is UploadHttpException || error.retryable
                if (!retryable || attemptNo >= 3) throw error
                val waitMs = longArrayOf(450, 1000, 2100)[attemptNo.coerceAtMost(2)]
                attemptNo++
                Thread.sleep(waitMs)
            }
        }
    }

    private fun executeUploadJson(request: Request, label: String): JSONObject = withUploadRetry(label) {
        mediaHttp.newCall(request).execute().use { response ->
            val raw = response.body?.string().orEmpty()
            val json = try { JSONObject(raw) } catch (_: Exception) { JSONObject() }
            if (!response.isSuccessful) {
                val retryable = response.code == 408 || response.code == 425 || response.code == 429 || response.code in 500..599
                throw UploadHttpException(json.optString("error").ifBlank { "$label gagal (HTTP ${response.code})" }, retryable)
            }
            json
        }
    }

    private fun download(mid: String, ext: String): String? = try {
        val request = Request.Builder().url("$base/media/$mid").header("Authorization", authHeader()).build()
        mediaHttp.newCall(request).execute().use { response ->
            if (!response.isSuccessful) null else {
                val f = File(Repo.mediaDir(), mid + ext)
                val tmp = File(f.parentFile, f.name + ".part")
                try {
                    tmp.outputStream().use { output -> response.body?.byteStream()?.copyTo(output) ?: throw java.io.IOException("Media kosong.") }
                    if (!tmp.renameTo(f)) throw java.io.IOException("File media tidak dapat disimpan.")
                    f.absolutePath
                } finally { tmp.delete() }
            }
        }
    } catch (error: Exception) { notice.tryEmit(error.message ?: "Media gagal diunduh. Ketuk untuk mencoba lagi."); null }

    /** Upload resumable 2 MiB chunks. Every request is bounded and idempotently retryable. */
    fun uploadFile(id: String, path: String): Boolean {
        setUploadProgress(id, UploadProgress(0, "uploading", "Menyiapkan media"))
        return try {
            val file = File(path)
            if (!file.isFile || file.length() <= 0L) throw java.io.IOException("File media kosong atau tidak ditemukan.")
            val auth = authHeader()
            val mime = android.webkit.MimeTypeMap.getSingleton().getMimeTypeFromExtension(file.extension.lowercase()) ?: "application/octet-stream"
            val initBody = JSONObject().put("mediaId", id).put("fileName", file.name).put("mime", mime).put("totalBytes", file.length())
                .toString().toRequestBody("application/json; charset=utf-8".toMediaType())
            val initRequest = Request.Builder().url("$base/api/media/uploads/init").header("Authorization", auth).post(initBody).build()
            val init = executeUploadJson(initRequest, "Memulai upload")
            if (init.optBoolean("completed")) {
                val ok = init.optJSONObject("media")?.optString("id") == id
                if (!ok) throw java.io.IOException("ID media yang selesai tidak cocok.")
                setUploadProgress(id, UploadProgress(100, "complete", "Media siap dikirim"))
                return true
            }
            val upload = init.optJSONObject("upload") ?: throw java.io.IOException("Server tidak mengirim sesi upload.")
            val uploadId = upload.optString("id")
            val chunkBytes = upload.optInt("chunkBytes", 0)
            val totalChunks = upload.optInt("totalChunks", 0)
            var nextIndex = upload.optInt("nextIndex", 0)
            if (uploadId.isBlank() || chunkBytes !in 1..(2 * 1024 * 1024) || totalChunks <= 0 || nextIndex !in 0..totalChunks) throw java.io.IOException("Metadata sesi upload tidak valid.")
            setUploadProgress(id, UploadProgress(((file.length() - (totalChunks - nextIndex).coerceAtLeast(0) * chunkBytes) * 100 / file.length()).toInt().coerceIn(0, 99), "uploading", "Mengunggah media"))
            java.io.RandomAccessFile(file, "r").use { input ->
                while (nextIndex < totalChunks) {
                    val currentIndex = nextIndex
                    val offset = currentIndex.toLong() * chunkBytes.toLong()
                    val count = minOf(chunkBytes.toLong(), file.length() - offset).toInt()
                    if (count <= 0) throw java.io.IOException("Ukuran bagian media tidak valid.")
                    val chunk = ByteArray(count)
                    input.seek(offset); input.readFully(chunk)
                    val chunkRequest = Request.Builder().url("$base/api/media/uploads/$uploadId/chunks/$currentIndex")
                        .header("Authorization", auth)
                        .put(chunk.toRequestBody("application/octet-stream".toMediaType())).build()
                    val chunkResult = executeUploadJson(chunkRequest, "Mengunggah bagian ${currentIndex + 1}")
                    val serverNext = chunkResult.optInt("nextIndex", currentIndex + 1)
                    if (serverNext <= currentIndex || serverNext > totalChunks) throw java.io.IOException("Server mengembalikan posisi upload yang tidak valid.")
                    nextIndex = serverNext
                    val percent = (minOf(file.length(), nextIndex.toLong() * chunkBytes) * 100L / file.length()).toInt().coerceIn(0, 99)
                    setUploadProgress(id, UploadProgress(percent, "uploading", "Mengunggah media"))
                }
            }
            val completeBody = JSONObject().toString().toRequestBody("application/json; charset=utf-8".toMediaType())
            val completeRequest = Request.Builder().url("$base/api/media/uploads/$uploadId/complete")
                .header("Authorization", auth).post(completeBody).build()
            val result = executeUploadJson(completeRequest, "Menyelesaikan upload")
            val ok = result.optJSONObject("media")?.optString("id") == id
            if (!ok) throw java.io.IOException("Server belum mengonfirmasi media selesai.")
            setUploadProgress(id, UploadProgress(100, "complete", "Media siap dikirim"))
            true
        } catch (error: Exception) {
            val message = error.message?.take(160).orEmpty().ifBlank { "Koneksi upload terputus." }
            setUploadProgress(id, UploadProgress(0, "failed", message))
            notice.tryEmit("Upload gagal: $message. R,K,A CHAT akan mencoba ulang otomatis.")
            false
        }
    }

    fun fetchMedia(mid: String, ext: String): String? {
        val f = File(Repo.mediaDir(), mid + ext); if (f.exists() && f.length() > 0) return f.absolutePath
        return download(mid, ext)
    }

    private fun upload(m: Msg): Boolean = m.media?.let { uploadFile(m.id, it) } ?: false

    private fun isBotChat(chat: String) = chat != BOT_ASISTEN && Repo.contact(chat)?.isBot == true

    private fun sendOut(m: Msg): Boolean {
        if (!authed || !sendingIds.add(m.id)) return false
        try {
            val c = Repo.contact(m.chat) ?: return false
            if (m.media != null && !upload(m)) return false
            val o = JSONObject().put("id", m.id).put("to", m.chat).put("g", c.isGroup).put("k", m.type).put("body", m.body)
                .put("dur", m.dur).put("ts", m.ts).put("fwd", m.fwd)
            if (m.once == 1) o.put("once", true)
            cbMap[m.id]?.let { o.put("cb", it) }
            if (m.media != null) o.put("media", m.id)
            m.replyTo?.let { o.put("reply", it) }
            val ok = out(JSONObject().put("t", "send").put("m", o))
            if (ok && m.once == 1 && m.media != null) Repo.dropMedia(m.id)
            return ok
        } finally { sendingIds.remove(m.id) }
    }

    private fun schedulePendingRetry(messageId: String) {
        if (!retryingIds.add(messageId)) return
        scope.launch {
            try {
                val delays = longArrayOf(1500, 4000, 9000)
                for (wait in delays) {
                    delay(wait)
                    if (!authed) continue // reconnect handler will call flushPending()
                    val message = Repo.msg(messageId) ?: return@launch
                    if (message.status > 0 || message.deleted) return@launch
                    if (sendOut(message)) return@launch
                }
                val current = Repo.msg(messageId)
                if (current?.status == 0 && current.media != null) {
                    val state = uploadProgress.value[messageId]
                    if (state?.state == "failed") notice.tryEmit("Media belum terkirim. Ketuk status upload di pesan untuk mencoba lagi.")
                }
            } finally { retryingIds.remove(messageId) }
        }
    }

    fun retryPendingMessage(messageId: String) {
        val message = Repo.msg(messageId) ?: return
        if (message.status > 0 || message.deleted) return
        schedulePendingRetry(messageId)
    }

    fun dispatch(m: Msg) {
        scope.launch {
            val c = Repo.contact(m.chat) ?: return@launch
            if (!c.isGroup && isBotChat(c.id)) { Repo.updateStatus(m.id, 1); return@launch }
            val sent = sendOut(m)
            if (!sent && m.media != null && authed) schedulePendingRetry(m.id)
        }
    }

    private fun flushPending() {
        for (m in Repo.pendingAll()) {
            val sent = sendOut(m)
            if (!sent && m.media != null && authed) schedulePendingRetry(m.id)
        }
    }

    fun syncGroups() {
        if (!authed) return
        for (c in Repo.allContacts()) if (c.isGroup && c.host == "pending") {
            val mem = JSONArray(c.members.filter { Repo.contact(it)?.isBot != true })
            out(JSONObject().put("t", "group_create").put("id", c.id).put("name", c.name).put("color", c.color).put("members", mem))
        }
    }

    fun extFor(type: Int, body: String): String = when (type) {
        1 -> ".jpg"; 2 -> ".m4a"; 3 -> ".mp4"; 6 -> if (body.startsWith("gif")) ".gif" else if (body.startsWith("png")) ".png" else ".webp"
        else -> { val e = body.substringAfterLast('.', "").filter { it.isLetterOrDigit() }.take(8); if (e.isEmpty()) ".bin" else ".$e" }
    }

    fun sendOnceOpen(id: String) { scope.launch { out(JSONObject().put("t", "once_open").put("id", id)) } }
    fun requestDevices() { scope.launch { out(JSONObject().put("t", "devices_list")) } }
    fun revokeDevice(did: String) { scope.launch { out(JSONObject().put("t", "device_revoke").put("did", did)) } }
    fun linkLookup(code: String) { scope.launch { if (!out(JSONObject().put("t", "link_lookup").put("code", code))) notice.tryEmit("Belum tersambung ke server") } }
    fun linkApprove(code: String) { scope.launch { out(JSONObject().put("t", "link_approve").put("code", code)) } }

    fun groupAdd(gid: String, ids: List<String>) { scope.launch { out(JSONObject().put("t", "group_add").put("gid", gid).put("members", JSONArray(ids))) } }
    fun groupRemove(gid: String, uid: String) { scope.launch { out(JSONObject().put("t", "group_remove").put("gid", gid).put("uid", uid)) } }
    fun groupRole(gid: String, uid: String, role: String) { scope.launch { out(JSONObject().put("t", "group_role").put("gid", gid).put("uid", uid).put("role", role)) } }
    fun groupLeave(gid: String) { scope.launch { out(JSONObject().put("t", "group_leave").put("gid", gid)) } }
    suspend fun createGroupInviteLink(gid: String): String? = withContext(Dispatchers.IO) {
        val nativeToken = Prefs.token ?: return@withContext null
        val body = JSONObject().put("expiresHours", 168).put("maxUses", 0).toString().toRequestBody("application/json; charset=utf-8".toMediaType())
        val request = Request.Builder().url(base + "/api/native/groups/${java.net.URLEncoder.encode(gid, "UTF-8")}/invites")
            .header("Authorization", "Bearer ${Prefs.myId}:$nativeToken:${Prefs.deviceId}").post(body).build()
        try {
            http.newCall(request).execute().use { response ->
                if (!response.isSuccessful) return@withContext null
                JSONObject(response.body?.string().orEmpty()).optJSONObject("invite")?.optString("url")?.takeIf { it.startsWith("https://") }
            }
        } catch (_: Exception) { null }
    }
    fun groupEdit(gid: String, name: String?, photoB64: String?) {
        scope.launch { val o = JSONObject().put("t", "group_edit").put("gid", gid); name?.let { o.put("name", it) }; photoB64?.let { o.put("photo", it) }; out(o) }
    }
    fun logout() { scope.launch { out(JSONObject().put("t", "device_logout")); delay(400); accountRevoked() } }
    fun deleteAccount() { scope.launch { if (!out(JSONObject().put("t", "account_delete").put("confirm", true))) notice.tryEmit("Belum tersambung ke server") } }

    fun blockUser(uid: String, on: Boolean) { Prefs.blocked = if (on) Prefs.blocked + uid else Prefs.blocked - uid; Repo.notifyChange(); scope.launch { out(JSONObject().put("t", "block").put("uid", uid).put("on", on)) } }
    fun reportUser(uid: String, mid: String?, category: String, reason: String = category) { scope.launch { val o = JSONObject().put("t", "report").put("uid", uid).put("category", category).put("reason", reason); mid?.let { o.put("mid", it) }; if (!out(o)) notice.tryEmit("Belum tersambung ke server") } }

    fun pinSet(pin: String, old: String?) { scope.launch { val o = JSONObject().put("t", "pin_set").put("pin", pin); old?.let { o.put("old", it) }; if (!out(o)) notice.tryEmit("Belum tersambung ke server") } }
    fun pinRemove(old: String) { scope.launch { if (!out(JSONObject().put("t", "pin_remove").put("old", old))) notice.tryEmit("Belum tersambung ke server") } }

    fun ackNotice(id: String) { scope.launch { out(JSONObject().put("t", "notice_ack").put("id", id)) } }

    fun lookup(id: String) { scope.launch { if (!out(JSONObject().put("t", "lookup").put("id", id.trim().lowercase()))) notice.tryEmit("Belum tersambung ke server") } }
    fun profileLookup(id: String) { scope.launch { if (!out(JSONObject().put("t", "profile_lookup").put("id", id.trim().removePrefix("@")))) notice.tryEmit("Belum tersambung ke server") } }

    fun sendAck(to: String, id: String, s: Int) { if (isBotChat(to)) return; scope.launch { out(JSONObject().put("t", if (s >= 3) "read" else "recv").put("ids", JSONArray().put(id))) } }
    fun sendTyping(chat: String, rec: Boolean = false) { if (!isBotChat(chat)) scope.launch { out(JSONObject().put("t", "typing").put("chat", chat).put("rec", rec)) } }
    fun sendReact(m: Msg, e: String) { if (!isBotChat(m.chat)) scope.launch { out(JSONObject().put("t", "react").put("id", m.id).put("e", e)) } }
    fun sendEdit(m: Msg, body: String) { if (!isBotChat(m.chat)) scope.launch { out(JSONObject().put("t", "edit").put("id", m.id).put("body", body)) } }
    fun sendDelete(m: Msg) { if (!isBotChat(m.chat)) scope.launch { out(JSONObject().put("t", "del").put("id", m.id)) } }
    fun sendStatus(s: StatusItem) {
        scope.launch {
            if (s.k > 0 && s.media != null && !uploadFile(s.id, s.media)) { notice.tryEmit("Gagal mengunggah media status"); return@launch }
            out(JSONObject().put("t", "status_post").put("id", s.id).put("text", s.text).put("color", s.color).put("ts", s.ts).put("k", s.k).put("dur", s.dur)
                .put("musicTitle", s.musicTitle).put("musicArtist", s.musicArtist).put("musicUrl", s.musicUrl)
                .put("audience", Prefs.storyAudience)
                .also { if (s.k > 0) it.put("media", s.id) })
        }
    }
    fun sendStatusDelete(id: String) { scope.launch { out(JSONObject().put("t", "status_del").put("id", id)) } }
    fun broadcastProfile() {
        scope.launch {
            val o = JSONObject().put("t", "profile").put("name", Prefs.name).put("about", Prefs.about).put("color", Prefs.color)
            o.put("photo", thumb() ?: "")
            out(o)
        }
    }
}