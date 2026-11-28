package id.my.rkadesign.rkachat

import android.content.ContentValues
import android.content.Context
import android.database.Cursor
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import kotlinx.coroutines.*
import kotlinx.coroutines.flow.*
import org.json.JSONObject
import java.io.File
import java.util.UUID

const val BOT_ASISTEN = "bot_asisten"

object Repo {
    lateinit var ctx: Context
    private lateinit var db: SQLiteDatabase
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
    val changes = MutableSharedFlow<Unit>(extraBufferCapacity = 64, onBufferOverflow = kotlinx.coroutines.channels.BufferOverflow.DROP_OLDEST)
    val typing = MutableStateFlow<Map<String, Long>>(emptyMap())
    val online = MutableStateFlow<Set<String>>(emptySet())
    @Volatile var openChat: String? = null

    /**
     * DB terpisah per akun: file bernama `chatku_<myId>.db`.
     * Karena `Prefs.myId` bisa berubah (logout / adopt / recover),
     * WAJIB memanggil `Repo.init(context)` ulang setelah akun berganti.
     */
    private class Helper(c: Context) : SQLiteOpenHelper(c, "chatku_${Prefs.myId}.db", null, 10) {
        override fun onCreate(d: SQLiteDatabase) {
            d.execSQL("CREATE TABLE contacts(id TEXT PRIMARY KEY, name TEXT, about TEXT, color INTEGER, photo TEXT, bot INTEGER, grp INTEGER, members TEXT, host TEXT, port INTEGER, seen INTEGER, pinned INTEGER, muted INTEGER, archived INTEGER, roles TEXT, ver INTEGER DEFAULT 0, vnote TEXT, tp INTEGER DEFAULT 0, shop INTEGER DEFAULT 0)")
            d.execSQL("CREATE TABLE messages(id TEXT PRIMARY KEY, chat TEXT, sender TEXT, type INTEGER, body TEXT, media TEXT, dur INTEGER, ts INTEGER, status INTEGER, reply TEXT, starred INTEGER, edited INTEGER, deleted INTEGER, reactions TEXT, fwd INTEGER, hidden INTEGER, dts INTEGER, rts INTEGER, once INTEGER DEFAULT 0, exp INTEGER DEFAULT 0, pinned INTEGER DEFAULT 0)")
            d.execSQL("CREATE INDEX idx_msg_chat ON messages(chat, ts)")
            d.execSQL("CREATE TABLE statuses(id TEXT PRIMARY KEY, author TEXT, text TEXT, color INTEGER, ts INTEGER, viewed INTEGER, k INTEGER DEFAULT 0, media TEXT, dur INTEGER DEFAULT 0, song_title TEXT, song_artist TEXT, song_url TEXT, song_provider TEXT)")
        }
        override fun onUpgrade(d: SQLiteDatabase, o: Int, n: Int) {
            if (o < 2) d.execSQL("ALTER TABLE messages ADD COLUMN once INTEGER DEFAULT 0")
            if (o < 3) d.execSQL("ALTER TABLE contacts ADD COLUMN roles TEXT")
            if (o < 4) { d.execSQL("ALTER TABLE contacts ADD COLUMN ver INTEGER DEFAULT 0"); d.execSQL("ALTER TABLE statuses ADD COLUMN k INTEGER DEFAULT 0"); d.execSQL("ALTER TABLE statuses ADD COLUMN media TEXT"); d.execSQL("ALTER TABLE statuses ADD COLUMN dur INTEGER DEFAULT 0") }
            if (o < 5) d.execSQL("ALTER TABLE contacts ADD COLUMN vnote TEXT")
            if (o < 6) d.execSQL("ALTER TABLE messages ADD COLUMN exp INTEGER DEFAULT 0")
            if (o < 7) d.execSQL("ALTER TABLE contacts ADD COLUMN tp INTEGER DEFAULT 0")
            if (o < 8) d.execSQL("ALTER TABLE contacts ADD COLUMN shop INTEGER DEFAULT 0")
            if (o < 9) {
                d.execSQL("ALTER TABLE statuses ADD COLUMN song_title TEXT")
                d.execSQL("ALTER TABLE statuses ADD COLUMN song_artist TEXT")
                d.execSQL("ALTER TABLE statuses ADD COLUMN song_url TEXT")
                d.execSQL("ALTER TABLE statuses ADD COLUMN song_provider TEXT")
            }
            if (o < 10) d.execSQL("ALTER TABLE messages ADD COLUMN pinned INTEGER DEFAULT 0")
        }
    }

    fun init(c: Context) {
        ctx = c.applicationContext
        migrateLegacyMediaOnce()
        try { db.close() } catch (_: Exception) {}
        db = Helper(ctx).writableDatabase
        seed()
    }

    private fun accountFolder(): File {
        val digest = java.security.MessageDigest.getInstance("SHA-256")
            .digest(Prefs.myId.toByteArray(Charsets.UTF_8)).joinToString("") { "%02x".format(it) }.take(24)
        return File(ctx.filesDir, "accounts/$digest").also { it.mkdirs() }
    }
    private fun migrateLegacyMediaOnce() {
        val registry = ctx.getSharedPreferences("chatku_registry", Context.MODE_PRIVATE)
        if (registry.getBoolean("legacyMediaMigrated", false)) return
        val target = accountFolder()
        for ((legacyName, targetName) in listOf("media" to "media", "avatars" to "avatars")) {
            val src = File(ctx.filesDir, legacyName)
            val dst = File(target, targetName).also { it.mkdirs() }
            src.listFiles()?.forEach { old ->
                val next = File(dst, old.name)
                if (!next.exists()) try { old.copyTo(next, overwrite = false) } catch (_: Exception) {}
            }
        }
        registry.edit().putBoolean("legacyMediaMigrated", true).apply()
    }
    fun notifyChange() { changes.tryEmit(Unit) }
    fun now() = System.currentTimeMillis()
    fun newId() = UUID.randomUUID().toString().replace("-", "").take(16)
    fun mediaDir() = File(accountFolder(), "media").also { it.mkdirs() }
    fun avatarDir() = File(accountFolder(), "avatars").also { it.mkdirs() }
    fun wallpaperDir() = File(accountFolder(), "wallpaper").also { it.mkdirs() }

    private fun seed() {
        db.execSQL("DELETE FROM messages WHERE chat='bot_echo'")
        db.execSQL("DELETE FROM contacts WHERE id='bot_echo'")
        db.execSQL("DELETE FROM statuses WHERE author IN ('bot_echo','bot_asisten')")
        if (contact(BOT_ASISTEN) == null) {
            saveContact(Contact(BOT_ASISTEN, "Asisten R,K,A CHAT", "Bot resmi R,K,A CHAT • selalu aktif", 0xFF128C7E.toInt(), null, true, false, emptyList(), null, 0, 0, true, false, false))
        }
    }

    private fun readContact(c: Cursor) = Contact(
        c.getString(0), c.getString(1) ?: "", c.getString(2) ?: "", c.getInt(3), c.getString(4),
        c.getInt(5) == 1, c.getInt(6) == 1, (c.getString(7) ?: "").split(",").filter { it.isNotEmpty() },
        c.getString(8), c.getInt(9), c.getLong(10), c.getInt(11) == 1, c.getInt(12) == 1, c.getInt(13) == 1,
        (c.getString(14) ?: "").split(",").filter { it.contains(':') }.associate { it.substringBefore(':') to it.substringAfter(':') },
        c.getInt(15) == 1, c.getString(16) ?: "", c.getInt(17) == 1, c.getInt(18) == 1
    )
    private const val CC = "id,name,about,color,photo,bot,grp,members,host,port,seen,pinned,muted,archived,roles,ver,vnote,tp,shop"

    fun contact(id: String): Contact? = db.rawQuery("SELECT $CC FROM contacts WHERE id=?", arrayOf(id)).use { if (it.moveToFirst()) readContact(it) else null }
    fun allContacts(): List<Contact> = db.rawQuery("SELECT $CC FROM contacts", null).use { c -> buildList { while (c.moveToNext()) add(readContact(c)) } }

    fun saveContact(c: Contact) {
        val v = ContentValues().apply {
            put("id", c.id); put("name", c.name); put("about", c.about); put("color", c.color); put("photo", c.photo)
            put("bot", if (c.isBot) 1 else 0); put("grp", if (c.isGroup) 1 else 0); put("members", c.members.joinToString(","))
            put("host", c.host); put("port", c.port); put("seen", c.lastSeen)
            put("pinned", if (c.pinned) 1 else 0); put("muted", if (c.muted) 1 else 0); put("archived", if (c.archived) 1 else 0)
            put("roles", c.roles.entries.joinToString(",") { it.key + ":" + it.value }); put("ver", if (c.ver) 1 else 0); put("vnote", c.vnote); put("tp", if (c.tp) 1 else 0); put("shop", if (c.shop) 1 else 0)
        }
        db.insertWithOnConflict("contacts", null, v, SQLiteDatabase.CONFLICT_REPLACE)
        notifyChange()
    }

    fun setFlag(id: String, col: String, v: Boolean) { db.execSQL("UPDATE contacts SET $col=? WHERE id=?", arrayOf(if (v) 1 else 0, id)); notifyChange() }

    fun upsertPeer(id: String, name: String, about: String, color: Int, host: String?, port: Int, pic: String?, ver: Boolean? = null, vnote: String? = null, tp: Boolean? = null, shop: Boolean? = null) {
        val old = contact(id)
        var photo = old?.photo
        if (pic != null) {
            try {
                val f = File(avatarDir(), "$id.jpg")
                val bytes = android.util.Base64.decode(pic, android.util.Base64.DEFAULT)
                if (!f.exists() || f.length() != bytes.size.toLong()) f.writeBytes(bytes)
                photo = f.absolutePath
            } catch (_: Exception) {}
        }
        saveContact(Contact(id, name, about, color, photo, id == BOT_ASISTEN || (old?.isBot == true), false, emptyList(), host ?: old?.host, if (port > 0) port else old?.port ?: 0,
            old?.lastSeen ?: 0, old?.pinned ?: false, old?.muted ?: false, old?.archived ?: false, emptyMap(), ver ?: old?.ver ?: false, vnote ?: old?.vnote ?: "", tp ?: old?.tp ?: false, shop ?: old?.shop ?: false))
    }

    fun ensurePlaceholder(id: String) {
        if (contact(id) == null) saveContact(Contact(id, "Pengguna " + id.take(4), "", Palette.avatar[(id.hashCode() and 0x7fffffff) % 8], null, false, false, emptyList(), null, 0, 0, false, false, false))
    }

    fun deleteContact(id: String) { db.execSQL("DELETE FROM messages WHERE chat=?", arrayOf(id)); db.execSQL("DELETE FROM contacts WHERE id=?", arrayOf(id)); notifyChange() }

    fun setOnline(id: String, on: Boolean, updateLastSeen: Boolean = true) {
        online.value = if (on) online.value + id else online.value - id
        if (!on && updateLastSeen) db.execSQL("UPDATE contacts SET seen=? WHERE id=?", arrayOf(now(), id))
        notifyChange()
    }

    fun updateSeen(id: String, ts: Long) { db.execSQL("UPDATE contacts SET seen=? WHERE id=?", arrayOf(ts, id)) }
    fun clearSeen(id: String) { db.execSQL("UPDATE contacts SET seen=0 WHERE id=?", arrayOf(id)); notifyChange() }

    fun isOnline(c: Contact) = c.isBot || c.id in online.value

    val recording = MutableStateFlow<Map<String, Long>>(emptyMap())
    fun setTyping(chat: String, user: String, rec: Boolean = false) {
        val key = "$chat|$user"
        if (!rec) {
            typing.value = typing.value - key
            recording.value = recording.value - key
            return
        }
        typing.value = typing.value + (key to now() + 4000)
        recording.value = recording.value + (key to now() + 4000)
        scope.launch { delay(4200); prune() }
    }
    fun recordingUsers(chat: String): List<String> { val t = now(); val p = "$chat|"; return recording.value.filter { it.key.startsWith(p) && it.value > t }.keys.map { it.removePrefix(p) } }
    fun clearTyping(chat: String, user: String) { typing.value = typing.value - "$chat|$user" }
    fun isGroupOf(id: String) = contact(id)?.isGroup == true
    private fun prune() { val t = now(); typing.value = typing.value.filterValues { it > t }; recording.value = recording.value.filterValues { it > t } }
    fun typingUsers(chat: String): List<String> {
        val t = now(); val p = "$chat|"
        return typing.value.filter { it.key.startsWith(p) && it.value > t }.keys.map { it.removePrefix(p) }
    }

    private const val MC = "id,chat,sender,type,body,media,dur,ts,status,reply,starred,edited,deleted,reactions,fwd,dts,rts,once,exp,pinned"
    private fun readMsg(c: Cursor) = Msg(
        c.getString(0), c.getString(1), c.getString(2), c.getInt(3), c.getString(4) ?: "", c.getString(5), c.getLong(6), c.getLong(7),
        c.getInt(8), c.getString(9), c.getInt(10) == 1, c.getInt(11) == 1, c.getInt(12) == 1, c.getString(13) ?: "{}", c.getInt(14) == 1,
        c.getLong(15), c.getLong(16), c.getInt(17), c.getLong(18), c.getInt(19) == 1
    )

    fun insertMsg(m: Msg): Boolean {
        val v = ContentValues().apply {
            put("id", m.id); put("chat", m.chat); put("sender", m.sender); put("type", m.type); put("body", m.body); put("media", m.media)
            put("dur", m.dur); put("ts", m.ts); put("status", m.status); put("reply", m.replyTo); put("starred", if (m.starred) 1 else 0)
            put("edited", 0); put("deleted", 0); put("reactions", m.reactions); put("fwd", if (m.fwd) 1 else 0); put("hidden", 0)
            put("dts", m.deliverTs); put("rts", m.readTs); put("once", m.once); put("exp", m.exp); put("pinned", if (m.pinned) 1 else 0)
        }
        val r = db.insertWithOnConflict("messages", null, v, SQLiteDatabase.CONFLICT_IGNORE)
        if (r != -1L) notifyChange()
        return r != -1L
    }

    fun msg(id: String): Msg? = db.rawQuery("SELECT $MC FROM messages WHERE id=?", arrayOf(id)).use { if (it.moveToFirst()) readMsg(it) else null }

    fun replaceMediaPath(id: String, path: String) {
        if (!File(path).isFile) return
        db.execSQL("UPDATE messages SET media=? WHERE id=?", arrayOf(path, id))
        notifyChange()
    }

    fun messages(chat: String): List<Msg> = db.rawQuery("SELECT $MC FROM messages WHERE chat=? AND hidden=0 AND (exp=0 OR exp>?) ORDER BY ts, rowid", arrayOf(chat, now().toString()))
        .use { c -> buildList { while (c.moveToNext()) add(readMsg(c)) } }

    fun purgeExpired() {
        val t = now().toString()
        val files = db.rawQuery("SELECT media FROM messages WHERE exp>0 AND exp<=? AND media IS NOT NULL", arrayOf(t)).use { c -> buildList { while (c.moveToNext()) c.getString(0)?.let { add(it) } } }
        files.forEach { try { File(it).delete() } catch (_: Exception) {} }
        val n = db.delete("messages", "exp>0 AND exp<=?", arrayOf(t))
        if (n > 0) notifyChange()
    }

    fun starred(): List<Msg> = db.rawQuery("SELECT $MC FROM messages WHERE starred=1 AND hidden=0 AND deleted=0 ORDER BY ts DESC", null)
        .use { c -> buildList { while (c.moveToNext()) add(readMsg(c)) } }

    fun pendingFor(chat: String): List<Msg> = db.rawQuery("SELECT $MC FROM messages WHERE chat=? AND sender=? AND status=0 AND deleted=0 ORDER BY ts", arrayOf(chat, Prefs.myId))
        .use { c -> buildList { while (c.moveToNext()) add(readMsg(c)) } }

    fun pendingAll(): List<Msg> = db.rawQuery("SELECT $MC FROM messages WHERE sender=? AND status=0 AND deleted=0 AND chat NOT IN (SELECT id FROM contacts WHERE bot=1) ORDER BY ts", arrayOf(Prefs.myId))
        .use { c -> buildList { while (c.moveToNext()) add(readMsg(c)) } }

    fun applyRemote(id: String, body: String, edited: Boolean, deleted: Boolean, reactions: String) {
        val m = msg(id) ?: return
        if (deleted && !m.deleted) { markDeleted(id); return }
        if (m.deleted) return
        if (m.body != body || m.edited != edited || m.reactions != reactions) {
            db.execSQL("UPDATE messages SET body=?, edited=?, reactions=? WHERE id=?", arrayOf(body, if (edited) 1 else 0, reactions, id)); notifyChange()
        }
    }

    fun updateStatus(id: String, s: Int) {
        val m = msg(id) ?: return
        if (s <= m.status) return
        val v = ContentValues().apply {
            put("status", s)
            if (s >= 2 && m.deliverTs == 0L) put("dts", now())
            if (s >= 3) put("rts", now())
        }
        db.update("messages", v, "id=?", arrayOf(id)); notifyChange()
    }

    fun markChatRead(chat: String): List<Msg> {
        val list = db.rawQuery("SELECT $MC FROM messages WHERE chat=? AND sender<>? AND status<3 AND hidden=0", arrayOf(chat, Prefs.myId))
            .use { c -> buildList { while (c.moveToNext()) add(readMsg(c)) } }
        if (list.isNotEmpty()) {
            db.execSQL("UPDATE messages SET status=3, rts=? WHERE chat=? AND sender<>? AND status<3", arrayOf(now(), chat, Prefs.myId)); notifyChange()
        }
        return list
    }

    fun unread(chat: String): Int = db.rawQuery("SELECT COUNT(*) FROM messages WHERE chat=? AND sender<>? AND status<3 AND hidden=0 AND deleted=0", arrayOf(chat, Prefs.myId))
        .use { if (it.moveToFirst()) it.getInt(0) else 0 }

    fun lastMsg(chat: String): Msg? = db.rawQuery("SELECT $MC FROM messages WHERE chat=? AND hidden=0 AND (exp=0 OR exp>?) ORDER BY ts DESC, rowid DESC LIMIT 1", arrayOf(chat, now().toString()))
        .use { if (it.moveToFirst()) readMsg(it) else null }

    fun markOnceOpened(id: String) {
        msg(id)?.media?.let { File(it).delete() }
        db.execSQL("UPDATE messages SET once=2, media=NULL WHERE id=?", arrayOf(id)); notifyChange()
    }
    fun dropMedia(id: String) { msg(id)?.media?.let { File(it).delete() }; db.execSQL("UPDATE messages SET media=NULL WHERE id=?", arrayOf(id)); notifyChange() }

    fun toggleStar(id: String) { db.execSQL("UPDATE messages SET starred=1-starred WHERE id=?", arrayOf(id)); notifyChange() }
    fun setStarred(id: String, starred: Boolean) { db.execSQL("UPDATE messages SET starred=? WHERE id=?", arrayOf(if (starred) 1 else 0, id)); notifyChange() }
    fun syncStarred(ids: Set<String>) {
        db.execSQL("UPDATE messages SET starred=0")
        ids.forEach { db.execSQL("UPDATE messages SET starred=1 WHERE id=?", arrayOf(it)) }
        notifyChange()
    }
    fun setPinned(id: String, pinned: Boolean) { db.execSQL("UPDATE messages SET pinned=? WHERE id=?", arrayOf(if (pinned) 1 else 0, id)); notifyChange() }
    fun editBody(id: String, body: String) { db.execSQL("UPDATE messages SET body=?, edited=1 WHERE id=?", arrayOf(body, id)); notifyChange() }
    fun markDeleted(id: String) {
        msg(id)?.media?.let { File(it).delete() }
        db.execSQL("UPDATE messages SET deleted=1, body='', media=NULL, reactions='{}', starred=0 WHERE id=?", arrayOf(id)); notifyChange()
    }
    fun hideMsg(id: String) { db.execSQL("UPDATE messages SET hidden=1, starred=0 WHERE id=?", arrayOf(id)); notifyChange() }
    fun clearChat(chat: String) { db.execSQL("UPDATE messages SET hidden=1, starred=0 WHERE chat=?", arrayOf(chat)); notifyChange() }

    fun setReaction(id: String, user: String, emoji: String) {
        val m = msg(id) ?: return
        val o = try { JSONObject(m.reactions) } catch (_: Exception) { JSONObject() }
        if (emoji.isEmpty()) o.remove(user) else o.put(user, emoji)
        db.execSQL("UPDATE messages SET reactions=? WHERE id=?", arrayOf(o.toString(), id)); notifyChange()
    }

    fun chatRows(archived: Boolean, q: String, filter: String = "all"): List<ChatRow> {
        val out = ArrayList<ChatRow>()
        for (c in allContacts()) {
            if (c.archived != archived || c.id in Prefs.lockedChats) continue
            val last = lastMsg(c.id)
            when (filter) {
                "unread" -> if (unread(c.id) <= 0) continue
                "favorites" -> if (c.id !in Prefs.favoriteChats) continue
                "groups" -> if (!c.isGroup) continue
            }
            if (last == null && !c.isGroup) continue
            if (q.isNotBlank()) {
                val hit = c.name.contains(q, true) || (last != null && last.body.contains(q, true))
                if (!hit) continue
            }
            val tu = typingUsers(c.id)
            val tname = if (tu.isEmpty()) null else if (c.isGroup) (contact(tu[0])?.name ?: "") + " mengetik…" else "sedang mengetik…"
            out.add(ChatRow(c, last, unread(c.id), tname, isOnline(c), last?.sender))
        }
        return out.sortedWith(compareByDescending<ChatRow> { it.c.pinned }.thenByDescending { it.last?.ts ?: 0L })
    }

    fun insertStatus(s: StatusItem) {
        val v = ContentValues().apply {
            put("id", s.id); put("author", s.author); put("text", s.text); put("color", s.color); put("ts", s.ts)
            put("viewed", if (s.viewed) 1 else 0); put("k", s.k); put("media", s.media); put("dur", s.dur)
            put("song_title", s.musicTitle); put("song_artist", s.musicArtist); put("song_url", s.musicUrl); put("song_provider", s.musicProvider)
        }
        if (db.insertWithOnConflict("statuses", null, v, SQLiteDatabase.CONFLICT_IGNORE) != -1L) notifyChange()
    }
    fun statuses(): List<StatusItem> {
        val min = now() - 24 * 3600 * 1000L
        return db.rawQuery("SELECT id,author,text,color,ts,viewed,k,media,dur,song_title,song_artist,song_url,song_provider FROM statuses WHERE ts>? ORDER BY ts", arrayOf(min.toString()))
            .use { c -> buildList { while (c.moveToNext()) add(StatusItem(c.getString(0), c.getString(1), c.getString(2) ?: "", c.getInt(3), c.getLong(4), c.getInt(5) == 1, c.getInt(6), c.getString(7), c.getLong(8), c.getString(9) ?: "", c.getString(10) ?: "", c.getString(11) ?: "", c.getString(12) ?: "")) } }
    }
    fun markStatusViewed(id: String) { db.execSQL("UPDATE statuses SET viewed=1 WHERE id=?", arrayOf(id)); notifyChange() }
    fun deleteStatus(id: String) { db.execSQL("DELETE FROM statuses WHERE id=?", arrayOf(id)); notifyChange() }

    fun wipe() {
        try { db.execSQL("DELETE FROM messages"); db.execSQL("DELETE FROM contacts"); db.execSQL("DELETE FROM statuses") } catch (_: Exception) {}
        mediaDir().listFiles()?.forEach { it.delete() }
        avatarDir().listFiles()?.filter { !it.name.startsWith("me") }?.forEach { it.delete() }
        online.value = emptySet()
        try { seed() } catch (_: Exception) {}
        notifyChange()
    }
}