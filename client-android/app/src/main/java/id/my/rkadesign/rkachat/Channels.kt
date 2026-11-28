package id.my.rkadesign.rkachat

import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Bundle
import android.text.SpannableStringBuilder
import android.text.Spanned
import android.text.style.ImageSpan
import android.util.Base64
import android.view.Gravity
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.*
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.core.graphics.ColorUtils
import androidx.fragment.app.Fragment
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.repeatOnLifecycle
import androidx.recyclerview.widget.LinearLayoutManager
import androidx.recyclerview.widget.RecyclerView
import id.my.rkadesign.rkachat.databinding.FragmentListBinding
import com.google.android.material.bottomsheet.BottomSheetDialog
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import kotlinx.coroutines.*
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

// ============================ data ============================
data class ChPost(
    val id: String, val cid: String, val author: String, val k: Int, val body: String, val media: String?, val dur: Long, val ts: Long,
    val edited: Boolean, val deleted: Boolean, val views: Int, val reacts: Map<String, Int>, val mine: String,
    val an: String = "", val av: Boolean = false, val reply: JSONObject? = null, val pin: Int = 0, val poll: JSONObject? = null
)

data class Chan(
    val id: String, val name: String, val about: String, val photo: String, val cat: String, val owner: String, val ownerName: String, val ownerVer: Boolean,
    val subs: Int, val created: Long, val verified: Boolean, val role: String?, val lastTs: Long, val mute: Boolean, val last: ChPost?,
    val open: Boolean = false, val vnote: String = ""
) {
    val canChat get() = joined && (canPost || open)
    val joined get() = role != null
    val canPost get() = role == "owner" || role == "admin"
    val color get() = Palette.avatar[(id.hashCode() and 0x7fffffff) % Palette.avatar.size]
}

val CHANNEL_CATS = linkedMapOf("umum" to "Umum", "berita" to "Berita", "hiburan" to "Hiburan", "teknologi" to "Teknologi", "game" to "Game", "pendidikan" to "Pendidikan", "musik" to "Musik", "olahraga" to "Olahraga", "bisnis" to "Bisnis", "komunitas" to "Komunitas")

/** Status dan koneksi saluran (kanal komunitas publik). Semua data berasal dari server secara realtime. */
object Channels {
    val mine = MutableStateFlow<List<Chan>>(emptyList())
    val events = MutableSharedFlow<JSONObject>(extraBufferCapacity = 64)
    @Volatile var viewing: String? = null
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    fun post(j: JSONObject): ChPost {
        val r = HashMap<String, Int>(); j.optJSONObject("reacts")?.let { o -> o.keys().forEach { r[it] = o.optInt(it) } }
        return ChPost(j.getString("id"), j.optString("cid"), j.optString("author"), j.optInt("k"), j.optString("body"), if (j.isNull("media")) null else j.optString("media"), j.optLong("dur"), j.optLong("ts"),
            j.optBoolean("edited"), j.optBoolean("deleted"), j.optInt("views"), r, j.optString("mine"), j.optString("an"), j.optInt("av") == 1, j.optJSONObject("reply"), j.optInt("pin"), j.optJSONObject("poll"))
    }

    fun chan(j: JSONObject) = Chan(j.getString("id"), j.optString("name"), j.optString("about"), j.optString("photo"), j.optString("cat", "umum"), j.optString("owner"), j.optString("ownerName"), j.optInt("ownerVer") == 1,
        j.optInt("subs"), j.optLong("created"), j.optBoolean("verified"), if (j.isNull("role")) null else j.optString("role").ifEmpty { null }, j.optLong("lastTs"), j.optBoolean("mute"), j.optJSONObject("last")?.let { post(it) }, j.optBoolean("open"), j.optString("vnote"))

    fun list(a: JSONArray?): List<Chan> = if (a == null) emptyList() else (0 until a.length()).map { chan(a.getJSONObject(it)) }

    private val notifSp get() = Prefs.accountPreferences("chnotif")
    fun refreshMine() { scope.launch {
        val r = Net.rpc(JSONObject().put("t", "ch_mine")) ?: return@launch; val l = list(r.optJSONArray("list")); mine.value = l
        for (c in l) { val p = c.last ?: continue
            if (notifSp.getLong(c.id, -1L) < 0) { notifSp.edit().putLong(c.id, c.lastTs).apply(); continue }
            if (c.lastTs > notifSp.getLong(c.id, 0L)) { notifSp.edit().putLong(c.id, c.lastTs).apply(); if (!c.mute && viewing != c.id && p.author != Prefs.myId && c.lastTs > lastRead(c.id)) notifyPost(Repo.ctx, c.id, c.name, p) } }
    } }

    /** Foto saluran (base64 dari server) disimpan sebagai berkas agar bisa dipakai AvatarView. */
    fun photoPath(c: Chan): String? {
        if (c.photo.isEmpty()) return null
        return try {
            val f = File(Repo.avatarDir(), "ch_${c.id}_${c.photo.length}.jpg")
            if (!f.exists()) f.writeBytes(Base64.decode(c.photo.substringAfter("base64,"), Base64.DEFAULT)); f.absolutePath
        } catch (_: Exception) { null }
    }

    private val readSp get() = Prefs.accountPreferences("chread")
    fun lastRead(id: String) = readSp.getLong(id, 0L)
    fun markRead(id: String, ts: Long) { if (ts > lastRead(id)) readSp.edit().putLong(id, ts).apply() }
    fun unread(c: Chan) = c.joined && c.lastTs > lastRead(c.id) && c.last?.author != Prefs.myId

    fun onEvent(ctx: Context, o: JSONObject) {
        when (o.optString("t")) {
            "ch_post" -> {
                val p = post(o.getJSONObject("p")); val name = o.optString("name"); notifSp.edit().putLong(p.cid, p.ts).apply()
                mine.value = mine.value.map { if (it.id == p.cid) it.copy(last = p, lastTs = p.ts) else it }.sortedByDescending { it.lastTs }
                if (viewing != p.cid && p.author != Prefs.myId) {
                    val ch = mine.value.firstOrNull { it.id == p.cid }
                    if (ch == null || !ch.mute) notifyPost(ctx, p.cid, name.ifEmpty { ch?.name ?: "Saluran" }, p)
                }
            }
            "ch_info" -> { val c = chan(o.getJSONObject("c")); mine.value = (mine.value.filter { it.id != c.id } + (if (c.joined) listOf(c) else emptyList())).sortedByDescending { it.lastTs } }
            "ch_left" -> mine.value = mine.value.filter { it.id != o.optString("id") }
        }
        events.tryEmit(o)
    }

    private fun notifyPost(c: Context, cid: String, name: String, p: ChPost) {
        if (!Notif.canNotify(c)) return
        val who = if (p.an.isNotEmpty()) p.an + ": " else ""
        val text = who + when (p.k) { 0 -> p.body; 1 -> "Foto" + if (p.body.isNotEmpty()) ": " + p.body else ""; 2 -> "Pesan suara"; 3 -> "Video"; else -> "Berkas" }
        val open = PendingIntent.getActivity(c, cid.hashCode(), Intent(c, ChannelActivity::class.java).putExtra("id", cid).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val n = NotificationCompat.Builder(c, Notif.CH_MSG).setSmallIcon(R.drawable.ic_chat).setColor(0xFF128C7E.toInt()).setContentTitle(name).setContentText(text)
            .setStyle(NotificationCompat.BigTextStyle().bigText(text)).setContentIntent(open).setAutoCancel(true).setPriority(NotificationCompat.PRIORITY_DEFAULT).build()
        try { NotificationManagerCompat.from(c).notify(("ch" + cid).hashCode(), n) } catch (_: SecurityException) {}
    }

    suspend fun join(id: String): String? { val r = Net.rpc(JSONObject().put("t", "ch_join").put("id", id)) ?: return "Belum tersambung ke server"; return if (r.optString("t") == "ch_ok") { refreshMine(); null } else r.optString("error") }
    suspend fun leave(id: String): String? { val r = Net.rpc(JSONObject().put("t", "ch_leave").put("id", id)) ?: return "Belum tersambung ke server"; return if (r.optString("t") == "ch_ok") { mine.value = mine.value.filter { it.id != id }; null } else r.optString("error") }
}

// ============================ UI umum ============================
private fun Context.chipView(text: String, selected: Boolean, onClick: () -> Unit): TextView = TextView(this).apply {
    this.text = text; textSize = 13f; gravity = Gravity.CENTER; setTypeface(typeface, Typeface.BOLD)
    setTextColor(if (selected) Color.WHITE else getColor(R.color.ck_text2)); setPadding(dp(14), dp(8), dp(14), dp(8))
    background = GradientDrawable().apply { cornerRadius = dp(18).toFloat(); setColor(if (selected) accent() else getColor(R.color.ck_chip)) }
    setOnClickListener { onClick() }
}

fun fmtCount(n: Int) = when { n >= 1_000_000 -> "%.1f jt".format(n / 1_000_000f); n >= 10_000 -> "%.1f rb".format(n / 1000f); else -> n.toString() }

private fun postPreview(p: ChPost?): String = when {
    p == null -> ""
    p.deleted -> "Posting dihapus"
    p.k == 0 -> p.body
    p.k == 7 -> "Poling: " + (try { JSONObject(p.body).optString("q") } catch (_: Exception) { "" })
    p.k == 1 -> "Foto" + if (p.body.isNotEmpty()) ": " + p.body else ""
    p.k == 2 -> "Pesan suara"
    p.k == 3 -> "Video" + if (p.body.isNotEmpty()) ": " + p.body else ""
    else -> p.body.ifEmpty { "Berkas" }
}

// ============================ tab Saluran ============================
class ChannelsFragment : Fragment() {
    private var _b: FragmentListBinding? = null
    private val b get() = _b!!
    private var tab = 0; private var cat: String? = null; private var query = ""; private var sort = "pop"
    private val disc = ArrayList<Chan>(); private var discTotal = 0; private var loading = false
    private var searchJob: Job? = null
    private val adapter = ChanAdapter()
    private var photoB64: String? = null
    private var photoCb: ((String?) -> Unit)? = null

    private val pickPhoto = registerForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri ->
        if (uri != null) viewLifecycleOwner.lifecycleScope.launch(Dispatchers.IO) {
            val f = File(requireContext().cacheDir, "chphoto.jpg")
            if (Bitmaps.saveScaled(requireContext(), uri, f, 256)) { val s = Base64.encodeToString(Bitmaps.thumbBytes(f.absolutePath, 256), Base64.NO_WRAP); withContext(Dispatchers.Main) { photoCb?.invoke("data:image/jpeg;base64,$s") } }
        }
    }

    override fun onCreateView(i: LayoutInflater, c: ViewGroup?, s: Bundle?): View { _b = FragmentListBinding.inflate(i, c, false); return b.root }

    override fun onViewCreated(v: View, s: Bundle?) {
        b.title.text = "Saluran"; b.btnMore.visibility = View.GONE
        b.searchBox.hint = "Cari nama atau ID saluran"
        b.fab.setImageResource(R.drawable.ic_add); b.fab.setOnClickListener { createDialog() }
        b.btnSearch.setOnClickListener {
            val show = b.searchBox.visibility != View.VISIBLE
            b.searchBox.visibility = if (show) View.VISIBLE else View.GONE
            if (show) { tab = 1; b.searchBox.requestFocus() } else { b.searchBox.setText(""); query = ""; hideKeyboard(b.searchBox) }
            reload(true)
        }
        b.searchBox.addTextChangedListener(object : android.text.TextWatcher {
            override fun afterTextChanged(s: android.text.Editable?) { query = s.toString().trim(); searchJob?.cancel(); searchJob = viewLifecycleOwner.lifecycleScope.launch { delay(350); tab = 1; reload(true) } }
            override fun beforeTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) {}
            override fun onTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) {}
        })
        b.rv.layoutManager = LinearLayoutManager(requireContext()); b.rv.adapter = adapter
        adapter.onTab = { tab = it; if (tab == 1) reload(true) else render() }
        adapter.onSort = { sort = it; reload(true) }
        adapter.onCat = { cat = it; reload(true) }
        adapter.onOpen = { ChannelActivity.open(requireContext(), it.id) }
        adapter.onJoin = { c -> viewLifecycleOwner.lifecycleScope.launch { val e = Channels.join(c.id); if (e != null) requireContext().toast(e) else { requireContext().toast("Mengikuti ${c.name}"); ChannelActivity.open(requireContext(), c.id) } } }
        adapter.onMore = { reload(false) }
        viewLifecycleOwner.lifecycleScope.launch { viewLifecycleOwner.repeatOnLifecycle(Lifecycle.State.STARTED) { Channels.refreshMine(); launch { Channels.mine.collect { render() } }; launch { Channels.events.collect { if (it.optString("t") == "ch_info" && tab == 1) { reload(true) } } } } }
    }

    private fun reload(reset: Boolean) {
        if (tab != 1) { render(); return }
        if (loading) return; loading = true
        viewLifecycleOwner.lifecycleScope.launch {
            if (reset) { disc.clear(); discTotal = 0 }
            val r = Net.rpc(JSONObject().put("t", "ch_list").put("q", query).put("offset", disc.size).put("limit", 30).put("sort", sort).also { o -> cat?.let { o.put("cat", it) } })
            loading = false
            if (r != null) { disc.addAll(Channels.list(r.optJSONArray("list"))); discTotal = r.optInt("total") } else if (isAdded) requireContext().toast("Belum tersambung ke server")
            render()
        }
    }

    private fun render() {
        if (_b == null) return
        val items = ArrayList<ChanItem>(); items.add(ChanItem.Header(tab, cat, sort))
        if (tab == 0) {
            val m = Channels.mine.value
            if (m.isEmpty()) items.add(ChanItem.Empty("Kamu belum mengikuti saluran. Buka tab Jelajahi untuk menemukan saluran, atau buat salurannya sendiri dengan tombol +."))
            else m.forEach { items.add(ChanItem.Row(it, true)) }
        } else {
            if (disc.isEmpty() && !loading) items.add(ChanItem.Empty(if (query.isNotEmpty()) "Tidak ada saluran yang cocok." else "Belum ada saluran di kategori ini. Jadilah yang pertama membuatnya!"))
            val mineIds = Channels.mine.value.map { it.id }.toSet()
            disc.forEach { items.add(ChanItem.Row(it.copy(role = if (it.id in mineIds) (Channels.mine.value.first { m -> m.id == it.id }.role) else it.role), false)) }
            if (disc.size < discTotal) items.add(ChanItem.More)
        }
        adapter.submit(items)
    }

    /** Dialog buat saluran baru. */
    private fun createDialog() {
        val ctx = requireContext(); var cat2 = "umum"; photoB64 = null
        val box = LinearLayout(ctx).apply { orientation = LinearLayout.VERTICAL; setPadding(ctx.dp(22), ctx.dp(8), ctx.dp(22), 0) }
        val name = EditText(ctx).apply { hint = "Nama saluran"; setSingleLine(); filters = arrayOf(android.text.InputFilter.LengthFilter(40)) }
        val about = EditText(ctx).apply { hint = "Deskripsi (opsional)"; minLines = 2; maxLines = 4; filters = arrayOf(android.text.InputFilter.LengthFilter(300)) }
        val photoBtn = TextView(ctx).apply { text = "Pilih foto saluran"; setTextColor(ctx.accent()); textSize = 14.5f; setTypeface(typeface, Typeface.BOLD); setPadding(0, ctx.dp(14), 0, ctx.dp(6)) }
        photoCb = { photoB64 = it; photoBtn.text = if (it != null) "Foto dipilih (ketuk untuk mengganti)" else "Pilih foto saluran" }
        photoBtn.setOnClickListener { pickPhoto.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) }
        val chips = LinearLayout(ctx).apply { orientation = LinearLayout.HORIZONTAL }
        fun draw() { chips.removeAllViews(); CHANNEL_CATS.forEach { (k, n) -> chips.addView(ctx.chipView(n, cat2 == k) { cat2 = k; draw() }, LinearLayout.LayoutParams(-2, -2).apply { marginEnd = ctx.dp(8) }) } }
        draw()
        box.addView(name); box.addView(about); box.addView(photoBtn)
        box.addView(TextView(ctx).apply { text = "Kategori"; textSize = 12f; setTextColor(ctx.getColor(R.color.ck_text2)); setPadding(0, ctx.dp(8), 0, ctx.dp(6)) })
        box.addView(HorizontalScrollView(ctx).apply { isHorizontalScrollBarEnabled = false; addView(chips) })
        val openSw = com.google.android.material.materialswitch.MaterialSwitch(ctx).apply { text = "Buka untuk umum (pengikut boleh mengobrol)"; textSize = 14f; setPadding(0, ctx.dp(12), 0, 0) }
        box.addView(openSw)
        box.addView(TextView(ctx).apply { text = "Saluran bersifat publik: siapa pun pengguna R,K,A CHAT bisa menemukan dan mengikutinya. Bila tidak dibuka untuk umum, hanya kamu dan admin yang bisa memposting."; textSize = 12f; setTextColor(ctx.getColor(R.color.ck_text2)); setPadding(0, ctx.dp(12), 0, 0) })
        val dlg = MaterialAlertDialogBuilder(ctx).setTitle("Buat saluran").setView(ScrollView(ctx).apply { addView(box) }).setNegativeButton("Batal", null).setPositiveButton("Buat", null).create()
        dlg.show()
        dlg.getButton(android.app.AlertDialog.BUTTON_POSITIVE).setOnClickListener {
            val n = name.text.toString().trim(); if (n.length < 3) { name.error = "Minimal 3 huruf"; return@setOnClickListener }
            it.isEnabled = false
            viewLifecycleOwner.lifecycleScope.launch {
                val r = Net.rpc(JSONObject().put("t", "ch_create").put("name", n).put("about", about.text.toString().trim()).put("cat", cat2).put("open", openSw.isChecked).also { o -> photoB64?.let { p -> o.put("photo", p) } })
                if (r != null && r.optString("t") == "ch_created") { dlg.dismiss(); Channels.refreshMine(); ChannelActivity.open(ctx, r.getJSONObject("c").getString("id")) }
                else { it.isEnabled = true; ctx.toast(r?.optString("error") ?: "Belum tersambung ke server") }
            }
        }
    }

    override fun onDestroyView() { super.onDestroyView(); _b = null }
}

sealed class ChanItem {
    data class Header(val tab: Int, val cat: String?, val sort: String = "pop") : ChanItem()
    data class Row(val c: Chan, val mine: Boolean) : ChanItem()
    data class Empty(val text: String) : ChanItem()
    object More : ChanItem()
}

class ChanAdapter : RecyclerView.Adapter<RecyclerView.ViewHolder>() {
    private var items: List<ChanItem> = emptyList()
    var onTab: (Int) -> Unit = {}; var onSort: (String) -> Unit = {}; var onCat: (String?) -> Unit = {}; var onOpen: (Chan) -> Unit = {}; var onJoin: (Chan) -> Unit = {}; var onMore: () -> Unit = {}
    fun submit(l: List<ChanItem>) { items = l; notifyDataSetChanged() }
    override fun getItemCount() = items.size
    override fun getItemViewType(p: Int) = when (items[p]) { is ChanItem.Header -> 0; is ChanItem.Row -> 1; is ChanItem.Empty -> 2; else -> 3 }
    class VH(v: View) : RecyclerView.ViewHolder(v)

    override fun onCreateViewHolder(p: ViewGroup, t: Int): RecyclerView.ViewHolder {
        val c = p.context
        val v: View = when (t) {
            0 -> LinearLayout(c).apply { orientation = LinearLayout.VERTICAL; layoutParams = RecyclerView.LayoutParams(-1, -2); setPadding(c.dp(16), c.dp(2), c.dp(16), c.dp(6)) }
            1 -> LinearLayout(c).apply {
                orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL; layoutParams = RecyclerView.LayoutParams(-1, -2).apply { setMargins(c.dp(14), c.dp(5), c.dp(14), c.dp(5)) }
                setPadding(c.dp(12), c.dp(12), c.dp(12), c.dp(12)); background = ContextCompat.getDrawable(c, R.drawable.bg_card)
            }
            2 -> TextView(c).apply { layoutParams = RecyclerView.LayoutParams(-1, -2); setPadding(c.dp(28), c.dp(40), c.dp(28), c.dp(24)); gravity = Gravity.CENTER; textSize = 14.5f; setTextColor(c.getColor(R.color.ck_text2)); setLineSpacing(c.dp(3).toFloat(), 1f) }
            else -> TextView(c).apply { layoutParams = RecyclerView.LayoutParams(-1, c.dp(56)); gravity = Gravity.CENTER; text = "Muat lebih banyak"; textSize = 14.5f; setTextColor(c.accent()); setTypeface(typeface, Typeface.BOLD) }
        }
        return VH(v)
    }

    override fun onBindViewHolder(h: RecyclerView.ViewHolder, pos: Int) {
        val v = h.itemView; val c = v.context
        when (val it = items[pos]) {
            is ChanItem.Header -> {
                val box = v as LinearLayout; box.removeAllViews()
                val tabs = LinearLayout(c).apply { orientation = LinearLayout.HORIZONTAL }
                tabs.addView(c.chipView("Diikuti", it.tab == 0) { onTab(0) }, LinearLayout.LayoutParams(-2, -2).apply { marginEnd = c.dp(8) })
                tabs.addView(c.chipView("Jelajahi", it.tab == 1) { onTab(1) })
                box.addView(tabs)
                if (it.tab == 1) {
                    val sorts = LinearLayout(c).apply { orientation = LinearLayout.HORIZONTAL; setPadding(0, c.dp(10), 0, 0) }
                    listOf("pop" to "Populer", "trend" to "Sedang naik", "new" to "Terbaru").forEach { (k, n) -> sorts.addView(c.chipView(n, it.sort == k) { onSort(k) }, LinearLayout.LayoutParams(-2, -2).apply { marginEnd = c.dp(8) }) }
                    box.addView(HorizontalScrollView(c).apply { isHorizontalScrollBarEnabled = false; addView(sorts) })
                    val cats = LinearLayout(c).apply { orientation = LinearLayout.HORIZONTAL; setPadding(0, c.dp(10), 0, 0) }
                    cats.addView(c.chipView("Semua", it.cat == null) { onCat(null) }, LinearLayout.LayoutParams(-2, -2).apply { marginEnd = c.dp(8) })
                    CHANNEL_CATS.forEach { (k, n) -> cats.addView(c.chipView(n, it.cat == k) { onCat(k) }, LinearLayout.LayoutParams(-2, -2).apply { marginEnd = c.dp(8) }) }
                    box.addView(HorizontalScrollView(c).apply { isHorizontalScrollBarEnabled = false; addView(cats) })
                }
            }
            is ChanItem.Row -> {
                val ch = it.c; val row = v as LinearLayout; row.removeAllViews()
                val av = AvatarView(c).apply { bind(ch.name, ch.color, Channels.photoPath(ch)) }
                row.addView(av, LinearLayout.LayoutParams(c.dp(54), c.dp(54)))
                val mid = LinearLayout(c).apply { orientation = LinearLayout.VERTICAL; setPadding(c.dp(12), 0, c.dp(8), 0) }
                val nm = TextView(c).apply { text = ch.name; textSize = 16f; setTypeface(typeface, Typeface.BOLD); setTextColor(c.getColor(R.color.ck_text)); maxLines = 1; ellipsize = android.text.TextUtils.TruncateAt.END }
                if (ch.verified) nm.verified(true, glow = true)
                mid.addView(nm)
                val preview = if (ch.joined && ch.last != null) postPreview(ch.last) else ch.about.ifEmpty { "Saluran ${CHANNEL_CATS[ch.cat] ?: ""}" }
                mid.addView(TextView(c).apply { text = preview; textSize = 13.5f; setTextColor(c.getColor(R.color.ck_text2)); maxLines = 1; ellipsize = android.text.TextUtils.TruncateAt.END })
                mid.addView(TextView(c).apply { text = "${fmtCount(ch.subs)} pengikut  •  ${CHANNEL_CATS[ch.cat] ?: "Umum"}"; textSize = 12f; setTextColor(c.getColor(R.color.ck_text2)); alpha = 0.8f })
                row.addView(mid, LinearLayout.LayoutParams(0, -2, 1f))
                if (ch.joined) {
                    if (Channels.unread(ch)) row.addView(View(c).apply { background = GradientDrawable().apply { shape = GradientDrawable.OVAL; setColor(c.accent()) } }, LinearLayout.LayoutParams(c.dp(12), c.dp(12)))
                    else if (ch.lastTs > 0) row.addView(TextView(c).apply { text = fmtListTime(ch.lastTs); textSize = 12f; setTextColor(c.getColor(R.color.ck_text2)) })
                } else {
                    row.addView(TextView(c).apply {
                        text = "Ikuti"; textSize = 13.5f; setTypeface(typeface, Typeface.BOLD); setTextColor(Color.WHITE); setPadding(c.dp(16), c.dp(8), c.dp(16), c.dp(8))
                        background = GradientDrawable().apply { cornerRadius = c.dp(18).toFloat(); setColor(c.accent()) }; setOnClickListener { onJoin(ch) }
                    })
                }
                row.setOnClickListener { onOpen(ch) }
            }
            is ChanItem.Empty -> (v as TextView).text = it.text
            else -> v.setOnClickListener { onMore() }
        }
    }
}
