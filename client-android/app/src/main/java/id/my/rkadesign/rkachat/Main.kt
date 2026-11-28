package id.my.rkadesign.rkachat

import android.content.Intent
import android.graphics.drawable.GradientDrawable
import android.os.Bundle
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.*
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.widget.PopupMenu
import androidx.core.widget.addTextChangedListener
import androidx.fragment.app.Fragment
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.repeatOnLifecycle
import androidx.recyclerview.widget.DiffUtil
import androidx.recyclerview.widget.LinearLayoutManager
import androidx.recyclerview.widget.ListAdapter
import androidx.recyclerview.widget.RecyclerView
import id.my.rkadesign.rkachat.databinding.*
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import kotlinx.coroutines.*
import kotlinx.coroutines.flow.*
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

class MainActivity : BaseActivity() {
    lateinit var b: ActivityMainBinding
    private var tab = 0

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        b = ActivityMainBinding.inflate(layoutInflater)
        setContentView(b.root)
        b.container.insets(top = true, bottom = false)
        b.navWrap.insets(top = false, bottom = true)
        if (!Notif.canNotify(this)) registerForActivityResult(ActivityResultContracts.RequestPermission()) { }.launch(android.Manifest.permission.POST_NOTIFICATIONS)
        if (Prefs.onboarded) { if (Prefs.bgService) ChatService.start(this) else Net.start(this) }
        lifecycleScope.launch { Net.revoked.collect { if (it) { Net.revoked.value = false; startActivity(Intent(this@MainActivity, SplashActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK)); finish() } } }
        if (Prefs.onboarded && !Prefs.askedBattery && !Push.ignoringBatteryOptimizations(this)) {
            Prefs.askedBattery = true
            MaterialAlertDialogBuilder(this).setTitle("Terima pesan & panggilan saat ditutup")
                .setMessage("Agar pesan dan panggilan tetap masuk walau R,K,A CHAT tidak dibuka, izinkan R,K,A CHAT berjalan tanpa pembatasan baterai. Di beberapa HP (Xiaomi, Oppo, Vivo, Samsung) aktifkan juga \"Mulai otomatis\" untuk R,K,A CHAT di pengaturan aplikasi.")
                .setPositiveButton("Izinkan") { _, _ -> Push.requestIgnoreBattery(this) }
                .setNeutralButton("Pengaturan aplikasi") { _, _ -> Push.openAppSettings(this) }
                .setNegativeButton("Nanti", null).show()
        }
        tab = savedInstanceState?.getInt("tab") ?: 0
        showTab(tab)
        b.nav.setOnItemSelectedListener {
            val i = when (it.itemId) { R.id.nav_chats -> 0; R.id.nav_status -> 1; R.id.nav_channels -> 2; R.id.nav_contacts -> 3; else -> 4 }
            showTab(i, false); true
        }
    }

    override fun onSaveInstanceState(o: Bundle) { super.onSaveInstanceState(o); o.putInt("tab", tab) }

    fun showTab(i: Int, syncNav: Boolean = true) {
        tab = i
        val fm = supportFragmentManager
        val tr = fm.beginTransaction()
        for (k in 0..4) {
            var f = fm.findFragmentByTag("t$k")
            if (f == null) { f = when (k) { 0 -> ChatsFragment(); 1 -> StatusFragment(); 2 -> ChannelsFragment(); 3 -> ContactsFragment(); else -> SettingsFragment() }; tr.add(R.id.container, f, "t$k") }
            if (k == i) tr.show(f) else tr.hide(f)
        }
        tr.commitNowAllowingStateLoss()
        if (syncNav) b.nav.selectedItemId = listOf(R.id.nav_chats, R.id.nav_status, R.id.nav_channels, R.id.nav_contacts, R.id.nav_settings)[i]
    }
}

fun dataFlow(): Flow<Unit> = merge(Repo.changes, Repo.typing.map { }, Repo.online.map { }, Net.statusText.map { }).onStart { emit(Unit) }.debounce(50)

fun Fragment.observe(block: suspend () -> Unit) {
    viewLifecycleOwner.lifecycleScope.launch {
        viewLifecycleOwner.repeatOnLifecycle(Lifecycle.State.STARTED) { dataFlow().collect { block() } }
    }
}

fun circleDrawable(color: Int, strokeColor: Int = 0, stroke: Int = 0) = GradientDrawable().apply {
    shape = GradientDrawable.OVAL; setColor(color); if (stroke > 0) setStroke(stroke, strokeColor)
}

fun android.content.Context.colorRow(colors: IntArray, selected: Int, onPick: (Int) -> Unit): View {
    val row = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; setPadding(0, dp(6), 0, dp(6)) }
    fun paint() {
        for (i in 0 until row.childCount) {
            val v = row.getChildAt(i); val c = colors[i]
            v.background = circleDrawable(c, getColor(R.color.ck_text), if (v.tag == true) dp(3) else 0)
        }
    }
    for ((i, c) in colors.withIndex()) {
        val v = View(this).apply { layoutParams = LinearLayout.LayoutParams(dp(36), dp(36)).apply { marginEnd = dp(8) }; tag = (c == selected) }
        v.setOnClickListener { for (k in 0 until row.childCount) row.getChildAt(k).tag = (k == i); paint(); onPick(c) }
        row.addView(v)
    }
    paint()
    return HorizontalScrollView(this).apply { isHorizontalScrollBarEnabled = false; addView(row) }
}

// ---------- adapter generik untuk baris sederhana ----------
data class Row(
    val type: Int, val key: String, val title: String, val sub: String = "", val contact: Contact? = null, val icon: Int = 0,
    val ring: Int = 0, val trailing: String = "", val online: Boolean = false, val ownAvatar: Boolean = false,
    val click: (() -> Unit)? = null, val long: (() -> Unit)? = null
) {
    override fun equals(other: Any?) = other is Row && type == other.type && key == other.key && title == other.title && sub == other.sub &&
        contact == other.contact && icon == other.icon && ring == other.ring && trailing == other.trailing && online == other.online
    override fun hashCode() = key.hashCode()
}

class RowAdapter : ListAdapter<Row, RecyclerView.ViewHolder>(object : DiffUtil.ItemCallback<Row>() {
    override fun areItemsTheSame(a: Row, b: Row) = a.key == b.key
    override fun areContentsTheSame(a: Row, b: Row) = a == b
}) {
    override fun getItemViewType(p: Int) = getItem(p).type
    override fun onCreateViewHolder(p: ViewGroup, t: Int): RecyclerView.ViewHolder {
        val inf = LayoutInflater.from(p.context)
        return if (t == 0) object : RecyclerView.ViewHolder(inf.inflate(R.layout.item_header, p, false)) {}
        else RowVH(ItemRowBinding.inflate(inf, p, false))
    }
    override fun onBindViewHolder(h: RecyclerView.ViewHolder, p: Int) {
        val r = getItem(p)
        if (h is RowVH) {
            val b = h.b
            b.title.text = r.title; b.title.verifiedFor(r.contact); b.sub.text = r.sub; b.sub.visibility = if (r.sub.isEmpty()) View.GONE else View.VISIBLE; b.trailing.text = r.trailing
            when {
                r.ownAvatar -> b.avatar.bind(Prefs.name, Prefs.color, Prefs.photo, 0, r.ring)
                r.contact != null -> b.avatar.bindContact(r.contact, r.ring, r.online)
                else -> b.avatar.bind(r.title, b.root.context.accent(), null, r.icon, r.ring)
            }
            b.root.setOnClickListener { r.click?.invoke() }
            b.root.setOnLongClickListener { r.long?.invoke(); r.long != null }
        } else (h.itemView as TextView).text = r.title
    }
    class RowVH(val b: ItemRowBinding) : RecyclerView.ViewHolder(b.root)
}

// ---------- Obrolan ----------
class ChatsFragment : Fragment() {
    private var _b: FragmentListBinding? = null
    private val b get() = _b!!
    private var archived = false
    private var query = ""
    private var filter = "all"
    private var remotePrefsSyncedAt = 0L
    private var remoteFoldersSyncedAt = 0L
    private var remoteFolders = JSONArray()
    private var activeFolderId = ""
    private val adapter = ChatAdapter({ ChatActivity.open(requireContext(), it.c.id) }, { showActions(it) })

    override fun onCreateView(i: LayoutInflater, c: ViewGroup?, s: Bundle?): View { _b = FragmentListBinding.inflate(i, c, false); return b.root }

    override fun onViewCreated(v: View, s: Bundle?) {
        b.rv.layoutManager = LinearLayoutManager(requireContext()); b.rv.adapter = adapter
        b.rv.itemAnimator = androidx.recyclerview.widget.DefaultItemAnimator().apply { changeDuration = 0 }
        b.filterAll.setOnClickListener { setFilter("all") }
        b.filterUnread.setOnClickListener { setFilter("unread") }
        b.filterFavorites.setOnClickListener { setFilter("favorites") }
        b.filterGroups.setOnClickListener { setFilter("groups") }
        b.rv.addOnScrollListener(object : RecyclerView.OnScrollListener() {
            private var lastDirection = 0
            override fun onScrolled(recyclerView: RecyclerView, dx: Int, dy: Int) {
                super.onScrolled(recyclerView, dx, dy)
                if (kotlin.math.abs(dy) < 5) return
                val next = if (dy > 0) 1 else -1
                if (next != lastDirection) {
                    lastDirection = next
                    val nav = (activity as? MainActivity)?.b?.navWrap ?: return
                    nav.animate().translationY(if (next > 0) nav.height.toFloat() + requireContext().dp(20).toFloat() else 0f).setDuration(180).start()
                }
            }
        })
        b.fab.setOnClickListener { (activity as MainActivity).showTab(3) }
        b.btnSearch.setOnClickListener {
            val show = b.searchBox.visibility != View.VISIBLE
            b.searchBox.visibility = if (show) View.VISIBLE else View.GONE
            if (!show) { b.searchBox.setText(""); hideKeyboard(b.searchBox) } else b.searchBox.requestFocus()
        }
        b.searchBox.addTextChangedListener { query = it.toString(); viewLifecycleOwner.lifecycleScope.launch { refresh() } }
        b.btnMore.setOnClickListener {
            val pm = PopupMenu(requireContext(), it)
            pm.menu.add(0, 1, 0, "Grup baru"); pm.menu.add(0, 2, 1, "Pesan berbintang")
            pm.menu.add(0, 3, 2, if (archived) "Kembali ke obrolan" else "Diarsipkan")
            pm.menu.add(0, 4, 3, "Kelola folder chat"); pm.menu.add(0, 5, 4, "Hapus filter folder")
            pm.setOnMenuItemClickListener { m ->
                when (m.itemId) {
                    1 -> showNewGroup(requireContext())
                    2 -> startActivity(Intent(requireContext(), StarredActivity::class.java))
                    3 -> { archived = !archived; b.title.text = if (archived) "Diarsipkan" else "R,K,A CHAT"; if (archived) { filter = "all"; b.filterAll.isChecked = true }; (activity as? MainActivity)?.b?.navWrap?.translationY = 0f; viewLifecycleOwner.lifecycleScope.launch { refresh() } }
                    4 -> manageFolders()
                    5 -> { activeFolderId = ""; renderFolders(); viewLifecycleOwner.lifecycleScope.launch { refresh() } }
                }; true
            }
            pm.show()
        }
        observe { refresh() }
    }

    private suspend fun syncFoldersIfNeeded(force: Boolean = false) {
        if (!force && System.currentTimeMillis() - remoteFoldersSyncedAt < 15000L) return
        try { remoteFolders = Net.apiRequest("chat-folders").optJSONArray("folders") ?: JSONArray(); remoteFoldersSyncedAt = System.currentTimeMillis() }
        catch (_: Exception) { if (remoteFolders.length() == 0) remoteFolders = JSONArray() }
    }

    private fun renderFolders() {
        val bar = b.foldersBar; bar.removeAllViews()
        val ctx = context ?: return
        fun chip(label: String, selected: Boolean, click: () -> Unit, long: (() -> Unit)? = null) {
            val v = TextView(ctx).apply {
                text = label; textSize = 12f; setTypeface(typeface, if (selected) 1 else 0)
                setTextColor(if (selected) ctx.getColor(android.R.color.white) else ctx.getColor(R.color.ck_text))
                background = GradientDrawable().apply { cornerRadius = ctx.dp(18).toFloat(); setColor(if (selected) ctx.accent() else ctx.getColor(R.color.ck_chip)); setStroke(ctx.dp(1), ctx.getColor(R.color.ck_divider)) }
                setPadding(ctx.dp(13), ctx.dp(8), ctx.dp(13), ctx.dp(8)); layoutParams = LinearLayout.LayoutParams(-2, -2).apply { marginEnd = ctx.dp(7) }
                setOnClickListener { click() }; if (long != null) setOnLongClickListener { long(); true }
            }
            bar.addView(v)
        }
        chip("Semua", activeFolderId.isBlank(), { activeFolderId = ""; refreshFolderSelection() })
        for (i in 0 until remoteFolders.length()) {
            val folder = remoteFolders.optJSONObject(i) ?: continue
            val id = folder.optString("id")
            chip(folder.optString("name"), activeFolderId == id, { activeFolderId = id; refreshFolderSelection() }) {
                val actions: Array<CharSequence> = arrayOf("Edit folder", "Hapus folder")
                val listener = android.content.DialogInterface.OnClickListener { _, action ->
                    if (action == 0) editFolder(id) else deleteFolder(id)
                }
                MaterialAlertDialogBuilder(ctx)
                    .setTitle(folder.optString("name"))
                    .setItems(actions, listener)
                    .show()
            }
        }
        chip("＋", false, { manageFolders() })
        b.foldersScroll.visibility = View.VISIBLE
    }

    private fun refreshFolderSelection() { renderFolders(); viewLifecycleOwner.lifecycleScope.launch { refresh() } }

    private fun manageFolders() {
        val input = EditText(requireContext()).apply { hint = "Nama folder"; setSingleLine() }
        MaterialAlertDialogBuilder(requireContext()).setTitle("Buat folder chat").setView(input).setNegativeButton("Batal", null).setPositiveButton("Pilih chat") { _, _ ->
            val name = input.text?.toString()?.trim().orEmpty(); if (name.isBlank()) return@setPositiveButton toast("Nama folder wajib diisi")
            chooseFolderChats(name, emptyList())
        }.show()
    }

    private fun editFolder(folderId: String) {
        val folder = (0 until remoteFolders.length()).mapNotNull { remoteFolders.optJSONObject(it) }.firstOrNull { it.optString("id") == folderId } ?: return
        val name = EditText(requireContext()).apply { hint = "Nama folder"; setText(folder.optString("name")); setSingleLine() }
        MaterialAlertDialogBuilder(requireContext()).setTitle("Edit folder").setView(name).setNegativeButton("Batal", null).setPositiveButton("Pilih chat") { _, _ -> chooseFolderChats(name.text?.toString()?.trim().orEmpty(), folder.optJSONArray("conversationIds")?.let { arr -> (0 until arr.length()).map { arr.optString(it) } } ?: emptyList(), folderId, folder) }.show()
    }

    private fun chooseFolderChats(name: String, selectedIds: List<String>, folderId: String? = null, previous: org.json.JSONObject? = null) {
        val contacts = Repo.allContacts().filter { !it.isBot }.sortedBy { it.name }
        val checked = BooleanArray(contacts.size) { contacts[it].id in selectedIds }
        MaterialAlertDialogBuilder(requireContext()).setTitle("Chat dalam folder")
            .setMultiChoiceItems(contacts.map { it.name }.toTypedArray(), checked) { _, which, value -> checked[which] = value }
            .setNegativeButton("Batal", null).setPositiveButton("Simpan") { _, _ ->
                viewLifecycleOwner.lifecycleScope.launch {
                    try {
                        val folders = JSONArray()
                        for (i in 0 until remoteFolders.length()) { val f = remoteFolders.optJSONObject(i) ?: continue; if (f.optString("id") != folderId) folders.put(JSONObject(f.toString())) }
                        val ids = JSONArray(); contacts.filterIndexed { i, c -> checked[i] }.forEach { ids.put(it.id) }
                        val row = JSONObject().put("id", folderId ?: "folder_${System.currentTimeMillis()}").put("name", name.take(32)).put("types", previous?.optJSONArray("types") ?: JSONArray().put("direct").put("group")).put("conversationIds", ids).put("includeArchived", previous?.optBoolean("includeArchived") ?: false)
                        folders.put(row); Net.apiRequest("chat-folders", "PUT", JSONObject().put("folders", folders)); syncFoldersIfNeeded(true); renderFolders(); toast("Folder disimpan")
                    } catch (e: Exception) { toast(e.message ?: "Folder gagal disimpan") }
                }
            }.show()
    }

    private fun deleteFolder(folderId: String) {
        MaterialAlertDialogBuilder(requireContext()).setTitle("Hapus folder?").setPositiveButton("Hapus") { _, _ ->
            viewLifecycleOwner.lifecycleScope.launch { try { val folders = JSONArray(); for (i in 0 until remoteFolders.length()) { val f = remoteFolders.optJSONObject(i) ?: continue; if (f.optString("id") != folderId) folders.put(JSONObject(f.toString())) }; Net.apiRequest("chat-folders", "PUT", JSONObject().put("folders", folders)); if (activeFolderId == folderId) activeFolderId = ""; syncFoldersIfNeeded(true); renderFolders(); refresh() } catch (e: Exception) { toast(e.message ?: "Folder gagal dihapus") } }
        }.setNegativeButton("Batal", null).show()
    }

    private fun setFilter(value: String) {
        filter = value
        viewLifecycleOwner.lifecycleScope.launch { refresh() }
    }

    /** Pull per-account conversation preferences so Android and Web show the same state. */
    private suspend fun syncRemotePreferencesIfNeeded() {
        val now = System.currentTimeMillis()
        if (now - remotePrefsSyncedAt < 15_000L) return
        try {
            val response = Net.apiRequest("conversations")
            val conversations = response.optJSONArray("conversations") ?: return
            val favorites = Prefs.favoriteChats.toMutableSet()
            val timers = Prefs.timers.toMutableMap()
            for (index in 0 until conversations.length()) {
                val item = conversations.optJSONObject(index) ?: continue
                val id = item.optString("id").takeIf { it.isNotBlank() } ?: continue
                val preferences = item.optJSONObject("preferences") ?: org.json.JSONObject()
                val local = Repo.contact(id)
                if (local != null) {
                    val updated = local.copy(
                        pinned = preferences.optBoolean("pinned", local.pinned),
                        muted = preferences.optBoolean("muted", local.muted),
                        archived = preferences.optBoolean("archived", local.archived)
                    )
                    if (updated != local) Repo.saveContact(updated)
                }
                if (preferences.optBoolean("favorite", false)) favorites.add(id) else favorites.remove(id)
                val seconds = item.optInt("disappearingSeconds", 0).coerceIn(0, 2_592_000)
                if (seconds == 0) timers.remove(id) else timers[id] = seconds
            }
            Prefs.favoriteChats = favorites
            Prefs.timers = timers
            remotePrefsSyncedAt = now
        } catch (_: Exception) {
            // Keep the last local state while offline; retry on a later refresh.
        }
    }

    private suspend fun refresh() {
        val rows = withContext(Dispatchers.IO) {
            syncRemotePreferencesIfNeeded()
            syncFoldersIfNeeded()
            var list = Repo.chatRows(archived, query, filter)
            if (activeFolderId.isNotBlank()) {
                val folder = (0 until remoteFolders.length()).mapNotNull { remoteFolders.optJSONObject(it) }.firstOrNull { it.optString("id") == activeFolderId }
                if (folder == null) { activeFolderId = "" } else {
                    val ids = folder.optJSONArray("conversationIds") ?: JSONArray()
                    val allowed = (0 until ids.length()).map { ids.optString(it) }.toSet()
                    list = list.filter { it.c.id in allowed }
                }
            }
            list
        }
        renderFolders()
        adapter.submitList(rows)
        b.empty.visibility = if (rows.isEmpty()) View.VISIBLE else View.GONE
        b.empty.text = when {
            archived -> "Tidak ada obrolan diarsipkan"
            query.isNotBlank() -> "Tidak ditemukan"
            filter == "unread" -> "Tidak ada pesan yang belum dibaca"
            filter == "favorites" -> "Belum ada obrolan favorit. Tahan obrolan untuk menambahkannya."
            filter == "groups" -> "Belum ada grup"
            else -> "Belum ada obrolan.\nKetuk tombol + untuk memulai."
        }
    }

    private fun showActions(r: ChatRow) {
        val c = r.c
        val isFavorite = c.id in Prefs.favoriteChats
        val items = arrayOf(if (c.pinned) "Lepas sematan" else "Sematkan", if (c.muted) "Aktifkan notifikasi" else "Bisukan",
            if (c.archived) "Keluarkan dari arsip" else "Arsipkan", if (isFavorite) "Hapus dari favorit" else "Tambahkan ke favorit", "Hapus obrolan")
        MaterialAlertDialogBuilder(requireContext()).setTitle(c.name).setItems(items) { _, i ->
            lifecycleScope.launch(Dispatchers.IO) {
                when (i) {
                    0 -> {
                        val value = !c.pinned
                        Repo.setFlag(c.id, "pinned", value)
                        try { Net.apiRequest("/conversations/${java.net.URLEncoder.encode(c.id, "UTF-8")}/preferences", "PUT", org.json.JSONObject().put("pinned", value)) } catch (_: Exception) { }
                    }
                    1 -> {
                        val value = !c.muted
                        Repo.setFlag(c.id, "muted", value)
                        try { Net.apiRequest("/conversations/${java.net.URLEncoder.encode(c.id, "UTF-8")}/preferences", "PUT", org.json.JSONObject().put("muted", value)) } catch (_: Exception) { }
                    }
                    2 -> {
                        val value = !c.archived
                        Repo.setFlag(c.id, "archived", value)
                        try { Net.apiRequest("/conversations/${java.net.URLEncoder.encode(c.id, "UTF-8")}/preferences", "PUT", org.json.JSONObject().put("archived", value)) } catch (_: Exception) { }
                    }
                    3 -> {
                        val next = Prefs.favoriteChats.toMutableSet()
                        val value = c.id !in next
                        if (value) next.add(c.id) else next.remove(c.id)
                        Prefs.favoriteChats = next
                        try { Net.apiRequest("/conversations/${java.net.URLEncoder.encode(c.id, "UTF-8")}/preferences", "PUT", org.json.JSONObject().put("favorite", value)) } catch (_: Exception) { }
                        Repo.notifyChange()
                    }
                    4 -> withContext(Dispatchers.Main) {
                        MaterialAlertDialogBuilder(requireContext()).setMessage("Hapus obrolan dengan ${c.name}?")
                            .setPositiveButton("Hapus") { _, _ -> lifecycleScope.launch(Dispatchers.IO) { if (c.isGroup) Repo.deleteContact(c.id) else Repo.clearChat(c.id) } }
                            .setNegativeButton("Batal", null).show()
                    }
                }
            }
        }.show()
    }

    override fun onDestroyView() { super.onDestroyView(); _b = null }
}

class ChatAdapter(val click: (ChatRow) -> Unit, val long: (ChatRow) -> Unit) : ListAdapter<ChatRow, ChatAdapter.VH>(object : DiffUtil.ItemCallback<ChatRow>() {
    override fun areItemsTheSame(a: ChatRow, b: ChatRow) = a.c.id == b.c.id
    override fun areContentsTheSame(a: ChatRow, b: ChatRow) = a == b
}) {
    class VH(val b: ItemChatBinding) : RecyclerView.ViewHolder(b.root)
    override fun onCreateViewHolder(p: ViewGroup, t: Int) = VH(ItemChatBinding.inflate(LayoutInflater.from(p.context), p, false))
    override fun onBindViewHolder(h: VH, p: Int) {
        val r = getItem(p); val b = h.b; val c = r.c; val ctx = b.root.context
        b.avatar.bindContact(c, 0, r.online && !c.isGroup)
        b.name.text = c.name; b.name.verifiedFor(c)
        val last = r.last
        b.tick.visibility = View.GONE; b.pvIcon.visibility = View.GONE
        if (r.typing != null) {
            b.preview.text = r.typing; b.preview.setTextColor(ctx.accent())
        } else {
            b.preview.setTextColor(ctx.getColor(R.color.ck_text2))
            if (last == null) b.preview.text = "Grup dibuat"
            else {
                var t = msgPreview(last)
                if (!last.outgoing && c.isGroup) t = (Repo.contact(last.sender)?.name?.substringBefore(' ') ?: "") + ": " + t
                b.preview.text = t
                val pi = previewIcon(last)
                if (pi != 0) { b.pvIcon.visibility = View.VISIBLE; b.pvIcon.setImageResource(pi); b.pvIcon.imageTintList = android.content.res.ColorStateList.valueOf(ctx.getColor(R.color.ck_text2)) }
                if (last.outgoing && !last.deleted) { b.tick.visibility = View.VISIBLE; tickInto(b.tick, last.status) }
            }
        }
        b.time.text = last?.let { fmtListTime(it.ts) } ?: ""
        b.time.setTextColor(if (r.unread > 0) ctx.accent() else ctx.getColor(R.color.ck_text2))
        b.badge.visibility = if (r.unread > 0) View.VISIBLE else View.GONE
        b.badge.text = if (r.unread > 99) "99+" else r.unread.toString()
        b.badge.backgroundTintList = android.content.res.ColorStateList.valueOf(if (c.muted) ctx.getColor(R.color.ck_text2) else ctx.accent())
        b.muted.visibility = if (c.muted) View.VISIBLE else View.GONE
        b.pinned.visibility = if (c.pinned) View.VISIBLE else View.GONE
        b.root.setOnClickListener { click(r) }
        b.root.setOnLongClickListener { long(r); true }
    }
}

fun tickInto(iv: ImageView, status: Int, onAccent: Boolean = false) {
    iv.setImageResource(when (status) { 0 -> R.drawable.ic_clock; 1 -> R.drawable.ic_check; else -> R.drawable.ic_done_all })
    val read = if (onAccent) 0xFF7DF3FF.toInt() else 0xFF2FB8E6.toInt()
    val idle = if (onAccent) 0xCCFFFFFF.toInt() else iv.context.getColor(R.color.ck_text2)
    iv.imageTintList = android.content.res.ColorStateList.valueOf(if (status >= 3) read else idle)
}

fun showNewGroup(ctx: android.content.Context) {
    val people = Repo.allContacts().filter { !it.isGroup }.sortedBy { it.name }
    if (people.isEmpty()) return
    val et = EditText(ctx).apply { hint = "Nama grup"; setSingleLine() }
    val checked = BooleanArray(people.size)
    val lv = ListView(ctx).apply {
        choiceMode = ListView.CHOICE_MODE_MULTIPLE
        adapter = ArrayAdapter(ctx, android.R.layout.simple_list_item_multiple_choice, people.map { it.name + if (it.isBot) " (bot)" else "" })
        setOnItemClickListener { _, _, pos, _ -> checked[pos] = isItemChecked(pos) }
    }
    val box = LinearLayout(ctx).apply {
        orientation = LinearLayout.VERTICAL; setPadding(ctx.dp(20), ctx.dp(8), ctx.dp(20), 0)
        addView(et); addView(TextView(ctx).apply { text = "Pilih anggota"; setPadding(0, ctx.dp(12), 0, ctx.dp(4)) })
        addView(lv, LinearLayout.LayoutParams(-1, ctx.dp(240)))
    }
    MaterialAlertDialogBuilder(ctx).setTitle("Grup baru").setView(box).setPositiveButton("Buat") { _, _ ->
        val sel = people.filterIndexed { i, _ -> checked[i] }.map { it.id }
        val name = et.text.toString().trim()
        if (name.isEmpty() || sel.isEmpty()) { ctx.toast("Isi nama grup dan pilih minimal 1 anggota"); return@setPositiveButton }
        Chat.createGroup(name, sel)
        ctx.toast("Grup \"$name\" dibuat")
    }.setNegativeButton("Batal", null).show()
}

// ---------- Kontak ----------
class ContactsFragment : Fragment() {
    private var _b: FragmentListBinding? = null
    private val b get() = _b!!
    private val adapter = RowAdapter()
    private var query = ""

    override fun onCreateView(i: LayoutInflater, c: ViewGroup?, s: Bundle?): View { _b = FragmentListBinding.inflate(i, c, false); return b.root }

    override fun onViewCreated(v: View, s: Bundle?) {
        b.title.text = "Kontak"; b.btnMore.visibility = View.GONE; b.fab.visibility = View.GONE; b.filterScroll.visibility = View.GONE
        b.searchBox.hint = "Cari kontak"
        b.rv.layoutManager = LinearLayoutManager(requireContext()); b.rv.adapter = adapter
        b.btnSearch.setOnClickListener {
            val show = b.searchBox.visibility != View.VISIBLE
            b.searchBox.visibility = if (show) View.VISIBLE else View.GONE
            if (!show) { b.searchBox.setText(""); hideKeyboard(b.searchBox) } else b.searchBox.requestFocus()
        }
        b.searchBox.addTextChangedListener { query = it.toString(); viewLifecycleOwner.lifecycleScope.launch { refresh() } }
        observe { refresh() }
        viewLifecycleOwner.lifecycleScope.launch { Net.notice.collect { toast(it) } }
    }

    private suspend fun refresh() {
        val all = withContext(Dispatchers.IO) { Repo.allContacts().filter { !it.isGroup && it.name.contains(query, true) } }
        val rows = ArrayList<Row>()
        val ctx = requireContext()
        if (query.isBlank()) {
            rows.add(Row(1, "a_group", "Grup baru", "Buat grup dengan beberapa kontak", icon = R.drawable.ic_group, click = { showNewGroup(ctx) }))
            rows.add(Row(1, "a_add", "Tambah kontak lewat ID", "Masukkan ID tamu temanmu", icon = R.drawable.ic_add, click = { addByIdDialog(ctx) }))
            rows.add(Row(1, "a_bots", "Jelajahi bot", "Temukan bot buatan pengguna R,K,A CHAT", icon = R.drawable.ic_bot, click = { (activity as? androidx.appcompat.app.AppCompatActivity)?.let { BotTools.directory(it) } }))
        }
        val people = all.filter { !it.botLike }.sortedWith(compareByDescending<Contact> { Repo.isOnline(it) }.thenBy { it.name.lowercase() })
        val bots = all.filter { it.botLike }
        if (people.isNotEmpty()) {
            rows.add(Row(0, "h_people", "Pengguna R,K,A CHAT"))
            people.forEach { c -> rows.add(Row(1, c.id, c.name, c.about, c, online = Repo.isOnline(c), trailing = if (Repo.isOnline(c)) "online" else "", click = { ChatActivity.open(ctx, c.id) }, long = { confirmDelete(c) })) }
        } else if (query.isBlank()) {
            rows.add(Row(0, "h_people", "Pengguna R,K,A CHAT"))
            rows.add(Row(1, "none", "Belum ada pengguna lain", "Tambahkan teman lewat ID tamu mereka (lihat di Setelan), atau mereka yang mengirim pesan lebih dulu.", icon = R.drawable.ic_search))
        }
        if (bots.isNotEmpty()) {
            rows.add(Row(0, "h_bots", "Bot"))
            bots.forEach { c -> rows.add(Row(1, c.id, c.name, c.about, c, online = true, click = { ChatActivity.open(ctx, c.id) })) }
        }
        adapter.submitList(rows)
    }

    private fun confirmDelete(c: Contact) {
        MaterialAlertDialogBuilder(requireContext()).setMessage("Hapus ${c.name} dan semua obrolannya?")
            .setPositiveButton("Hapus") { _, _ -> lifecycleScope.launch(Dispatchers.IO) { Repo.deleteContact(c.id) } }.setNegativeButton("Batal", null).show()
    }

    override fun onDestroyView() { super.onDestroyView(); _b = null }
}

// ---------- Status ----------
class StatusFragment : Fragment() {
    private var _b: FragmentListBinding? = null
    private val b get() = _b!!
    private val adapter = RowAdapter()
    private var pendingColor = Palette.status[0]
    private val pickImage = registerForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri -> if (uri != null) askCaption(1, uri) }
    private val pickVideo = registerForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri -> if (uri != null) askCaption(3, uri) }
    private val pickAudio = registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri -> if (uri != null) askCaption(2, uri) }
    private val askMic = registerForActivityResult(ActivityResultContracts.RequestPermission()) { ok -> if (ok) recordStatus() else requireContext().toast("Izin mikrofon dibutuhkan untuk merekam") }

    override fun onCreateView(i: LayoutInflater, c: ViewGroup?, s: Bundle?): View { _b = FragmentListBinding.inflate(i, c, false); return b.root }

    private fun askCaption(k: Int, uri: android.net.Uri) {
        val ctx = requireContext()
        if (k == 2) { Chat.postStatusMedia(ctx, uri, k, "", pendingColor); ctx.toast("Mengunggah status…"); return }
        ctx.input("Keterangan (opsional)", "Tulis keterangan", "", "Posting") { t -> Chat.postStatusMedia(ctx, uri, k, t.trim(), pendingColor); ctx.toast("Mengunggah status…") }
    }

    private fun recordStatus() {
        val ctx = requireContext()
        val f = File(ctx.cacheDir, "status_rec.m4a")
        val rec = try { android.media.MediaRecorder(ctx).apply { setAudioSource(android.media.MediaRecorder.AudioSource.MIC); setOutputFormat(android.media.MediaRecorder.OutputFormat.MPEG_4); setAudioEncoder(android.media.MediaRecorder.AudioEncoder.AAC); setAudioEncodingBitRate(96000); setOutputFile(f.absolutePath); prepare(); start() } } catch (_: Exception) { ctx.toast("Tidak bisa merekam"); return }
        val t0 = System.currentTimeMillis(); val tv = TextView(ctx).apply { text = "00:00"; textSize = 36f; gravity = android.view.Gravity.CENTER; setPadding(0, ctx.dp(24), 0, ctx.dp(8)); setTextColor(ctx.getColor(R.color.ck_text)) }
        val h = android.os.Handler(android.os.Looper.getMainLooper()); val tk = object : Runnable { override fun run() { val s = (System.currentTimeMillis() - t0) / 1000; tv.text = "%02d:%02d".format(s / 60, s % 60); h.postDelayed(this, 500) } }; h.post(tk)
        fun finish(send: Boolean) {
            h.removeCallbacks(tk); val dur = System.currentTimeMillis() - t0
            try { rec.stop() } catch (_: Exception) {}; try { rec.release() } catch (_: Exception) {}
            if (send && dur > 700) Chat.postStatusFile(f, 2, dur, "") else f.delete()
        }
        MaterialAlertDialogBuilder(ctx).setTitle("Merekam status suara").setView(tv).setCancelable(false)
            .setPositiveButton("Kirim") { _, _ -> finish(true) }.setNegativeButton("Batal") { _, _ -> finish(false) }.show()
    }

    private fun chooseStatusType() {
        val ctx = requireContext()
        val items = arrayOf("Teks", "Foto", "Video (maks. 60 detik)", "Rekam suara", "Pilih audio")
        MaterialAlertDialogBuilder(ctx).setTitle("Status baru").setItems(items) { _, i ->
            when (i) {
                0 -> addStatus()
                1 -> pickImage.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly))
                2 -> pickVideo.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.VideoOnly))
                3 -> if (androidx.core.content.ContextCompat.checkSelfPermission(ctx, android.Manifest.permission.RECORD_AUDIO) == android.content.pm.PackageManager.PERMISSION_GRANTED) recordStatus() else askMic.launch(android.Manifest.permission.RECORD_AUDIO)
                else -> pickAudio.launch(arrayOf("audio/*"))
            }
        }.show()
    }

    override fun onViewCreated(v: View, s: Bundle?) {
        b.title.text = "Status"; b.btnMore.visibility = View.GONE; b.btnSearch.visibility = View.GONE
        b.fab.setImageResource(R.drawable.ic_edit)
        b.fab.setOnClickListener { chooseStatusType() }
        b.rv.layoutManager = LinearLayoutManager(requireContext()); b.rv.adapter = adapter
        observe { refresh() }
    }

    private suspend fun refresh() {
        val st = withContext(Dispatchers.IO) { Repo.statuses() }
        val ctx = requireContext()
        val mine = st.filter { it.author == Prefs.myId }
        val rows = ArrayList<Row>()
        rows.add(Row(1, "me", "Status saya", if (mine.isEmpty()) "Ketuk untuk menambah status" else "${mine.size} pembaruan • " + fmtListTime(mine.last().ts) + " " + fmtClock(mine.last().ts),
            ownAvatar = true, ring = if (mine.isEmpty()) 0 else ctx.accent(), click = { if (mine.isEmpty()) chooseStatusType() else StatusViewerActivity.open(ctx, Prefs.myId) }, long = { chooseStatusType() }))
        val others = st.filter { it.author != Prefs.myId }.groupBy { it.author }
        if (others.isNotEmpty()) rows.add(Row(0, "h_recent", "Pembaruan terbaru"))
        others.entries.sortedByDescending { e -> e.value.maxOf { it.ts } }.forEach { (aid, list) ->
            val c = withContext(Dispatchers.IO) { Repo.contact(aid) } ?: return@forEach
            val unseen = list.any { !it.viewed }
            rows.add(Row(1, "s_$aid", c.name, "${list.size} pembaruan • " + fmtClock(list.maxOf { it.ts }), c,
                ring = if (unseen) ctx.accent() else ctx.getColor(R.color.ck_divider), click = { StatusViewerActivity.open(ctx, aid) }))
        }
        adapter.submitList(rows)
    }

    private fun addStatus() {
        val ctx = requireContext()
        var color = Palette.status[0]
        val et = EditText(ctx).apply {
            hint = "Tulis status…"; setHintTextColor(0xB0FFFFFF.toInt()); setTextColor(0xFFFFFFFF.toInt()); textSize = 22f; gravity = android.view.Gravity.CENTER
            minHeight = ctx.dp(180); setBackgroundColor(color); setPadding(ctx.dp(16), ctx.dp(16), ctx.dp(16), ctx.dp(16)); maxLines = 6
        }
        val songTitle = EditText(ctx).apply { hint = "Judul lagu"; setSingleLine(); visibility = View.GONE }
        val songArtist = EditText(ctx).apply { hint = "Artis"; setSingleLine(); visibility = View.GONE }
        val songUrl = EditText(ctx).apply { hint = "Tautan lagu (Apple Music / Spotify / YouTube Music)"; setSingleLine(); inputType = android.text.InputType.TYPE_CLASS_TEXT or android.text.InputType.TYPE_TEXT_VARIATION_URI; visibility = View.GONE }
        val addSong = com.google.android.material.button.MaterialButton(ctx).apply { text = "♫ Tambahkan lagu"; isAllCaps = false }
        addSong.setOnClickListener {
            val show = songTitle.visibility != View.VISIBLE
            val visibility = if (show) View.VISIBLE else View.GONE
            songTitle.visibility = visibility; songArtist.visibility = visibility; songUrl.visibility = visibility
            addSong.text = if (show) "Tutup info lagu" else "♫ Tambahkan lagu"
        }
        val box = LinearLayout(ctx).apply {
            orientation = LinearLayout.VERTICAL; setPadding(ctx.dp(20), ctx.dp(8), ctx.dp(20), 0)
            addView(et); addView(ctx.colorRow(Palette.status, color) { color = it; et.setBackgroundColor(it) })
            addView(addSong); addView(songTitle); addView(songArtist); addView(songUrl)
            addView(TextView(ctx).apply { text = "Status hilang setelah 24 jam. Musik ditampilkan sebagai kartu tautan; pemutaran dilakukan di aplikasi penyedia musik."; textSize = 12f; setPadding(0, ctx.dp(8), 0, 0) })
        }
        MaterialAlertDialogBuilder(ctx).setTitle("Status baru").setView(box).setPositiveButton("Posting") { _, _ ->
            val t = et.text.toString().trim()
            val title = songTitle.text.toString().trim(); val artist = songArtist.text.toString().trim(); val url = songUrl.text.toString().trim()
            if (t.isEmpty()) { ctx.toast("Tulis status terlebih dahulu"); return@setPositiveButton }
            if (songTitle.visibility == View.VISIBLE) {
                val host = runCatching { android.net.Uri.parse(url).host.orEmpty().lowercase() }.getOrDefault("")
                val allowed = listOf("music.apple.com", "open.spotify.com", "music.youtube.com", "youtu.be", "youtube.com")
                if (title.isBlank() || artist.isBlank() || !url.startsWith("https://") || allowed.none { host == it || host.endsWith(".$it") }) {
                    ctx.toast("Lengkapi judul, artis, dan tautan HTTPS dari layanan yang didukung"); return@setPositiveButton
                }
            }
            Chat.postStatus(t, color, title, artist, url)
        }.setNegativeButton("Batal", null).show()
    }

    override fun onDestroyView() { super.onDestroyView(); _b = null }
}

fun addByIdDialog(ctx: android.content.Context) {
    ctx.input("Tambah kontak", "ID tamu (12 karakter)", "", "Cari") { id -> if (id.length >= 6) Net.lookup(id) else ctx.toast("ID tidak valid") }
}
