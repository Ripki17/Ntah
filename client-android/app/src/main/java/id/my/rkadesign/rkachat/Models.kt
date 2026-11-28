package id.my.rkadesign.rkachat

import android.content.Context

object Prefs {
    private lateinit var appContext: Context
    private lateinit var registry: android.content.SharedPreferences
    private lateinit var sp: android.content.SharedPreferences

    private fun sessionName(id: String): String {
        val digest = java.security.MessageDigest.getInstance("SHA-256")
            .digest(id.toByteArray(Charsets.UTF_8)).joinToString("") { "%02x".format(it) }
        return "chatku_session_" + digest.take(24)
    }

    /**
     * Semua state sensitif akun (token, profil, preferensi pribadi, dan sync cursor)
     * disimpan pada namespace terpisah berdasarkan ID akun. Registry hanya menyimpan
     * ID akun lokal dan akun aktif, bukan daftar pengguna server.
     */
    fun init(c: Context) {
        appContext = c.applicationContext
        registry = appContext.getSharedPreferences("chatku_registry", Context.MODE_PRIVATE)
        val legacy = appContext.getSharedPreferences("chatku", Context.MODE_PRIVATE)
        val legacyId = legacy.getString("myId", null)
        if (legacyId != null && registry.getString("legacyOwnerId", null) == null) {
            registry.edit().putString("legacyOwnerId", legacyId).apply()
        }
        val chosen = registry.getString("activeId", null) ?: legacyId
            ?: java.util.UUID.randomUUID().toString().replace("-", "").take(12)
        val target = appContext.getSharedPreferences(sessionName(chosen), Context.MODE_PRIVATE)
        // One-time migration: copy the old monolithic preferences into that account's
        // private namespace. This keeps an installed guest account signed in.
        if (target.all.isEmpty() && legacy.contains("myId")) {
            val editor = target.edit()
            legacy.all.forEach { (key, value) ->
                when (value) {
                    is String -> editor.putString(key, value)
                    is Boolean -> editor.putBoolean(key, value)
                    is Int -> editor.putInt(key, value)
                    is Long -> editor.putLong(key, value)
                    is Float -> editor.putFloat(key, value)
                    is Set<*> -> editor.putStringSet(key, value.filterIsInstance<String>().toSet())
                }
            }
            editor.commit()
        }
        sp = target
        registry.edit().putString("activeId", chosen).apply()
        registerLocalAccount(chosen)
        ensureDefaults()
    }

    private fun registerLocalAccount(id: String) {
        val ids = registry.getStringSet("accountIds", emptySet())?.toMutableSet() ?: mutableSetOf()
        ids.add(id)
        registry.edit().putStringSet("accountIds", ids).apply()
    }

    /** Cache SharedPreferences yang berisi state milik akun aktif, bukan state global perangkat. */
    fun accountPreferences(fileName: String): android.content.SharedPreferences {
        require(fileName.matches(Regex("[A-Za-z0-9_.-]{1,40}"))) { "Nama preferensi tidak valid" }
        val id = myId
        val scope = sessionName(id)
        val target = appContext.getSharedPreferences("${fileName}_${scope}", Context.MODE_PRIVATE)
        val migrationKey = "legacyPrefs:${fileName}:${scope}"
        if (!registry.getBoolean(migrationKey, false)) {
            val legacyOwner = registry.getString("legacyOwnerId", null)
            if (legacyOwner == id && target.all.isEmpty()) {
                val legacy = appContext.getSharedPreferences(fileName, Context.MODE_PRIVATE)
                if (legacy.all.isNotEmpty()) {
                    val editor = target.edit()
                    legacy.all.forEach { (key, value) ->
                        when (value) {
                            is String -> editor.putString(key, value)
                            is Boolean -> editor.putBoolean(key, value)
                            is Int -> editor.putInt(key, value)
                            is Long -> editor.putLong(key, value)
                            is Float -> editor.putFloat(key, value)
                            is Set<*> -> editor.putStringSet(key, value.filterIsInstance<String>().toSet())
                        }
                    }
                    editor.commit()
                }
            }
            registry.edit().putBoolean(migrationKey, true).apply()
        }
        return target
    }

    private fun switchTo(id: String) {
        require(id.matches(Regex("[A-Za-z0-9_.-]{3,100}"))) { "ID akun tidak valid" }
        sp = appContext.getSharedPreferences(sessionName(id), Context.MODE_PRIVATE)
        registry.edit().putString("activeId", id).apply()
        registerLocalAccount(id)
        if (!sp.contains("myId")) sp.edit().putString("myId", id).apply()
        ensureDefaults()
    }

    private fun ensureDefaults() {
        if (!sp.contains("deviceId")) sp.edit().putString("deviceId", java.util.UUID.randomUUID().toString().replace("-", "")).apply()
        if (!sp.contains("myId")) {
            val id = java.util.UUID.randomUUID().toString().replace("-", "").take(12)
            sp.edit().putString("myId", id)
                .putString("name", "Tamu-" + id.take(4).uppercase())
                .putString("about", "Halo! Saya pakai R,K,A CHAT")
                .putInt("color", Palette.avatar[(id.hashCode() and 0x7fffffff) % Palette.avatar.size]).apply()
            registerLocalAccount(id)
        }
        if (!sp.contains("onboarded") && (sp.contains("tokenE") || sp.contains("token"))) sp.edit().putBoolean("onboarded", true).apply()
    }

    val localAccountIds: Set<String> get() = registry.getStringSet("accountIds", emptySet())?.toSet() ?: emptySet()
    var deviceId: String get() = sp.getString("deviceId", "")!!; set(v) = sp.edit().putString("deviceId", v).apply()
    val myId: String get() = sp.getString("myId", "")!!
    var name: String get() = sp.getString("name", "Tamu")!!; set(v) = sp.edit().putString("name", v).apply()
    var about: String get() = sp.getString("about", "")!!; set(v) = sp.edit().putString("about", v).apply()
    var color: Int get() = sp.getInt("color", 0xFF00A884.toInt()); set(v) = sp.edit().putInt("color", v).apply()
    var photo: String? get() = sp.getString("photo", null); set(v) = sp.edit().putString("photo", v).apply()
    var email: String? get() = sp.getString("email", null); set(v) = sp.edit().putString("email", v).apply()
    var isPermanent: Boolean get() = sp.getBoolean("isPermanent", false); set(v) = sp.edit().putBoolean("isPermanent", v).apply()
    var theme: Int get() = sp.getInt("theme", 0); set(v) = sp.edit().putInt("theme", v).apply()
    var accent: Int get() = sp.getInt("accent", 0); set(v) = sp.edit().putInt("accent", v).apply()
    var wallpaper: Int get() = sp.getInt("wallpaper", 0); set(v) = sp.edit().putInt("wallpaper", v).apply()
    var customWallpaperPath: String? get() = sp.getString("customWallpaperPath", null); set(v) = sp.edit().putString("customWallpaperPath", v).apply()
    /** 0 = center crop (default), 1 = fit center, 2 = stretch. */
    var wallpaperScaleMode: Int get() = sp.getInt("wallpaperScaleMode", 0); set(v) = sp.edit().putInt("wallpaperScaleMode", v.coerceIn(0, 2)).apply()
    var ringtoneUri: String? get() = sp.getString("ringtoneUri", null); set(v) = sp.edit().putString("ringtoneUri", v).apply()
    var callRingtoneUri: String? get() = sp.getString("callRingtoneUri", null); set(v) = sp.edit().putString("callRingtoneUri", v).apply()
    var textSize: Int get() = sp.getInt("textSize", 1); set(v) = sp.edit().putInt("textSize", v).apply()
    var token: String?
        get() {
            sp.getString("tokenE", null)?.let { return SecureStore.dec(it) }
            val legacy = sp.getString("token", null) ?: return null
            token = legacy; sp.edit().remove("token").apply(); return legacy
        }
        set(v) { if (v == null) sp.edit().remove("tokenE").apply() else sp.edit().putString("tokenE", SecureStore.enc(v)).remove("token").apply() }
    var lastSync: Long get() = sp.getLong("lastSync", 0); set(v) = sp.edit().putLong("lastSync", v).apply()
    var onboarded: Boolean get() = sp.getBoolean("onboarded", false); set(v) = sp.edit().putBoolean("onboarded", v).apply()
    var blocked: Set<String> get() = sp.getStringSet("blocked", emptySet())?.toSet() ?: emptySet(); set(v) = sp.edit().putStringSet("blocked", v.toSet()).apply()
    fun isBlocked(id: String) = id in blocked
    var ver: Boolean get() = sp.getBoolean("ver", false); set(v) = sp.edit().putBoolean("ver", v).apply()
    var hasPin: Boolean get() = sp.getBoolean("hasPin", false); set(v) = sp.edit().putBoolean("hasPin", v).apply()
    var needProfile: Boolean get() = sp.getBoolean("needProfile", false); set(v) = sp.edit().putBoolean("needProfile", v).apply()
    /** Ganti namespace ke akun yang pernah disimpan pada perangkat ini. */
    fun switchAccount(id: String) {
        require(id in localAccountIds) { "Akun belum tersimpan di perangkat ini" }
        switchTo(id)
    }
    /** Ganti namespace ke akun tertaut tanpa menimpa preferensi akun lokal lain. */
    fun adoptAccount(id: String, tok: String, did: String = deviceId) {
        switchTo(id)
        deviceId = did
        sp.edit().putString("myId", id).putBoolean("needProfile", true).putBoolean("onboarded", true).putLong("lastSync", 0).apply()
        token = tok
    }
    /** Buat akun tamu baru di namespace baru; sesi akun lama tetap terisolasi di penyimpanan lokal. */
    fun resetAccount() {
        val id = java.util.UUID.randomUUID().toString().replace("-", "").take(12)
        switchTo(id)
        sp.edit().remove("tokenE").remove("token").remove("photo").remove("email").putBoolean("isPermanent", false)
            .putBoolean("onboarded", false).putBoolean("needProfile", false).putLong("lastSync", 0)
            .putString("myId", id).putString("name", "Tamu-" + id.take(4).uppercase())
            .putString("about", "Halo! Saya pakai R,K,A CHAT")
            .putString("deviceId", java.util.UUID.randomUUID().toString().replace("-", "")).apply()
    }
    var pushToken: String? get() = sp.getString("pushToken", null); set(v) = sp.edit().putString("pushToken", v).apply()
    var askedBattery: Boolean get() = sp.getBoolean("askedBattery", false); set(v) = sp.edit().putBoolean("askedBattery", v).apply()
    var bgService: Boolean get() = sp.getBoolean("bgService", false); set(v) = sp.edit().putBoolean("bgService", v).apply()
    var enterSend: Boolean get() = sp.getBoolean("enterSend", false); set(v) = sp.edit().putBoolean("enterSend", v).apply()
    var autoDownloadWifi: Boolean get() = sp.getBoolean("autoDownloadWifi", true); set(v) = sp.edit().putBoolean("autoDownloadWifi", v).apply()
    var autoDownloadMobile: Boolean get() = sp.getBoolean("autoDownloadMobile", false); set(v) = sp.edit().putBoolean("autoDownloadMobile", v).apply()
    var linkPreviewsEnabled: Boolean get() = sp.getBoolean("linkPreviewsEnabled", true); set(v) = sp.edit().putBoolean("linkPreviewsEnabled", v).apply()
    var appLock: Boolean get() = sp.getBoolean("appLock", false); set(v) = sp.edit().putBoolean("appLock", v).apply()
    var lockAfter: Int get() = sp.getInt("lockAfter", 60); set(v) = sp.edit().putInt("lockAfter", v).apply()
    var hideNotif: Boolean get() = sp.getBoolean("hideNotif", false); set(v) = sp.edit().putBoolean("hideNotif", v).apply()
    var pushPreviewEnabled: Boolean get() = sp.getBoolean("pushPreviewEnabled", false); set(v) = sp.edit().putBoolean("pushPreviewEnabled", v).apply()
    var notificationsEnabled: Boolean get() = sp.getBoolean("notificationsEnabled", true); set(v) = sp.edit().putBoolean("notificationsEnabled", v).apply()
    var messageNotifications: Boolean get() = sp.getBoolean("messageNotifications", true); set(v) = sp.edit().putBoolean("messageNotifications", v).apply()
    var callNotifications: Boolean get() = sp.getBoolean("callNotifications", true); set(v) = sp.edit().putBoolean("callNotifications", v).apply()
    var reminderNotifications: Boolean get() = sp.getBoolean("reminderNotifications", true); set(v) = sp.edit().putBoolean("reminderNotifications", v).apply()
    var lastSeenVisibility: String get() = sp.getString("lastSeenVisibility", "everyone") ?: "everyone"; set(v) = sp.edit().putString("lastSeenVisibility", v).apply()
    var onlineStatusVisibility: String get() = sp.getString("onlineStatusVisibility", "everyone") ?: "everyone"; set(v) = sp.edit().putString("onlineStatusVisibility", v).apply()
    var typingIndicators: Boolean get() = sp.getBoolean("typingIndicators", true); set(v) = sp.edit().putBoolean("typingIndicators", v).apply()
    var storyAudience: String get() = sp.getString("storyAudience", "everyone") ?: "everyone"; set(v) = sp.edit().putString("storyAudience", v).apply()
    var secureScreen: Boolean get() = sp.getBoolean("secureScreen", false); set(v) = sp.edit().putBoolean("secureScreen", v).apply()
    var lockedChats: Set<String> get() = sp.getStringSet("lockedChats", emptySet())?.toSet() ?: emptySet(); set(v) = sp.edit().putStringSet("lockedChats", v.toSet()).apply()
    var favoriteChats: Set<String> get() = sp.getStringSet("favoriteChats", emptySet())?.toSet() ?: emptySet(); set(v) = sp.edit().putStringSet("favoriteChats", v.toSet()).apply()
    var timers: Map<String, Int>
        get() = try { val o = org.json.JSONObject(sp.getString("timers", "{}")!!); o.keys().asSequence().associateWith { o.getInt(it) } } catch (_: Exception) { emptyMap() }
        set(v) = sp.edit().putString("timers", org.json.JSONObject(v as Map<*, *>).toString()).apply()
    fun timerOf(chat: String) = timers[chat] ?: 0
    val textSp: Float get() = floatArrayOf(14f, 16f, 19f)[textSize.coerceIn(0, 2)]
}

object Palette {
    val avatar = intArrayOf(0xFF287FEA.toInt(), 0xFF6D78E8.toInt(), 0xFF168FA8.toInt(), 0xFF7C68D8.toInt(),
        0xFF2678B8.toInt(), 0xFF3B9BB2.toInt(), 0xFF566CCB.toInt(), 0xFF8B67B8.toInt())
    val status = intArrayOf(0xFF128C7E.toInt(), 0xFF075E54.toInt(), 0xFF25D366.toInt(), 0xFF128C7E.toInt(),
        0xFF34B7F1.toInt(), 0xFF34B7F1.toInt(), 0xFF312E81.toInt(), 0xFFDB2777.toInt())
    val accents = intArrayOf(0xFF0A84FF.toInt(), 0xFF128C7E.toInt(), 0xFF00A884.toInt(), 0xFFE8457C.toInt(),
        0xFFF2800F.toInt(), 0xFF0E9AA7.toInt())
    val accentNames = arrayOf("Biru iOS", "Hijau", "Teal", "Mint", "Senja", "Lagun")
    val accentStyles = intArrayOf(R.style.Accent0, R.style.Accent1, R.style.Accent2, R.style.Accent3, R.style.Accent4, R.style.Accent5)
    val wallNames = arrayOf("Hijau WhatsApp", "Hijau lembut", "Biru langit", "Teal", "Persik", "Malam")
    private val wallLight = intArrayOf(0xFFEDE8FF.toInt(), 0xFFDDEFD9.toInt(), 0xFFD6E8F7.toInt(), 0xFFE6DDF5.toInt(), 0xFFFBE3D3.toInt(), 0xFF2B2F33.toInt())
    private val wallDark = intArrayOf(0xFF0B141A.toInt(), 0xFF0F2A22.toInt(), 0xFF0C2233.toInt(), 0xFF1F1833.toInt(), 0xFF2E1D14.toInt(), 0xFF000000.toInt())
    fun wall(night: Boolean) = (if (night) wallDark else wallLight)[Prefs.wallpaper.coerceIn(0, 5)]
    private val wallLight2 = intArrayOf(0xFFFCE9F1.toInt(), 0xFFD9F2E8.toInt(), 0xFFE3E0FB.toInt(), 0xFFFBE4EC.toInt(), 0xFFFFEFD2.toInt(), 0xFF3B3560.toInt())
    private val wallDark2 = intArrayOf(0xFF1B1636.toInt(), 0xFF0A2A28.toInt(), 0xFF111B3A.toInt(), 0xFF2B1334.toInt(), 0xFF2E1F12.toInt(), 0xFF120D24.toInt())
    fun wallDrawable(ctx: Context, night: Boolean): android.graphics.drawable.Drawable {
        WallpaperStore.drawable(ctx, night)?.let { return it }
        return android.graphics.drawable.GradientDrawable(android.graphics.drawable.GradientDrawable.Orientation.TL_BR,
            intArrayOf(wall(night), (if (night) wallDark2 else wallLight2)[Prefs.wallpaper.coerceIn(0, 5)]))
    }
    fun accent2(accent: Int) = androidx.core.graphics.ColorUtils.blendARGB(accent, 0xFF8B9CFF.toInt(), 0.24f)
}

data class Contact(
    val id: String, var name: String, var about: String, var color: Int, var photo: String?,
    val isBot: Boolean, val isGroup: Boolean, var members: List<String>, var host: String?, var port: Int,
    var lastSeen: Long, var pinned: Boolean, var muted: Boolean, var archived: Boolean,
    var roles: Map<String, String> = emptyMap(), var ver: Boolean = false, var vnote: String = "", var tp: Boolean = false, var shop: Boolean = false
) {
    val botLike: Boolean get() = isBot || tp
    fun roleOf(uid: String): String = roles[uid] ?: "member"
    val myRole: String get() = roleOf(Prefs.myId)
    val amAdmin: Boolean get() = myRole == "owner" || myRole == "admin"
}

data class Msg(
    val id: String, val chat: String, val sender: String, val type: Int, val body: String, val media: String?,
    val dur: Long, val ts: Long, val status: Int, val replyTo: String?, val starred: Boolean, val edited: Boolean,
    val deleted: Boolean, val reactions: String, val fwd: Boolean, val deliverTs: Long, val readTs: Long,
    val once: Int = 0, val exp: Long = 0, val pinned: Boolean = false
) {
    val outgoing: Boolean get() = sender == Prefs.myId
    companion object { const val TEXT = 0; const val IMAGE = 1; const val AUDIO = 2; const val VIDEO = 3; const val FILE = 4; const val INTERACTIVE = 5; const val STICKER = 6; const val RICH = 7 }
}

data class DeviceInfo(val did: String, val name: String, val created: Long, val seen: Long, val current: Boolean, val online: Boolean)

data class StatusItem(
    val id: String, val author: String, val text: String, val color: Int, val ts: Long, val viewed: Boolean,
    val k: Int = 0, val media: String? = null, val dur: Long = 0,
    val musicTitle: String = "", val musicArtist: String = "", val musicUrl: String = "", val musicProvider: String = ""
)

data class StreakInfo(
    val count: Int, val todayMine: Boolean, val todayPeer: Boolean, val todaySenders: Int,
    val lastCompletedDay: String? = null, val updatedAt: String = ""
)

data class ChatRow(val c: Contact, val last: Msg?, val unread: Int, val typing: String?, val online: Boolean, val lastSender: String?)