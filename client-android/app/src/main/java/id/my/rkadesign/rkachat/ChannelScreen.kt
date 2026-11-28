package id.my.rkadesign.rkachat

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Bundle
import android.util.Base64
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.widget.*
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import androidx.core.graphics.ColorUtils
import androidx.lifecycle.lifecycleScope
import androidx.recyclerview.widget.LinearLayoutManager
import androidx.recyclerview.widget.RecyclerView
import com.google.android.material.bottomsheet.BottomSheetDialog
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import kotlinx.coroutines.*
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

/** Halaman satu saluran: umpan posting (realtime), reaksi, jumlah dilihat, dan penulis posting untuk pemilik/admin. */
class ChannelActivity : BaseActivity() {
    companion object { fun open(c: Context, id: String) = c.startActivity(Intent(c, ChannelActivity::class.java).putExtra("id", id)) }

    private lateinit var cid: String
    private var chan: Chan? = null
    private val posts = ArrayList<ChPost>()
    private var more = false; private var loadingMore = false
    private lateinit var rv: RecyclerView; private lateinit var lm: LinearLayoutManager
    private lateinit var adapter: PostAdapter
    private lateinit var name: TextView; private lateinit var sub: TextView; private lateinit var avatar: AvatarView
    private lateinit var bottom: FrameLayout
    private val paths = HashMap<String, String?>()
    private val viewQueue = LinkedHashSet<String>()
    private lateinit var pinBar: LinearLayout
    private val pinned = ArrayList<ChPost>()
    private var pinIdx = 0
    private var photoCb: ((String?) -> Unit)? = null

    private val pickImage = registerForActivityResult(ActivityResultContracts.PickVisualMedia()) { u -> if (u != null) askCaption(1, u) }
    private val pickVideo = registerForActivityResult(ActivityResultContracts.PickVisualMedia()) { u -> if (u != null) askCaption(3, u) }
    private val pickAudio = registerForActivityResult(ActivityResultContracts.OpenDocument()) { u -> if (u != null) sendMedia(2, u, "") }
    private val pickDoc = registerForActivityResult(ActivityResultContracts.OpenDocument()) { u -> if (u != null) sendMedia(4, u, "") }
    private val pickPhoto = registerForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri ->
        if (uri != null) lifecycleScope.launch(Dispatchers.IO) {
            val f = File(cacheDir, "chphoto.jpg")
            if (Bitmaps.saveScaled(this@ChannelActivity, uri, f, 256)) { val s = Base64.encodeToString(Bitmaps.thumbBytes(f.absolutePath, 256), Base64.NO_WRAP); withContext(Dispatchers.Main) { photoCb?.invoke("data:image/jpeg;base64,$s") } }
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        cid = intent.getStringExtra("id") ?: run { finish(); return }
        val root = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; background = getDrawable(R.drawable.bg_app_canvas) }
        // header
        val head = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL; background = getDrawable(R.drawable.bg_glass_surface); elevation = dp(4).toFloat(); setPadding(dp(4), dp(6), dp(4), dp(6)) }
        head.addView(ImageButton(this).apply { setImageResource(R.drawable.ic_back); setBackgroundResource(0); imageTintList = android.content.res.ColorStateList.valueOf(getColor(R.color.ck_text)); setOnClickListener { finish() } }, LinearLayout.LayoutParams(dp(44), dp(44)))
        avatar = AvatarView(this); head.addView(avatar, LinearLayout.LayoutParams(dp(42), dp(42)))
        val tc = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(10), 0, 0, 0) }
        name = TextView(this).apply { textSize = 17f; setTypeface(typeface, Typeface.BOLD); setTextColor(getColor(R.color.ck_text)); maxLines = 1; ellipsize = android.text.TextUtils.TruncateAt.END }
        sub = TextView(this).apply { textSize = 12.5f; setTextColor(getColor(R.color.ck_text2)) }
        tc.addView(name); tc.addView(sub); head.addView(tc, LinearLayout.LayoutParams(0, -2, 1f))
        head.addView(ImageButton(this).apply { setImageResource(R.drawable.ic_more); setBackgroundResource(0); imageTintList = android.content.res.ColorStateList.valueOf(getColor(R.color.ck_text)); setOnClickListener { showInfo() } }, LinearLayout.LayoutParams(dp(44), dp(44)))
        head.setOnClickListener { showInfo() }
        root.addView(head)
        pinBar = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL; visibility = View.GONE; setPadding(dp(14), dp(8), dp(14), dp(8)); background = getDrawable(R.drawable.bg_glass_surface)
            addView(ImageView(this@ChannelActivity).apply { setImageResource(R.drawable.ic_pin); imageTintList = android.content.res.ColorStateList.valueOf(accent()) }, LinearLayout.LayoutParams(dp(18), dp(18)))
            addView(TextView(this@ChannelActivity).apply { id = View.generateViewId(); tag = "pinText"; textSize = 13.5f; setTextColor(getColor(R.color.ck_text)); maxLines = 1; ellipsize = android.text.TextUtils.TruncateAt.END; setPadding(dp(10), 0, 0, 0) }, LinearLayout.LayoutParams(0, -2, 1f))
        }
        root.addView(pinBar)
        // daftar posting
        rv = RecyclerView(this).apply { clipToPadding = false; setPadding(0, dp(8), 0, dp(8)) }
        lm = LinearLayoutManager(this).apply { stackFromEnd = true }; rv.layoutManager = lm
        adapter = PostAdapter(); rv.adapter = adapter
        rv.addOnScrollListener(object : RecyclerView.OnScrollListener() {
            override fun onScrolled(r: RecyclerView, dx: Int, dy: Int) { if (dy < 0 && lm.findFirstVisibleItemPosition() <= 1 && more && !loadingMore) loadMore() }
        })
        root.addView(rv, LinearLayout.LayoutParams(-1, 0, 1f))
        bottom = FrameLayout(this); root.addView(bottom, LinearLayout.LayoutParams(-1, -2))
        setContentView(root); root.insets(top = true, bottom = true, ime = true)
        Channels.viewing = cid

        lifecycleScope.launch { Channels.events.collect { onEvent(it) } }
        lifecycleScope.launch { while (isActive) { delay(2000); flushViews() } }
        load()
    }

    override fun onResume() { super.onResume(); Channels.viewing = cid; if (::adapter.isInitialized) posts.lastOrNull()?.let { Channels.markRead(cid, it.ts) } }
    override fun onPause() { super.onPause(); if (Channels.viewing == cid) Channels.viewing = null; posts.lastOrNull()?.let { Channels.markRead(cid, it.ts) } }

    // ---------- data ----------
    private fun load() = lifecycleScope.launch {
        val g = Net.rpc(JSONObject().put("t", "ch_get").put("id", cid))
        if (g == null) { toast("Belum tersambung ke server"); delay(1500); if (chan == null) { finish() }; return@launch }
        val c = g.optJSONObject("c") ?: run { toast("Saluran tidak ditemukan atau sudah dihapus"); finish(); return@launch }
        chan = Channels.chan(c); bindHeader()
        val h = Net.rpc(JSONObject().put("t", "ch_history").put("id", cid).put("limit", 25)) ?: return@launch
        posts.clear(); posts.addAll(parsePosts(h).reversed()); more = h.optBoolean("more")
        pinned.clear(); h.optJSONArray("pins")?.let { a -> for (i in 0 until a.length()) pinned.add(Channels.post(a.getJSONObject(i))) }; updatePinBar()
        adapter.notifyDataSetChanged(); rv.scrollToPosition(maxOf(0, posts.size - 1))
        posts.lastOrNull()?.let { Channels.markRead(cid, it.ts) }
    }

    private fun parsePosts(h: JSONObject): List<ChPost> { val a = h.optJSONArray("posts") ?: JSONArray(); return (0 until a.length()).map { Channels.post(a.getJSONObject(it)) } }

    private fun loadMore() {
        val first = posts.firstOrNull() ?: return; loadingMore = true
        lifecycleScope.launch {
            val h = Net.rpc(JSONObject().put("t", "ch_history").put("id", cid).put("before", first.ts).put("limit", 25))
            loadingMore = false; if (h == null) return@launch
            val older = parsePosts(h).reversed(); more = h.optBoolean("more")
            if (older.isNotEmpty()) { posts.addAll(0, older); adapter.notifyItemRangeInserted(0, older.size); lm.scrollToPositionWithOffset(older.size, 0) }
        }
    }

    private fun onEvent(o: JSONObject) {
        when (o.optString("t")) {
            "ch_post" -> { val p = Channels.post(o.getJSONObject("p")); if (p.cid == cid && posts.none { it.id == p.id }) { val atEnd = lm.findLastVisibleItemPosition() >= posts.size - 2; posts.add(p); adapter.notifyItemInserted(posts.size - 1); if (atEnd || p.author == Prefs.myId) rv.scrollToPosition(posts.size - 1); Channels.markRead(cid, p.ts) } }
            "ch_upd" -> { val p = Channels.post(o.getJSONObject("p")); val i = posts.indexOfFirst { it.id == p.id }; if (i >= 0) { posts[i] = p; adapter.notifyItemChanged(i) }
                if (p.cid == cid) { val k = pinned.indexOfFirst { it.id == p.id }; if (p.pin == 1 && !p.deleted) { if (k >= 0) pinned[k] = p else pinned.add(0, p) } else if (k >= 0) pinned.removeAt(k); updatePinBar() } }
            "ch_post_del" -> if (o.optString("cid") == cid) { val i = posts.indexOfFirst { it.id == o.optString("id") }; if (i >= 0) { posts.removeAt(i); adapter.notifyItemRemoved(i) } }
            "ch_info" -> { val c = Channels.chan(o.getJSONObject("c")); if (c.id == cid) { chan = c; bindHeader() } }
            "ch_left" -> if (o.optString("id") == cid) { if (o.optBoolean("deleted")) { toast("Saluran ini telah dihapus"); finish() } else { chan = chan?.copy(role = null); bindHeader() } }
        }
    }

    private fun updatePinBar() {
        if (!::pinBar.isInitialized) return
        if (pinned.isEmpty()) { pinBar.visibility = View.GONE; return }
        pinIdx = pinIdx.coerceIn(0, pinned.size - 1); val p = pinned[pinIdx]
        pinBar.visibility = View.VISIBLE
        (pinBar.findViewWithTag<TextView>("pinText")).text = (if (pinned.size > 1) "Disematkan ${pinIdx + 1}/${pinned.size}:  " else "Disematkan:  ") + chPreview(p)
        pinBar.setOnClickListener {
            val i = posts.indexOfFirst { it.id == p.id }
            if (i >= 0) rv.smoothScrollToPosition(i) else toast("Posting yang disematkan ada di riwayat lebih lama")
            if (pinned.size > 1) { pinIdx = (pinIdx + 1) % pinned.size; updatePinBar() }
        }
    }

    private fun flushViews() {
        val c = chan ?: return; if (!c.joined || viewQueue.isEmpty()) return
        val ids = viewQueue.take(40); viewQueue.removeAll(ids.toSet()); Net.raw(JSONObject().put("t", "ch_view").put("ids", JSONArray(ids)))
    }

    private fun bindHeader() {
        val c = chan ?: return
        avatar.bind(c.name, c.color, Channels.photoPath(c)); name.text = c.name; if (c.verified) name.verified(true, glow = true) else name.verified(false)
        sub.text = "${fmtCount(c.subs)} pengikut  •  ${CHANNEL_CATS[c.cat] ?: "Umum"}"
        bottom.removeAllViews()
        bottom.addView(when {
            c.canChat -> composer()
            !c.joined -> joinBar(c)
            else -> readOnlyBar(c)
        })
        adapter.notifyDataSetChanged()
    }

    private fun joinBar(c: Chan): View = LinearLayout(this).apply {
        orientation = LinearLayout.VERTICAL; gravity = Gravity.CENTER_HORIZONTAL; setPadding(dp(16), dp(10), dp(16), dp(12)); background = getDrawable(R.drawable.bg_glass_surface)
        addView(TextView(this@ChannelActivity).apply { text = "Ikuti saluran ini untuk menerima semua posting terbaru"; textSize = 13f; setTextColor(getColor(R.color.ck_text2)); gravity = Gravity.CENTER })
        addView(TextView(this@ChannelActivity).apply {
            text = "Ikuti saluran"; textSize = 15.5f; setTypeface(typeface, Typeface.BOLD); setTextColor(Color.WHITE); gravity = Gravity.CENTER
            background = GradientDrawable().apply { cornerRadius = dp(26).toFloat(); setColor(accent()) }
            setOnClickListener { lifecycleScope.launch { val e = Channels.join(cid); if (e != null) toast(e) else load() } }
        }, LinearLayout.LayoutParams(-1, dp(50)).apply { topMargin = dp(8) })
    }

    private fun readOnlyBar(c: Chan): View = LinearLayout(this).apply {
        gravity = Gravity.CENTER_VERTICAL; setPadding(dp(16), dp(10), dp(8), dp(10)); background = getDrawable(R.drawable.bg_glass_surface)
        addView(TextView(this@ChannelActivity).apply { text = "Hanya pemilik dan admin yang dapat memposting"; textSize = 13f; setTextColor(getColor(R.color.ck_text2)) }, LinearLayout.LayoutParams(0, -2, 1f))
        addView(ImageButton(this@ChannelActivity).apply { setImageResource(R.drawable.ic_bell); setBackgroundResource(0); alpha = if (c.mute) 0.35f else 1f; imageTintList = android.content.res.ColorStateList.valueOf(accent())
            setOnClickListener { val m = !(chan?.mute ?: false); Net.raw(JSONObject().put("t", "ch_mute").put("id", cid).put("on", m)); chan = chan?.copy(mute = m); Channels.mine.value = Channels.mine.value.map { if (it.id == cid) it.copy(mute = m) else it }; toast(if (m) "Notifikasi saluran dimatikan" else "Notifikasi saluran aktif"); bindHeader() } }, LinearLayout.LayoutParams(dp(44), dp(44)))
    }

    // ---------- penulis posting (pemilik/admin) ----------
    private fun composer(): View {
        val wrap = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; background = getDrawable(R.drawable.bg_glass_surface) }
        replyBar = TextView(this).apply { visibility = View.GONE; textSize = 13f; setTextColor(getColor(R.color.ck_text2)); maxLines = 2; ellipsize = android.text.TextUtils.TruncateAt.END; setPadding(dp(16), dp(8), dp(16), dp(8)); background = roundRect(getColor(R.color.ck_chip), 14); setOnClickListener { replyTo = null; bindReply() } }
        wrap.addView(replyBar, LinearLayout.LayoutParams(-1, -2).apply { setMargins(dp(10), dp(8), dp(10), 0) })
        val row = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.BOTTOM; setPadding(dp(10), dp(8), dp(10), dp(10)); background = getDrawable(R.drawable.bg_glass_surface) }
        val pill = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL; background = roundRect(getColor(R.color.ck_chip), 24); setPadding(dp(4), 0, dp(8), 0) }
        pill.addView(ImageButton(this).apply { setImageResource(R.drawable.ic_attach); setBackgroundResource(0); imageTintList = android.content.res.ColorStateList.valueOf(getColor(R.color.ck_text2)); setOnClickListener { attachSheet() } }, LinearLayout.LayoutParams(dp(44), dp(44)))
        val et = EditText(this).apply { hint = if (chan?.canPost == true) "Tulis posting…" else "Tulis pesan…"; background = null; maxLines = 5; setTextColor(getColor(R.color.ck_text)); setHintTextColor(getColor(R.color.ck_text2)); textSize = 16f; setPadding(dp(6), dp(10), dp(6), dp(10)) }
        pill.addView(et, LinearLayout.LayoutParams(0, -2, 1f)); row.addView(pill, LinearLayout.LayoutParams(0, -2, 1f))
        row.addView(ImageButton(this).apply {
            setImageResource(R.drawable.ic_send); imageTintList = android.content.res.ColorStateList.valueOf(Color.WHITE); background = GradientDrawable().apply { shape = GradientDrawable.OVAL; setColor(accent()) }
            setOnClickListener { val t = et.text.toString().trim(); if (t.isNotEmpty()) { et.setText(""); sendPost(0, t, null, 0) } }
            setOnLongClickListener { val t = et.text.toString().trim(); if (t.isEmpty()) toast("Ketik posting dulu, lalu tahan tombol kirim untuk menjadwalkan") else Ext.scheduleSheet(this@ChannelActivity, cid, t, 0, cid) { et.setText("") }; true }
        }, LinearLayout.LayoutParams(dp(48), dp(48)).apply { marginStart = dp(8) })
        wrap.addView(row)
        return wrap
    }

    private var replyTo: ChPost? = null
    private var replyBar: TextView? = null
    private fun bindReply() {
        val tv = replyBar ?: return; val p = replyTo
        if (p == null) { tv.visibility = View.GONE; return }
        tv.visibility = View.VISIBLE
        tv.text = (p.an.ifEmpty { "Saluran" }) + "\n" + chPreview(p)
    }
    private fun chPreview(p: ChPost) = when (p.k) { 0 -> p.body.take(80); 1 -> "Foto"; 2 -> "Pesan suara"; 3 -> "Video"; 7 -> "Poling: " + (try { JSONObject(p.body).optString("q").take(60) } catch (_: Exception) { "" }); else -> "Berkas" }

    private fun roundRect(c: Int, r: Int) = GradientDrawable().apply { cornerRadius = dp(r).toFloat(); setColor(c) }

    private fun attachSheet() {
        val items = listOf<Triple<Int, String, () -> Unit>>(
            Triple(R.drawable.ic_image, "Foto") { pickImage.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) },
            Triple(R.drawable.ic_videocam, "Video") { pickVideo.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.VideoOnly)) },
            Triple(R.drawable.ic_mic, "Audio") { pickAudio.launch(arrayOf("audio/*")) },
            Triple(R.drawable.ic_file, "Berkas") { pickDoc.launch(arrayOf("*/*")) },
            Triple(R.drawable.ic_poll, "Poling") { Rich.createPoll(this) { body -> sendPost(7, body, null) } },
        )
        UiKit.attachGrid(this, "Lampirkan", items, "Tahan tombol kirim untuk menjadwalkan posting.")
    }

    private fun askCaption(k: Int, uri: Uri) = input("Keterangan (opsional)", "Tulis keterangan", "", "Posting") { sendMedia(k, uri, it) }

    private fun sendMedia(k: Int, uri: Uri, caption: String) {
        toast("Mengunggah…")
        lifecycleScope.launch {
            val id = Repo.newId(); val ext = when (k) { 1 -> ".jpg"; 2 -> ".m4a"; 3 -> ".mp4"; else -> "" }; val f = File(Repo.mediaDir(), id + ext)
            var dur = 0L; var body = caption
            val ok = withContext(Dispatchers.IO) {
                try {
                    if (k == 1) Bitmaps.saveScaled(this@ChannelActivity, uri, f, 1600)
                    else {
                        contentResolver.openInputStream(uri)!!.use { i -> f.outputStream().use { o -> i.copyTo(o) } }
                        if (f.length() > Chat.MAX_BYTES) false else {
                            if (k == 4) contentResolver.query(uri, null, null, null, null)?.use { c -> if (c.moveToFirst()) { val ni = c.getColumnIndex(android.provider.OpenableColumns.DISPLAY_NAME); if (ni >= 0) body = (c.getString(ni) ?: "berkas").replace(Regex("[^A-Za-z0-9._ -]"), "_").take(120) } }
                            if (k == 2 || k == 3) try { val r = android.media.MediaMetadataRetriever(); r.setDataSource(f.absolutePath); dur = r.extractMetadata(android.media.MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLong() ?: 0L; r.release() } catch (_: Exception) {}
                            true
                        }
                    }
                } catch (_: Exception) { false }
            }
            if (!ok) { toast("Gagal membaca berkas (maks. 25 MB)"); return@launch }
            sendPost(k, body, f.absolutePath, dur, id)
        }
    }

    private fun sendPost(k: Int, body: String, path: String?, dur: Long = 0, id0: String? = null) {
        lifecycleScope.launch {
            val id = id0 ?: Repo.newId()
            if (path != null) { val up = withContext(Dispatchers.IO) { Net.uploadFile(id, path) }; if (!up) { toast("Gagal mengunggah media"); return@launch } }
            val rp = replyTo; replyTo = null; bindReply()
            val r = Net.rpc(JSONObject().put("t", "ch_post").put("cid", cid).put("id", id).put("k", k).put("body", body).put("dur", dur).also { if (path != null) it.put("media", id); if (rp != null) it.put("reply", rp.id) })
            if (r == null || r.optString("t") != "ch_ok") toast(r?.optString("error") ?: "Belum tersambung ke server")
            else if (path != null) paths[id] = path
        }
    }

    // ---------- info saluran ----------
    private fun showInfo() {
        val c = chan ?: return; val dlg = BottomSheetDialog(this)
        val box = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(22), dp(14), dp(22), dp(28)) }
        val top = LinearLayout(this).apply { gravity = Gravity.CENTER_VERTICAL }
        top.addView(AvatarView(this).apply { bind(c.name, c.color, Channels.photoPath(c)) }, LinearLayout.LayoutParams(dp(64), dp(64)))
        val tn = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(14), 0, 0, 0) }
        tn.addView(TextView(this).apply { text = c.name; textSize = 20f; setTypeface(typeface, Typeface.BOLD); setTextColor(getColor(R.color.ck_text)); if (c.verified) verified(true, glow = true) })
        tn.addView(TextView(this).apply { text = "${fmtCount(c.subs)} pengikut  •  ${CHANNEL_CATS[c.cat] ?: "Umum"}"; textSize = 13f; setTextColor(getColor(R.color.ck_text2)) })
        top.addView(tn, LinearLayout.LayoutParams(0, -2, 1f)); box.addView(top)
        if (c.about.isNotEmpty()) box.addView(TextView(this).apply { text = c.about; textSize = 15f; setTextColor(getColor(R.color.ck_text)); setPadding(0, dp(14), 0, 0); setLineSpacing(dp(3).toFloat(), 1f) })
        box.addView(TextView(this).apply { text = "Dibuat ${fmtDateHeader(c.created)} oleh ${c.ownerName.ifEmpty { "pengguna" }}"; textSize = 12.5f; setTextColor(getColor(R.color.ck_text2)); setPadding(0, dp(10), 0, dp(8)) })
        fun act(t: String, danger: Boolean = false, go: () -> Unit) = TextView(this).apply {
            text = t; textSize = 15.5f; setTypeface(typeface, Typeface.BOLD); setTextColor(if (danger) 0xFFE5484D.toInt() else accent()); setPadding(0, dp(13), 0, dp(13)); setOnClickListener { dlg.dismiss(); go() }
        }
        if (c.joined) box.addView(act(if (c.mute) "Aktifkan notifikasi" else "Bisukan notifikasi") { val m = !c.mute; Net.raw(JSONObject().put("t", "ch_mute").put("id", cid).put("on", m)); chan = c.copy(mute = m); Channels.mine.value = Channels.mine.value.map { if (it.id == cid) it.copy(mute = m) else it }; toast(if (m) "Notifikasi dimatikan" else "Notifikasi aktif"); bindHeader() })
        if (c.canPost) box.addView(act("Edit saluran") { editDialog(c) })
        if (c.canPost) box.addView(act("Statistik saluran") { showStats(c) })
        box.addView(act("Salin ID saluran") { (getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager).setPrimaryClip(ClipData.newPlainText("id", c.id)); toast("ID saluran disalin") })
        if (!c.joined) box.addView(act("Ikuti saluran") { lifecycleScope.launch { val e = Channels.join(cid); if (e != null) toast(e) else load() } })
        if (c.joined && c.role != "owner") box.addView(act("Berhenti mengikuti", true) { lifecycleScope.launch { val e = Channels.leave(cid); if (e != null) toast(e) else { toast("Berhenti mengikuti ${c.name}"); finish() } } })
        if (c.role == "owner") box.addView(act("Hapus saluran", true) { confirm("Hapus saluran?", "Saluran, semua posting, dan daftar pengikut akan dihapus permanen.", "Hapus") { lifecycleScope.launch { val r = Net.rpc(JSONObject().put("t", "ch_delete").put("id", cid)); if (r?.optString("t") == "ch_ok") { Channels.mine.value = Channels.mine.value.filter { it.id != cid }; finish() } else toast(r?.optString("error") ?: "Gagal") } } })
        if (c.role != "owner") box.addView(act("Laporkan saluran", true) { reportDialog(c) })
        dlg.setContentView(ScrollView(this).apply { addView(box) }); dlg.show()
    }

    private fun showStats(c: Chan) {
        lifecycleScope.launch {
            val r = Net.rpc(JSONObject().put("t", "ch_stats").put("id", cid)) ?: run { toast("Belum tersambung ke server"); return@launch }
            if (r.optString("t") != "ch_stats") { toast(r.optString("error", "Gagal memuat statistik")); return@launch }
            UiKit.sheet(this@ChannelActivity, "Statistik saluran", c.name) { box, _ ->
                fun tile(label: String, value: String) = LinearLayout(this@ChannelActivity).apply {
                    orientation = LinearLayout.VERTICAL; setPadding(dp(14), dp(12), dp(14), dp(12)); background = UiKit.round(getColor(R.color.ck_chip), 18, this@ChannelActivity)
                    addView(TextView(this@ChannelActivity).apply { text = value; textSize = 22f; setTypeface(typeface, Typeface.BOLD); setTextColor(accent()) })
                    addView(TextView(this@ChannelActivity).apply { text = label; textSize = 12.5f; setTextColor(getColor(R.color.ck_text2)) })
                }
                fun row2(a: View, b: View) = LinearLayout(this@ChannelActivity).apply { addView(a, LinearLayout.LayoutParams(0, -2, 1f).apply { marginEnd = dp(6) }); addView(b, LinearLayout.LayoutParams(0, -2, 1f).apply { marginStart = dp(6) }); layoutParams = LinearLayout.LayoutParams(-1, -2).apply { bottomMargin = dp(10) } }
                box.addView(row2(tile("Pengikut", fmtCount(r.optInt("subs"))), tile("Baru 7 hari", "+" + r.optInt("joined7"))))
                box.addView(row2(tile("Rata-rata dilihat", fmtCount(r.optInt("avgViews"))), tile("Jangkauan", r.optInt("reach").toString() + "%")))
                box.addView(row2(tile("Total posting", r.optInt("posts").toString()), tile("Total reaksi", r.optInt("reacts").toString())))
                box.addView(UiKit.section(this@ChannelActivity, "Pengikut baru, 14 hari terakhir"))
                val ser = r.optJSONArray("series") ?: JSONArray(); val vals = IntArray(ser.length()) { ser.getInt(it) }
                box.addView(BarChart(this@ChannelActivity, vals, accent()), LinearLayout.LayoutParams(-1, dp(110)))
                val top = r.optJSONArray("top")
                if (top != null && top.length() > 0) {
                    box.addView(UiKit.section(this@ChannelActivity, "Posting terpopuler"))
                    for (i in 0 until top.length()) { val t = top.getJSONObject(i)
                        val label = when (t.optInt("k")) { 0 -> t.optString("body").ifEmpty { "(tanpa teks)" }; 1 -> "Foto"; 2 -> "Pesan suara"; 3 -> "Video"; 7 -> "Poling: " + (try { JSONObject(t.optString("body")).optString("q") } catch (_: Exception) { "" }); else -> t.optString("body").ifEmpty { "Berkas" } }
                        box.addView(UiKit.row(this@ChannelActivity, R.drawable.ic_eye, label.take(70), "${fmtCount(t.optInt("views"))} dilihat  \u2022  ${t.optInt("reacts")} reaksi"))
                    }
                }
            }
        }
    }

    private fun confirm(title: String, msg: String, ok: String, go: () -> Unit) = MaterialAlertDialogBuilder(this).setTitle(title).setMessage(msg).setNegativeButton("Batal", null).setPositiveButton(ok) { _, _ -> go() }.show()

    private fun reportDialog(c: Chan) {
        val reasons = arrayOf("Spam atau penipuan", "Judi online", "Konten dewasa atau kekerasan", "Pelecehan atau kebencian", "Menyamar sebagai pihak lain", "Lainnya")
        MaterialAlertDialogBuilder(this).setTitle("Laporkan saluran").setItems(reasons) { _, i -> Net.raw(JSONObject().put("t", "ch_report").put("id", c.id).put("reason", reasons[i])) }.setNegativeButton("Batal", null).show()
    }

    private fun editDialog(c: Chan) {
        var cat2 = c.cat; var photo: String? = null
        val box = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(22), dp(8), dp(22), 0) }
        val nm = EditText(this).apply { setText(c.name); hint = "Nama saluran"; setSingleLine(); filters = arrayOf(android.text.InputFilter.LengthFilter(40)) }
        val ab = EditText(this).apply { setText(c.about); hint = "Deskripsi"; minLines = 2; maxLines = 4; filters = arrayOf(android.text.InputFilter.LengthFilter(300)) }
        val pb = TextView(this).apply { text = "Ganti foto saluran"; setTextColor(accent()); textSize = 14.5f; setTypeface(typeface, Typeface.BOLD); setPadding(0, dp(14), 0, dp(6)) }
        photoCb = { photo = it; pb.text = if (it != null) "Foto baru dipilih" else "Ganti foto saluran" }; pb.setOnClickListener { pickPhoto.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) }
        val chips = LinearLayout(this); fun draw() { chips.removeAllViews(); CHANNEL_CATS.forEach { (k, n) -> chips.addView(TextView(this).apply { text = n; textSize = 13f; gravity = Gravity.CENTER; setTypeface(typeface, Typeface.BOLD); setTextColor(if (cat2 == k) Color.WHITE else getColor(R.color.ck_text2)); setPadding(dp(14), dp(8), dp(14), dp(8)); background = roundRect(if (cat2 == k) accent() else getColor(R.color.ck_chip), 18); setOnClickListener { cat2 = k; draw() } }, LinearLayout.LayoutParams(-2, -2).apply { marginEnd = dp(8) }) } }
        val openSw = com.google.android.material.materialswitch.MaterialSwitch(this).apply { text = "Buka untuk umum (pengikut boleh mengobrol)"; textSize = 14f; isChecked = c.open; setPadding(0, dp(14), 0, 0); visibility = if (c.owner == Prefs.myId) View.VISIBLE else View.GONE }
        draw(); box.addView(nm); box.addView(ab); box.addView(pb); box.addView(HorizontalScrollView(this).apply { isHorizontalScrollBarEnabled = false; addView(chips) }); box.addView(openSw)
        MaterialAlertDialogBuilder(this).setTitle("Edit saluran").setView(ScrollView(this).apply { addView(box) }).setNegativeButton("Batal", null).setPositiveButton("Simpan") { _, _ ->
            lifecycleScope.launch { val r = Net.rpc(JSONObject().put("t", "ch_edit").put("id", cid).put("name", nm.text.toString().trim()).put("about", ab.text.toString().trim()).put("cat", cat2).also { o -> if (c.owner == Prefs.myId) o.put("open", openSw.isChecked); photo?.let { o.put("photo", it) } }); toast(if (r?.optString("t") == "ch_ok") "Saluran diperbarui" else r?.optString("error") ?: "Gagal") }
        }.show()
    }

    // ---------- aksi posting ----------
    private fun reactSheet(p: ChPost) {
        if (chan?.joined != true) { toast("Ikuti saluran untuk memberi reaksi"); return }
        val dlg = BottomSheetDialog(this)
        val row = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER; setPadding(dp(12), dp(22), dp(12), dp(30)) }
        for (k in Reactions.keys) row.addView(ImageView(this).apply { setImageDrawable(Reactions.drawable(this@ChannelActivity, k, dp(40))); setPadding(dp(10), dp(8), dp(10), dp(8)); setOnClickListener { dlg.dismiss(); Net.raw(JSONObject().put("t", "ch_react").put("pid", p.id).put("e", k)) } }, LinearLayout.LayoutParams(0, -2, 1f))
        dlg.setContentView(row); dlg.show()
    }

    private fun postMenu(p: ChPost) {
        val c = chan ?: return; val items = ArrayList<Pair<String, () -> Unit>>()
        if (c.canChat && !p.deleted) items.add("Balas" to { replyTo = p; bindReply() })
        if (p.k == 0 && p.body.isNotEmpty()) items.add("Salin teks" to { (getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager).setPrimaryClip(ClipData.newPlainText("posting", p.body)); toast("Teks disalin") })
        if (c.canPost && !p.deleted && !(p.k == 7 && (p.poll?.optInt("closed") == 1))) items.add((if (p.pin == 1) "Lepas sematan" else "Sematkan di atas") to { Net.raw(JSONObject().put("t", "ch_pin").put("id", p.id).put("on", p.pin != 1)) })
        if (p.k == 7 && p.poll?.optInt("closed") != 1 && (p.author == Prefs.myId || c.canPost)) items.add("Tutup poling" to { Net.raw(JSONObject().put("t", "ch_close_poll").put("id", p.id)) })
        if (p.author == Prefs.myId && p.k != 7) items.add("Edit" to { input("Edit posting", "Isi posting", p.body, "Simpan") { t -> Net.raw(JSONObject().put("t", "ch_edit_post").put("id", p.id).put("body", t)) } })
        if (p.author == Prefs.myId || c.canPost) items.add("Hapus posting" to { confirm("Hapus posting?", "Posting dihapus untuk semua pengikut.", "Hapus") { Net.raw(JSONObject().put("t", "ch_del_post").put("id", p.id)) } })
        if (p.media != null && p.k != 0) items.add("Simpan ke perangkat" to { val path = paths[p.id]; if (path == null) toast("Media belum siap") else lifecycleScope.launch(Dispatchers.IO) { val ok = Save.save(this@ChannelActivity, Msg(p.id, cid, p.author, p.k, p.body, path, p.dur, p.ts, 3, null, false, false, false, "{}", false, 0, 0)); withContext(Dispatchers.Main) { toast(if (ok) "Disimpan ke perangkat (folder R,K,A CHAT)" else "Gagal menyimpan") } } })
        if (items.isEmpty()) return
        MaterialAlertDialogBuilder(this).setItems(items.map { it.first }.toTypedArray()) { _, i -> items[i].second() }.show()
    }

    // ---------- adapter ----------
    inner class PostAdapter : RecyclerView.Adapter<PostAdapter.VH>() {
        inner class VH(val card: LinearLayout) : RecyclerView.ViewHolder(card)
        override fun getItemCount() = posts.size
        override fun onCreateViewHolder(p: ViewGroup, t: Int): VH {
            val card = LinearLayout(p.context).apply {
                orientation = LinearLayout.VERTICAL; layoutParams = RecyclerView.LayoutParams(-1, -2).apply { setMargins(dp(12), dp(5), dp(36), dp(5)) }
                setPadding(dp(12), dp(10), dp(12), dp(8)); background = GradientDrawable().apply { cornerRadius = dp(18).toFloat(); setColor(getColor(R.color.ck_in)); setStroke(dp(1), getColor(R.color.ck_divider)) }
            }
            return VH(card)
        }

        override fun onBindViewHolder(h: VH, pos: Int) {
            val p = posts[pos]; val card = h.card; card.removeAllViews()
            if (!viewQueue.contains(p.id) && p.author != Prefs.myId) viewQueue.add(p.id)
            card.setOnLongClickListener { postMenu(p); true }
            val tx = getColor(R.color.ck_text); val t2 = getColor(R.color.ck_text2)
            if (p.author != (chan?.owner ?: "") || chan?.open == true) {
                val nm = p.an.ifEmpty { "Pengguna" }
                card.addView(TextView(this@ChannelActivity).apply { text = nm; textSize = 13f; setTypeface(typeface, Typeface.BOLD); setTextColor(accent()); setPadding(0, 0, 0, dp(4)); verified(p.av, glow = p.av) })
            }
            p.reply?.let { rp ->
                card.addView(TextView(this@ChannelActivity).apply {
                    text = rp.optString("an").ifEmpty { "Saluran" } + "\n" + (if (rp.optInt("k") == 0) rp.optString("body") else chPreview(ChPost("", "", "", rp.optInt("k"), "", null, 0, 0, false, false, 0, emptyMap(), "")))
                    textSize = 12.5f; setTextColor(t2); maxLines = 2; ellipsize = android.text.TextUtils.TruncateAt.END; setPadding(dp(10), dp(6), dp(10), dp(6)); background = roundRect(getColor(R.color.ck_chip), 10)
                }, LinearLayout.LayoutParams(-1, -2).apply { bottomMargin = dp(6) })
            }
            // media
            if (p.media != null && p.k > 0) {
                val path = paths[p.id]
                if (path == null && !paths.containsKey(p.id)) {
                    paths[p.id] = null
                    lifecycleScope.launch(Dispatchers.IO) { val f = Net.fetchMedia(p.media, when (p.k) { 1 -> ".jpg"; 2 -> ".m4a"; 3 -> ".mp4"; else -> "" }); withContext(Dispatchers.Main) { paths[p.id] = f ?: ""; val i = posts.indexOfFirst { it.id == p.id }; if (i >= 0) notifyItemChanged(i) } }
                }
                val w = minOf(resources.displayMetrics.widthPixels - dp(100), dp(420))
                when (p.k) {
                    1, 3 -> {
                        val fl = FrameLayout(this@ChannelActivity); val iv = ImageView(this@ChannelActivity).apply { scaleType = ImageView.ScaleType.CENTER_CROP; setBackgroundColor(0x22000000) }
                        val ready = !path.isNullOrEmpty()
                        if (ready) iv.setImageBitmap(if (p.k == 1) Bitmaps.load(path!!, 900) else VideoThumbs.get(path!!))
                        fl.addView(iv, FrameLayout.LayoutParams(-1, -1))
                        if (p.k == 3) fl.addView(ImageView(this@ChannelActivity).apply { setImageResource(R.drawable.ic_play_circle); imageTintList = android.content.res.ColorStateList.valueOf(Color.WHITE) }, FrameLayout.LayoutParams(dp(52), dp(52), Gravity.CENTER))
                        if (!ready) fl.addView(ProgressBar(this@ChannelActivity), FrameLayout.LayoutParams(dp(32), dp(32), Gravity.CENTER))
                        fl.outlineProvider = object : android.view.ViewOutlineProvider() { override fun getOutline(v: View, o: android.graphics.Outline) { o.setRoundRect(0, 0, v.width, v.height, dp(12).toFloat()) } }; fl.clipToOutline = true
                        fl.setOnClickListener { if (ready) startActivity(Intent(this@ChannelActivity, ViewerActivity::class.java).putExtra("path", path).putExtra("type", if (p.k == 1) Msg.IMAGE else Msg.VIDEO).putExtra("mid", p.id).putExtra("dur", p.dur)) }
                        fl.setOnLongClickListener { postMenu(p); true }
                        card.addView(fl, LinearLayout.LayoutParams(w, (w * 0.75f).toInt()).apply { bottomMargin = dp(6) })
                    }
                    2 -> {
                        val r = LinearLayout(this@ChannelActivity).apply { gravity = Gravity.CENTER_VERTICAL; setPadding(0, dp(4), 0, dp(6)) }
                        val playing = MediaHub.current()?.takeIf { it.id == p.id && it.playing } != null
                        r.addView(ImageButton(this@ChannelActivity).apply { setImageResource(if (playing) R.drawable.ic_pause else R.drawable.ic_play); imageTintList = android.content.res.ColorStateList.valueOf(Color.WHITE); background = GradientDrawable().apply { shape = GradientDrawable.OVAL; setColor(accent()) }
                            setOnClickListener { val pt = paths[p.id]; if (pt.isNullOrEmpty()) toast("Audio belum siap") else { MediaHub.play(this@ChannelActivity, p.id, pt, (chan?.name ?: "Saluran") + "  •  Audio", "", false); notifyItemChanged(pos) } } }, LinearLayout.LayoutParams(dp(42), dp(42)))
                        r.addView(TextView(this@ChannelActivity).apply { text = "Pesan suara  ${fmtDur(p.dur)}"; textSize = 14.5f; setTextColor(tx); setPadding(dp(12), 0, 0, 0) })
                        card.addView(r)
                    }
                    else -> {
                        val r = LinearLayout(this@ChannelActivity).apply { gravity = Gravity.CENTER_VERTICAL; setPadding(0, dp(4), 0, dp(6)); setOnClickListener { val pt = paths[p.id]; if (pt.isNullOrEmpty()) toast("Berkas belum siap") else openFile(this@ChannelActivity, pt, p.body) } }
                        r.addView(ImageView(this@ChannelActivity).apply { setImageResource(R.drawable.ic_file); imageTintList = android.content.res.ColorStateList.valueOf(accent()) }, LinearLayout.LayoutParams(dp(30), dp(30)))
                        r.addView(TextView(this@ChannelActivity).apply { text = p.body.ifEmpty { "Berkas" }; textSize = 14.5f; setTextColor(tx); setPadding(dp(10), 0, 0, 0); maxLines = 1; ellipsize = android.text.TextUtils.TruncateAt.MIDDLE })
                        card.addView(r)
                    }
                }
            }
            if (p.k == 7) {
                val pj = try { JSONObject(p.body) } catch (_: Exception) { null }
                val ps = p.poll
                if (pj != null) {
                    card.addView(TextView(this@ChannelActivity).apply { text = pj.optString("q"); textSize = 16f; setTypeface(typeface, Typeface.BOLD); setTextColor(tx) })
                    val opts = pj.optJSONArray("opts") ?: JSONArray(); val multi = pj.optBoolean("multi")
                    val cnt = ps?.optJSONArray("counts"); val counts = IntArray(opts.length()) { cnt?.optInt(it) ?: 0 }
                    val mineA = ps?.optJSONArray("mine"); val mine = HashSet<Int>().also { s -> if (mineA != null) for (x in 0 until mineA.length()) s.add(mineA.getInt(x)) }
                    val total = ps?.optInt("total") ?: 0; val closed = ps?.optInt("closed") == 1
                    val col = LinearLayout(this@ChannelActivity).apply { orientation = LinearLayout.VERTICAL }
                    Rich.pollRows(this@ChannelActivity, col, opts, counts, mine, total, closed, false, accent(), tx, t2, false) { i ->
                        if (chan?.joined != true) { toast("Ikuti saluran untuk ikut memilih"); return@pollRows }
                        val sel = HashSet(mine); if (multi) { if (!sel.add(i)) sel.remove(i) } else { if (i in sel) sel.clear() else { sel.clear(); sel.add(i) } }
                        Net.raw(JSONObject().put("t", "ch_vote").put("pid", p.id).put("opts", JSONArray(sel.toList())))
                    }
                    card.addView(col, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(4) })
                    card.addView(TextView(this@ChannelActivity).apply { text = (if (closed) "Poling ditutup" else if (multi) "Pilih lebih dari satu" else "Pilih satu jawaban") + "  \u2022  $total suara"; textSize = 12.5f; setTextColor(t2); setPadding(dp(2), dp(6), 0, 0) })
                }
            }
            if (p.k != 4 && p.k != 7 && p.body.isNotEmpty()) card.addView(TextView(this@ChannelActivity).apply { text = p.body; textSize = Prefs.textSp; setTextColor(tx); setTextIsSelectable(false); setLineSpacing(dp(2).toFloat(), 1f); autoLinkify(this) })
            // reaksi
            val rr = LinearLayout(this@ChannelActivity).apply { gravity = Gravity.CENTER_VERTICAL; setPadding(0, dp(8), 0, 0) }
            for ((k, n) in p.reacts.entries.sortedByDescending { it.value }.take(4)) {
                val chip = LinearLayout(this@ChannelActivity).apply { gravity = Gravity.CENTER_VERTICAL; setPadding(dp(8), dp(3), dp(8), dp(3)); background = roundRect(if (p.mine == k) ColorUtils.setAlphaComponent(accent(), 60) else getColor(R.color.ck_chip), 12) }
                chip.addView(ImageView(this@ChannelActivity).apply { setImageDrawable(Reactions.drawable(this@ChannelActivity, k, dp(16))) }, LinearLayout.LayoutParams(dp(16), dp(16)))
                chip.addView(TextView(this@ChannelActivity).apply { text = n.toString(); textSize = 12f; setTextColor(t2); setPadding(dp(4), 0, 0, 0) })
                chip.setOnClickListener { reactSheet(p) }; rr.addView(chip, LinearLayout.LayoutParams(-2, -2).apply { marginEnd = dp(6) })
            }
            rr.addView(ImageView(this@ChannelActivity).apply { setImageResource(R.drawable.ic_r_like); imageTintList = android.content.res.ColorStateList.valueOf(t2); alpha = 0.7f; setOnClickListener { reactSheet(p) } }, LinearLayout.LayoutParams(dp(22), dp(22)).apply { marginEnd = dp(8) })
            rr.addView(View(this@ChannelActivity), LinearLayout.LayoutParams(0, 1, 1f))
            rr.addView(TextView(this@ChannelActivity).apply { text = (if (p.views > 0) "${fmtCount(p.views)} dilihat  •  " else "") + (if (dayDiffPublic(p.ts) == 0) "" else fmtDateHeader(p.ts) + " ") + fmtClock(p.ts) + (if (p.edited) "  •  diedit" else ""); textSize = 11.5f; setTextColor(t2) })
            card.addView(rr)
        }

        private fun autoLinkify(tv: TextView) { android.text.util.Linkify.addLinks(tv, android.text.util.Linkify.WEB_URLS); tv.setLinkTextColor(0xFF1A73E8.toInt()) }
    }
}

private fun dayDiffPublic(ts: Long): Int { val a = java.util.Calendar.getInstance().apply { timeInMillis = ts }; val b = java.util.Calendar.getInstance(); return if (a.get(java.util.Calendar.YEAR) == b.get(java.util.Calendar.YEAR) && a.get(java.util.Calendar.DAY_OF_YEAR) == b.get(java.util.Calendar.DAY_OF_YEAR)) 0 else 1 }
