package id.my.rkadesign.rkachat

import android.Manifest
import android.app.Dialog
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.res.ColorStateList
import android.graphics.Color
import android.media.MediaPlayer
import android.media.MediaRecorder
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.text.InputType
import android.text.SpannableString
import android.text.Spanned
import android.text.style.BackgroundColorSpan
import android.view.*
import android.view.inputmethod.EditorInfo
import android.widget.*
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.widget.PopupMenu
import androidx.core.content.ContextCompat
import androidx.core.graphics.ColorUtils
import androidx.core.widget.addTextChangedListener
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.repeatOnLifecycle
import androidx.recyclerview.widget.DiffUtil
import androidx.recyclerview.widget.LinearLayoutManager
import androidx.recyclerview.widget.ListAdapter
import androidx.recyclerview.widget.RecyclerView
import id.my.rkadesign.rkachat.databinding.*
import com.google.android.material.bottomsheet.BottomSheetDialog
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import kotlinx.coroutines.*
import kotlinx.coroutines.flow.*
import org.json.JSONObject
import java.io.File
import java.text.SimpleDateFormat
import java.util.*

sealed class Item {
    data class Date(val key: String, val label: String) : Item()
    data class Typing(val rec: Boolean, val who: String) : Item()
    data class M(val m: Msg, val sender: String?, val senderColor: Int, val reply: Msg?, val replyName: String?, val hit: Boolean, val hl: String, val sel: Boolean = false, val ext: Int = 0) : Item()
}

class MsgAdapter(
    val onLong: (Msg) -> Unit, val onImage: (Msg) -> Unit, val onPlay: (Msg) -> Unit, val onReply: (String) -> Unit, val onTap: (Msg) -> Unit
) : ListAdapter<Item, RecyclerView.ViewHolder>(object : DiffUtil.ItemCallback<Item>() {
    override fun areItemsTheSame(a: Item, b: Item) = (a is Item.Date && b is Item.Date && a.key == b.key) || (a is Item.M && b is Item.M && a.m.id == b.m.id) || (a is Item.Typing && b is Item.Typing)
    override fun areContentsTheSame(a: Item, b: Item) = a == b
}) {
    var playingId: String? = null
    var progress = 0
    var textSp = 16f
    var selecting = false

    override fun getItemViewType(p: Int) = when (getItem(p)) { is Item.Date -> 0; is Item.Typing -> 2; else -> 1 }
    override fun onCreateViewHolder(p: ViewGroup, t: Int): RecyclerView.ViewHolder {
        val inf = LayoutInflater.from(p.context)
        if (t == 2) return TVH(typingView(p.context))
        return if (t == 0) DVH(ItemDateBinding.inflate(inf, p, false)) else MVH(ItemMsgBinding.inflate(inf, p, false))
    }

    class DVH(val b: ItemDateBinding) : RecyclerView.ViewHolder(b.root)
    class MVH(val b: ItemMsgBinding) : RecyclerView.ViewHolder(b.root)
    class TVH(val box: LinearLayout) : RecyclerView.ViewHolder(box)

    override fun onBindViewHolder(h: RecyclerView.ViewHolder, p: Int, payloads: MutableList<Any>) {
        if (payloads.isNotEmpty() && h is MVH) {
            val it = getItem(p) as Item.M
            h.b.wave.progress = if (it.m.id == playingId) progress / 1000f else 0f
            h.b.btnPlay.setImageResource(if (it.m.id == playingId) R.drawable.ic_pause else R.drawable.ic_play)
            return
        }
        onBindViewHolder(h, p)
    }

    override fun onBindViewHolder(h: RecyclerView.ViewHolder, p: Int) {
        val item = getItem(p)
        if (h is TVH && item is Item.Typing) { bindTyping(h.box, item); return }
        if (h is DVH) { h.b.dateText.text = (item as Item.Date).label; h.b.dateText.backgroundTintList = ColorStateList.valueOf(h.b.root.context.getColor(R.color.ck_in)); return }
        item as Item.M; h as MVH
        val b = h.b; val m = item.m; val ctx = b.root.context
        val out = m.outgoing
        b.richHeader.visibility = if (m.deleted) View.GONE else View.VISIBLE
        b.richHeader.text = "RKA · ${Rich.headerLabel(m)}"
        b.richHeader.setTextColor(if (out) 0xFFE5FFFA.toInt() else ctx.accent())
        b.richHeader.backgroundTintList = ColorStateList.valueOf(if (out) 0x3325D8BE else ColorUtils.setAlphaComponent(ctx.accent(), 30))
        val bg = ctx.getColor(R.color.ck_bg)
        val night = ctx.isNight()
        val acc = ctx.accent()
        val r = ctx.dp(20).toFloat(); val rs = ctx.dp(6).toFloat()
        val bubbleColor = if (out) acc else ctx.getColor(R.color.ck_in)
        b.bubble.backgroundTintList = null
        b.bubble.background = android.graphics.drawable.GradientDrawable(android.graphics.drawable.GradientDrawable.Orientation.TL_BR,
            if (out) intArrayOf(acc, Palette.accent2(acc)) else intArrayOf(bubbleColor, bubbleColor)).apply {
            cornerRadii = if (out) floatArrayOf(r, r, r, r, rs, rs, r, r) else floatArrayOf(r, r, r, r, r, r, rs, rs)
            if (!out) setStroke(ctx.dp(1), ctx.getColor(R.color.ck_divider))
        }
        if (item.reply == null || m.deleted) b.bubble.minimumWidth = ctx.dp(76)
        val onAcc = out
        val tText = if (onAcc) Color.WHITE else ctx.getColor(R.color.ck_text)
        val tSub = if (onAcc) 0xCCFFFFFF.toInt() else ctx.getColor(R.color.ck_text2)
        (b.bubble.layoutParams as LinearLayout.LayoutParams).gravity = if (out) Gravity.END else Gravity.START
        (b.react.layoutParams as LinearLayout.LayoutParams).gravity = if (out) Gravity.END else Gravity.START
        b.bubble.setOnLongClickListener { onLong(m); true }
        b.col.setOnLongClickListener { onLong(m); true }
        b.col.setOnClickListener { if (selecting) onTap(m) }
        b.bubble.setOnClickListener { if (selecting) onTap(m) }
        b.col.setBackgroundColor(if (item.hit || item.sel) ColorUtils.setAlphaComponent(ctx.accent(), if (item.sel) 90 else 70) else Color.TRANSPARENT)

        // sender (grup)
        if (item.sender != null) { b.sender.visibility = View.VISIBLE; b.sender.text = item.sender; b.sender.setTextColor(item.senderColor); b.sender.verifiedFor(Repo.contact(m.sender)) } else b.sender.visibility = View.GONE
        b.time.visibility = View.VISIBLE
        b.fwd.visibility = if (m.fwd && !m.deleted) View.VISIBLE else View.GONE

        // reply
        if (item.reply != null && !m.deleted) {
            b.replyBox.visibility = View.VISIBLE
            b.replyBox.backgroundTintList = null
            b.replyBox.background = android.graphics.drawable.GradientDrawable().apply { cornerRadius = ctx.dp(12).toFloat(); setColor(if (onAcc) 0x33FFFFFF else ColorUtils.blendARGB(bubbleColor, ctx.getColor(R.color.ck_text), 0.07f)) }
            b.replyBox.clipToOutline = true
            b.bubble.minimumWidth = ctx.dp(220)
            b.replyStripe.background = android.graphics.drawable.GradientDrawable().apply { cornerRadius = ctx.dp(2).toFloat(); setColor(if (onAcc) Color.WHITE else acc) }
            b.replyName.setTextColor(if (onAcc) Color.WHITE else acc); b.replyText.setTextColor(tSub); b.replyText.maxLines = 2
            b.replyName.text = item.replyName; b.replyText.text = msgPreview(item.reply)
            b.replyBox.setOnClickListener { onReply(item.reply.id) }
        } else b.replyBox.visibility = View.GONE

        // isi
        val gone = View.GONE
        b.body.textSize = textSp
        val sw = ctx.resources.displayMetrics.widthPixels
        val maxBubble = minOf((sw * 0.80f).toInt(), ctx.dp(440))
        b.body.maxWidth = maxBubble - ctx.dp(28); b.replyText.maxWidth = maxBubble - ctx.dp(52); b.fname.maxWidth = maxBubble - ctx.dp(110)
        val mediaW = minOf((sw * 0.62f).toInt(), ctx.dp(280))
        b.img.layoutParams = b.img.layoutParams.apply { width = mediaW; height = mediaW }
        b.videoBox.layoutParams = b.videoBox.layoutParams.apply { width = mediaW; height = (mediaW * 0.72f).toInt() }
        b.img.visibility = gone; b.audioRow.visibility = gone; b.body.visibility = View.VISIBLE
        b.videoBox.visibility = gone; b.fileBox.visibility = gone; b.onceBox.visibility = gone
        b.stickerView.visibility = gone; b.iFooter.visibility = gone; b.iBtns.visibility = gone; b.stickerView.setImageDrawable(null)
        b.body.setCompoundDrawablesRelative(null, null, null, null)
        val tileTint = ColorStateList.valueOf(if (onAcc) 0x33FFFFFF else ColorUtils.setAlphaComponent(acc, 40))
        val iconTint = ColorStateList.valueOf(if (onAcc) Color.WHITE else acc)
        fun small(res: Int, color: Int): android.graphics.drawable.Drawable { val sz = ctx.dp(16); return ContextCompat.getDrawable(ctx, res)!!.mutate().apply { setTint(color); setBounds(0, 0, sz, sz) } }
        b.fwd.setCompoundDrawablesRelative(small(R.drawable.ic_forward, tSub), null, null, null)
        if (m.deleted) {
            b.body.text = "Pesan ini telah dihapus"; b.body.setTypeface(null, android.graphics.Typeface.ITALIC); b.body.setTextColor(tSub)
            b.body.setCompoundDrawablesRelative(small(R.drawable.ic_block, tSub), null, null, null); b.body.compoundDrawablePadding = ctx.dp(6)
        } else if (m.once != 0 && m.type != Msg.TEXT) {
            val opened = m.once == 2
            b.onceBox.visibility = View.VISIBLE; b.body.visibility = gone
            val kind = when (m.type) { Msg.IMAGE -> "Foto"; Msg.VIDEO -> "Video"; else -> "Pesan suara" }
            b.onceTitle.text = if (opened) "Dibuka" else kind
            b.onceSub.text = when { out && !opened -> "Sekali lihat  •  terkirim"; out -> "Dibuka oleh penerima"; !opened -> "Ketuk untuk membuka (sekali)"; else -> "Media sekali lihat" }
            b.onceIcon.setImageResource(if (opened) R.drawable.ic_eye else R.drawable.ic_once)
            b.onceTile.backgroundTintList = tileTint; b.onceIcon.imageTintList = iconTint
            b.onceTitle.setTextColor(tText); b.onceSub.setTextColor(tSub)
            b.onceBox.setOnClickListener { if (selecting) onTap(m) else if (!out && !opened) onImage(m) }
        } else {
            b.body.setTypeface(null, android.graphics.Typeface.NORMAL); b.body.setTextColor(tText)
            when (m.type) {
                Msg.IMAGE -> {
                    b.img.visibility = View.VISIBLE
                    b.img.setImageBitmap(m.media?.let { Bitmaps.load(it, 480) })
                    b.img.outlineProvider = object : ViewOutlineProvider() { override fun getOutline(v: View, o: android.graphics.Outline) { o.setRoundRect(0, 0, v.width, v.height, v.dp(12).toFloat()) } }
                    b.img.clipToOutline = true
                    b.img.setOnClickListener { if (selecting) onTap(m) else onImage(m) }
                    b.body.visibility = gone
                }
                Msg.VIDEO -> {
                    b.videoBox.visibility = View.VISIBLE; b.body.visibility = gone
                    b.vthumb.setImageBitmap(m.media?.let { VideoThumbs.get(it) })
                    b.vdur.text = fmtDur(m.dur)
                    b.videoBox.outlineProvider = object : ViewOutlineProvider() { override fun getOutline(v: View, o: android.graphics.Outline) { o.setRoundRect(0, 0, v.width, v.height, v.dp(12).toFloat()) } }
                    b.videoBox.clipToOutline = true
                    b.videoBox.setOnClickListener { if (selecting) onTap(m) else onImage(m) }
                }
                Msg.AUDIO -> {
                    b.audioRow.visibility = View.VISIBLE; b.body.visibility = gone
                    b.audioDur.text = fmtDur(m.dur)
                    b.btnPlay.setImageResource(if (m.id == playingId) R.drawable.ic_pause else R.drawable.ic_play)
                    b.wave.bind(m.id, if (onAcc) Color.WHITE else acc, if (onAcc) 0x66FFFFFF else ColorUtils.setAlphaComponent(acc, 70))
                    b.wave.progress = if (m.id == playingId) progress / 1000f else 0f
                    b.btnPlay.setOnClickListener { if (selecting) onTap(m) else onPlay(m) }
                }
                Msg.STICKER -> { b.body.visibility = gone; Inter.bindSticker(b, m, onTap, onLong, selecting) }
                Msg.INTERACTIVE -> { Inter.bindInteractive(b, m, acc, tText, tSub, out, selecting) }
                Msg.RICH -> { Rich.bind(b, m, acc, tText, tSub, out, selecting, onTap) }
                Msg.FILE -> {
                    b.fileBox.visibility = View.VISIBLE; b.body.visibility = gone
                    b.fname.text = m.body.ifEmpty { "Berkas" }; b.fname.setTextColor(tText)
                    b.fmeta.text = m.body.substringAfterLast('.', "").uppercase().ifEmpty { "BERKAS" } + "  •  " + fmtSize(m.dur); b.fmeta.setTextColor(tSub)
                    b.fileTile.backgroundTintList = tileTint; b.fileIcon.imageTintList = iconTint
                    b.fileBox.setOnClickListener { if (selecting) onTap(m) else onImage(m) }
                }
                else -> {
                    val call = CallTag.kind(m.body)
                    val text = CallTag.strip(m.body)
                    if (m.type == Msg.TEXT && call == 0) {
                        Rich.bindPlainText(b, m, text, tText, tSub, onAcc, item.hl)
                    } else {
                        val sp = SpannableString(text)
                        if (item.hl.isNotEmpty()) {
                            var i = text.indexOf(item.hl, 0, true)
                            while (i >= 0) { sp.setSpan(BackgroundColorSpan(0x99FFD54F.toInt()), i, i + item.hl.length, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE); i = text.indexOf(item.hl, i + item.hl.length, true) }
                        }
                        if (call == 0) Links.apply(sp, onAcc)
                        b.body.text = sp; Links.attach(b.body)
                        if (call != 0) { b.body.setCompoundDrawablesRelative(small(if (call == 1) R.drawable.ic_call else R.drawable.ic_call_end, if (call == 2 && !onAcc) 0xFFE5484D.toInt() else tText), null, null, null); b.body.compoundDrawablePadding = ctx.dp(8) }
                    }
                }
            }
        }
        b.time.setTextColor(tSub); b.edited.setTextColor(tSub); b.fwd.setTextColor(tSub); b.audioDur.setTextColor(tSub)
        b.btnPlay.backgroundTintList = ColorStateList.valueOf(if (onAcc) 0x44FFFFFF else acc)
        b.time.text = fmtClock(m.ts)
        b.star.visibility = if (m.starred) View.VISIBLE else View.GONE
        b.edited.visibility = if (m.edited && !m.deleted) View.VISIBLE else View.GONE
        val upload = if (out && m.status == 0 && m.media != null) Net.uploadProgress.value[m.id] else null
        if (upload != null && upload.state != "complete") {
            b.time.text = when (upload.state) {
                "failed" -> "Gagal · ketuk untuk ulangi"
                else -> "${upload.percent.coerceIn(0, 99)}% · mengunggah"
            }
            b.time.setTextColor(if (upload.state == "failed") 0xFFFF7777.toInt() else tSub)
            b.time.setOnClickListener { if (upload.state == "failed") Net.retryPendingMessage(m.id) }
            b.tick.visibility = View.GONE
        } else {
            b.time.text = fmtClock(m.ts)
            b.time.setTextColor(tSub)
            b.time.setOnClickListener(null)
            if (out) { b.tick.visibility = View.VISIBLE; tickInto(b.tick, m.status, true) } else b.tick.visibility = View.GONE
        }

        // reaksi (emoji keyboard + ikon preset)
        val rx = try { JSONObject(m.reactions) } catch (_: Exception) { JSONObject() }
        if (rx.length() > 0 && !m.deleted) {
            val counts = LinkedHashMap<String, Int>()
            rx.keys().forEach { k -> counts.merge(Reactions.key(rx.getString(k)), 1, Int::plus) }
            val sb = android.text.SpannableStringBuilder()
            for ((k, n) in counts) {
                val d = Reactions.drawable(ctx, k, ctx.dp(16))
                if (d != null) {
                    val st = sb.length; sb.append(" ")
                    sb.setSpan(android.text.style.ImageSpan(d, android.text.style.ImageSpan.ALIGN_BOTTOM), st, st + 1, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
                } else sb.append(" $k")
                if (n > 1) sb.append(" $n")
                sb.append("  ")
            }
            b.react.visibility = View.VISIBLE; b.react.text = sb
            b.react.backgroundTintList = ColorStateList.valueOf(ctx.getColor(R.color.ck_in))
        } else b.react.visibility = View.GONE

        // pesan sistem grup: pil kecil di tengah
        if (m.type == Msg.STICKER && !m.deleted) { b.bubble.background = null; b.time.setTextColor(ctx.getColor(R.color.ck_text2)) }
        if (m.type == Msg.TEXT && !m.deleted && m.body.startsWith("[sys]")) {
            (b.bubble.layoutParams as LinearLayout.LayoutParams).gravity = Gravity.CENTER_HORIZONTAL
            b.bubble.background = android.graphics.drawable.GradientDrawable().apply { cornerRadius = ctx.dp(14).toFloat(); setColor(ColorUtils.setAlphaComponent(acc, if (night) 46 else 26)) }
            b.body.text = m.body.removePrefix("[sys]"); b.body.textSize = 12.5f; b.body.setTextColor(ctx.getColor(R.color.ck_text2)); b.body.gravity = Gravity.CENTER
            b.sender.visibility = View.GONE; b.time.visibility = View.GONE; b.tick.visibility = View.GONE; b.star.visibility = View.GONE; b.edited.visibility = View.GONE; b.react.visibility = View.GONE
        } else b.body.gravity = Gravity.START
    }
}

class ChatActivity : BaseActivity() {
    companion object {
        fun open(c: Context, id: String) = c.startActivity(Intent(c, ChatActivity::class.java).putExtra("id", id))
    }

    private lateinit var b: ActivityChatBinding
    private lateinit var chatId: String
    private var contact: Contact? = null
    private var msgs: List<Msg> = emptyList()
    private lateinit var adapter: MsgAdapter
    private var replyTo: Msg? = null
    private var editing: Msg? = null
    private var query = ""
    private var hits = listOf<String>()
    private var hitIdx = -1
    private var lastTypingSent = 0L
    private var lastRecSent = 0L
    private var draftSyncJob: Job? = null
    private var restoringDraft = false
    private var lastKey: String? = null
    private val selected = LinkedHashSet<String>()

    private val wallpaperPicker = registerForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri ->
        if (uri != null) lifecycleScope.launch {
            val saved = WallpaperStore.save(this@ChatActivity, uri)
            if (saved) b.root.background = Palette.wallDrawable(this@ChatActivity, isNight())
            else toast("Gambar gagal dibaca. Pilih gambar lain berukuran maksimal 20 MB.")
        }
    }


    private var recorder: MediaRecorder? = null
    private var recFile: File? = null
    private var recStart = 0L
    private var recStartX = 0f
    private var recCancelled = false
    private val handler = Handler(Looper.getMainLooper())
    private val recTick = object : Runnable {
        override fun run() {
            val d = System.currentTimeMillis() - recStart
            b.recLabel.text = "● ${fmtDur(d)}   ‹ geser untuk batal"
            if (System.currentTimeMillis() - lastRecSent > 2500) { lastRecSent = System.currentTimeMillis(); Net.sendTyping(chatId, true) }
            handler.postDelayed(this, 200)
        }
    }

    private var onceArmed = false
    private val canOnce get() = contact?.let { !it.isGroup && !it.botLike } == true
    private val pickMedia = registerForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri -> if (uri != null) sendPicked(uri, false) }
    private val pickMediaAlbum = registerForActivityResult(ActivityResultContracts.PickMultipleVisualMedia(10)) { uris ->
        if (uris.size == 1) sendPicked(uris.first(), false)
        else if (uris.size >= 2) { Chat.sendAlbum(this, chatId, uris, replyTo?.id); clearReply(); setOnce(false) }
    }
    private val pickSticker = registerForActivityResult(ActivityResultContracts.GetContent()) { uri -> if (uri != null) Stickers.importUri(this, uri, chatId, null) }
    private val pickDoc = registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri -> if (uri != null) sendPicked(uri, true) }
    private fun sendPicked(uri: android.net.Uri, asFile: Boolean) {
        Chat.sendMedia(this, chatId, uri, replyTo?.id, onceArmed && canOnce && !asFile, asFile); clearReply(); setOnce(false)
    }
    private fun setOnce(v: Boolean) {
        onceArmed = v
        b.btnOnce.imageTintList = ColorStateList.valueOf(if (v) accent() else getColor(R.color.ck_text2))
        b.btnOnce.alpha = if (v) 1f else 0.7f
        if (v) toast("Sekali lihat aktif: foto, video, atau suara berikutnya hilang setelah dibuka")
    }
    private val askMic = registerForActivityResult(ActivityResultContracts.RequestPermission()) { ok ->
        toast(if (ok) "Izin mikrofon diberikan. Tahan tombol mikrofon untuk merekam." else "Izin mikrofon ditolak")
    }
    private var pendingLiveLocation = false
    private val askLocation = registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { grants ->
        if (grants[Manifest.permission.ACCESS_FINE_LOCATION] == true || grants[Manifest.permission.ACCESS_COARSE_LOCATION] == true) {
            if (pendingLiveLocation) { pendingLiveLocation = false; chooseLiveLocationDuration() } else shareLocationNow()
        } else { pendingLiveLocation = false; toast("Izin lokasi ditolak") }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        b = ActivityChatBinding.inflate(layoutInflater)
        setContentView(b.root)
        b.root.insets(top = true, bottom = true, ime = true)
        chatId = intent.getStringExtra("id") ?: run { finish(); return }
        contact = Repo.contact(chatId)
        if (contact == null) { finish(); return }

        if (!Lock.chatUnlocked(chatId)) {
            b.root.visibility = View.INVISIBLE
            requestAuth("Buka obrolan terkunci", onFail = { finish() }) { Lock.chatOk[chatId] = System.currentTimeMillis(); b.root.visibility = View.VISIBLE }
        }
        b.root.background = Palette.wallDrawable(this, isNight())
        lifecycleScope.launch {
            try {
                val remote = withContext(Dispatchers.IO) { Net.apiRequest("/conversations/${java.net.URLEncoder.encode(chatId, "UTF-8")}/preferences") }
                applySharedTheme(remote.optString("theme", "default"))
            } catch (_: Exception) { }
        }
        adapter = MsgAdapter(::toggleSelect, ::openMedia, ::togglePlay, { id -> scrollToMsg(id) }, ::toggleSelect)
        adapter.textSp = Prefs.textSp
        b.rv.layoutManager = LinearLayoutManager(this).apply { stackFromEnd = true }
        b.rv.adapter = adapter
        b.rv.itemAnimator = null

        b.btnBack.setOnClickListener { finish() }
        b.headerRow.getChildAt(1).setOnClickListener { ContactProfileActivity.open(this, chatId) }
        b.titleBox.setOnClickListener { ContactProfileActivity.open(this, chatId) }
        if (intent.getBooleanExtra("search", false)) b.root.post { openSearch() }
        b.btnMore.setOnClickListener { showMenu(it) }
        val canCall = contact?.let { it.isGroup || (!it.isBot && !it.botLike) } == true
        b.btnVoice.visibility = if (canCall) View.VISIBLE else View.GONE
        b.btnVoice.setOnClickListener { v ->
            val pm = PopupMenu(this, v); pm.menu.add(0, 1, 0, "Panggilan suara"); pm.menu.add(0, 2, 1, "Panggilan video")
            pm.setOnMenuItemClickListener {
                val group = Repo.contact(chatId)?.isGroup == true
                if (group) GroupCallActivity.open(this, chatId, it.itemId == 2) else CallManager.startCall(this, chatId, it.itemId == 2)
                true
            }; pm.show()
        }
        b.btnCloseSearch.setOnClickListener { closeSearch() }
        b.btnUp.setOnClickListener { stepHit(-1) }
        b.btnDown.setOnClickListener { stepHit(1) }
        b.searchInput.addTextChangedListener { setQuery(it.toString().trim()) }
        b.btnAttach.setOnClickListener { showAttachSheet() }
        b.btnOnce.visibility = if (canOnce) View.VISIBLE else View.GONE
        b.btnOnce.setOnClickListener { setOnce(!onceArmed) }
        setOnce(false); onceArmed = false
        b.btnCancelReply.setOnClickListener { if (editing != null) { b.input.setText("") }; clearReply() }

        setupInput()
        setupSendButton()
        lifecycleScope.launch { restoreSyncedDraft() }
        setupSelection()
        lifecycleScope.launch { repeatOnLifecycle(androidx.lifecycle.Lifecycle.State.STARTED) { MediaHub.state.collect { syncPlayState(it) } } }
        lifecycleScope.launch { Net.groupGone.collect { if (it == chatId) finish() } }
        lifecycleScope.launch { repeatOnLifecycle(Lifecycle.State.STARTED) { Net.profilePreviews.collect { showMentionPreview(it) } } }
        lifecycleScope.launch { repeatOnLifecycle(Lifecycle.State.STARTED) { Net.streaks.collect { renderStreakBadge() } } }
        lifecycleScope.launch { repeatOnLifecycle(Lifecycle.State.STARTED) { Net.uploadProgress.collect { refresh() } } }

        lifecycleScope.launch {
            repeatOnLifecycle(Lifecycle.State.STARTED) { dataFlow().collect { refresh() } }
        }
    }

    private fun setupInput() {
        if (Prefs.enterSend) {
            b.input.inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_SENTENCES
            b.input.imeOptions = EditorInfo.IME_ACTION_SEND
            b.input.setHorizontallyScrolling(false); b.input.maxLines = 5
            b.input.setOnEditorActionListener { _, a, _ -> if (a == EditorInfo.IME_ACTION_SEND) { sendText(); true } else false }
            b.input.setOnKeyListener { _, code, e -> if (code == KeyEvent.KEYCODE_ENTER && e.action == KeyEvent.ACTION_DOWN) { sendText(); true } else false }
        } else {
            b.input.inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_SENTENCES or InputType.TYPE_TEXT_FLAG_MULTI_LINE
        }
        b.input.textSize = 16f
        b.input.addTextChangedListener {
            val has = !it.isNullOrBlank()
            b.btnSend.setImageResource(if (has) R.drawable.ic_send else R.drawable.ic_mic)
            if (has && System.currentTimeMillis() - lastTypingSent > 2500) { lastTypingSent = System.currentTimeMillis(); Net.sendTyping(chatId) }
            if (!restoringDraft && editing == null) scheduleDraftSync(it?.toString().orEmpty())
        }
    }

    private fun scheduleDraftSync(text: String) {
        draftSyncJob?.cancel()
        draftSyncJob = lifecycleScope.launch {
            delay(650)
            try {
                Net.apiRequest("/conversations/${java.net.URLEncoder.encode(chatId, "UTF-8")}/draft", "PUT",
                    JSONObject().put("text", text).put("replyTo", replyTo?.id ?: JSONObject.NULL))
            } catch (_: Exception) { /* Keep local composer usable while offline. */ }
        }
    }

    private suspend fun restoreSyncedDraft() {
        try {
            val result = Net.apiRequest("/conversations/${java.net.URLEncoder.encode(chatId, "UTF-8")}/draft")
            val draft = result.optJSONObject("draft") ?: return
            if (b.input.text.isNullOrBlank()) {
                restoringDraft = true
                b.input.setText(draft.optString("text"))
                b.input.setSelection(b.input.text?.length ?: 0)
                val rootId = draft.optString("replyTo")
                if (rootId.isNotBlank()) replyTo = Repo.msg(rootId)
                restoringDraft = false
            }
        } catch (_: Exception) { restoringDraft = false }
    }

    private fun clearSyncedDraft() {
        draftSyncJob?.cancel()
        lifecycleScope.launch { try { Net.apiRequest("/conversations/${java.net.URLEncoder.encode(chatId, "UTF-8")}/draft", "DELETE") } catch (_: Exception) { } }
    }

    private fun sendText() {
        val t = b.input.text.toString().trim()
        if (t.isEmpty()) return
        val e = editing
        if (e != null) { Chat.edit(e, t) } else Chat.sendText(chatId, t, replyTo?.id)
        clearSyncedDraft()
        b.input.setText(""); clearReply()
    }

    private fun clearReply() {
        val wasEditing = editing != null
        replyTo = null; editing = null; b.replyBar.visibility = View.GONE
        if (!wasEditing && this::b.isInitialized && !restoringDraft) scheduleDraftSync(b.input.text?.toString().orEmpty())
    }

    private var schedFired = false
    private var schedRun: Runnable? = null
    private fun scheduleCurrent() {
        val t = b.input.text.toString().trim(); if (t.isEmpty()) return
        if (editing != null) { toast("Selesaikan edit pesan dulu"); return }
        Ext.scheduleSheet(this, chatId, t) { clearSyncedDraft(); b.input.setText(""); clearReply() }
    }
    private fun setupSendButton() {
        b.btnSend.setOnTouchListener { v, e ->
            val has = !b.input.text.isNullOrBlank()
            if (has) {
                when (e.action) {
                    MotionEvent.ACTION_DOWN -> { schedFired = false; schedRun = Runnable { schedFired = true; v.performHapticFeedback(android.view.HapticFeedbackConstants.LONG_PRESS); scheduleCurrent() }.also { v.postDelayed(it, 550) } }
                    MotionEvent.ACTION_UP -> { schedRun?.let { v.removeCallbacks(it) }; if (!schedFired) sendText() }
                    MotionEvent.ACTION_CANCEL -> schedRun?.let { v.removeCallbacks(it) }
                }
                return@setOnTouchListener true
            }
            when (e.action) {
                MotionEvent.ACTION_DOWN -> { recStartX = e.rawX; startRecording(); v.parent.requestDisallowInterceptTouchEvent(true) }
                MotionEvent.ACTION_MOVE -> if (recorder != null && e.rawX < recStartX - dp(90)) {
                    if (!recCancelled) { recCancelled = true; b.recLabel.text = "Lepas untuk membatalkan"; }
                }
                MotionEvent.ACTION_UP -> finishRecording(recCancelled)
                MotionEvent.ACTION_CANCEL -> finishRecording(true)
            }
            true
        }
    }

    private fun startRecording() {
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) { askMic.launch(Manifest.permission.RECORD_AUDIO); return }
        try {
            val f = File(cacheDir, "rec_${System.currentTimeMillis()}.m4a")
            val r = if (Build.VERSION.SDK_INT >= 31) MediaRecorder(this) else @Suppress("DEPRECATION") MediaRecorder()
            r.setAudioSource(MediaRecorder.AudioSource.MIC); r.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
            r.setAudioEncoder(MediaRecorder.AudioEncoder.AAC); r.setAudioSamplingRate(16000); r.setAudioEncodingBitRate(32000)
            r.setOutputFile(f.absolutePath); r.prepare(); r.start()
            recorder = r; recFile = f; recStart = System.currentTimeMillis(); recCancelled = false
            b.input.visibility = View.GONE; b.recLabel.visibility = View.VISIBLE; b.btnAttach.visibility = View.GONE
            handler.post(recTick)
        } catch (e: Exception) { recorder = null; toast("Tidak bisa merekam: ${e.message}") }
    }

    private fun finishRecording(cancel: Boolean) {
        val r = recorder ?: return
        recorder = null
        handler.removeCallbacks(recTick)
        b.input.visibility = View.VISIBLE; b.recLabel.visibility = View.GONE; b.btnAttach.visibility = View.VISIBLE
        val dur = System.currentTimeMillis() - recStart
        var ok = true
        try { r.stop() } catch (_: Exception) { ok = false }
        try { r.release() } catch (_: Exception) {}
        val f = recFile
        if (cancel || !ok || dur < 800 || f == null) {
            f?.delete()
            if (!cancel) toast("Tahan tombol mikrofon untuk merekam")
            return
        }
        Chat.sendAudio(chatId, f, dur, replyTo?.id, onceArmed && canOnce); clearReply(); setOnce(false)
    }

    override fun onResume() { super.onResume(); Repo.openChat = chatId; Chat.markRead(chatId); Notif.cancel(this, chatId) }
    override fun onPause() { super.onPause(); Repo.openChat = null; if (recorder != null) finishRecording(true) }
    override fun onDestroy() { draftSyncJob?.cancel(); super.onDestroy() }

    // ---------- muat data ----------
    private suspend fun refresh() {
        val (c, list) = withContext(Dispatchers.IO) { Repo.contact(chatId) to Repo.messages(chatId) }
        if (c == null) { finish(); return }
        contact = c; msgs = list
        renderHeader(c)
        if (list.any { !it.outgoing && it.status < 3 } && lifecycle.currentState.isAtLeast(Lifecycle.State.RESUMED)) Chat.markRead(chatId)
        render()
    }

    private fun renderHeader(c: Contact) {
        b.avatar.bindContact(c, 0, false)
        b.name.text = c.name; b.name.verifiedFor(c)
        b.sub.text = when {
            c.isGroup -> (c.members.filter { it != BOT_ASISTEN }.mapNotNull { Repo.contact(it)?.name } + "Anda").joinToString(", ")
            c.id == BOT_ASISTEN -> "Bot resmi terverifikasi"
            c.tp -> "Bot  •  " + c.about.ifEmpty { "Bot R,K,A CHAT" }
            Repo.isOnline(c) -> "online"
            else -> fmtSeen(c.lastSeen)
        } + (Prefs.timerOf(c.id).let { if (it > 0 && !c.botLike) "  •  pesan hilang " + Ext.timerLabel(it) else "" })
        b.sub.setTextColor(if (!c.isGroup && Repo.isOnline(c)) accent() else getColor(R.color.ck_text2))
        renderStreakBadge()
    }

    private fun renderStreakBadge() {
        val info = Net.streaks.value[chatId]
        if (contact?.isGroup == true || contact?.botLike == true || info == null || (info.count <= 0 && info.todaySenders <= 0)) {
            b.streakBadge.visibility = View.GONE
            return
        }
        b.streakBadge.visibility = View.VISIBLE
        val progress = if (info.todaySenders > 0) " • ${info.todaySenders}/2 hari ini" else " • belum aktif hari ini"
        b.streakBadge.text = if (info.count > 0) "🔥 ${info.count} hari$progress" else "🔥 Mulai streak$progress"
    }

    private fun senderName(id: String): String = if (id == Prefs.myId) "Anda" else Repo.contact(id)?.name ?: "Pengguna"

    private fun render() {
        val items = ArrayList<Item>()
        var lastDay = ""
        val fmt = SimpleDateFormat("yyyyMMdd", Locale.US)
        val byId = msgs.associateBy { it.id }
        val group = contact?.isGroup == true
        val hitId = hits.getOrNull(hitIdx)
        for ((i, m) in msgs.withIndex()) {
            if (!m.outgoing && Prefs.isBlocked(m.sender)) continue
            val d = fmt.format(Date(m.ts))
            if (d != lastDay) { lastDay = d; items.add(Item.Date(d, fmtDateHeader(m.ts))) }
            val showSender = group && !m.outgoing && (i == 0 || msgs[i - 1].sender != m.sender || fmt.format(Date(msgs[i - 1].ts)) != d)
            val sc = Repo.contact(m.sender)?.color ?: accent()
            val r = m.replyTo?.let { byId[it] ?: Repo.msg(it) }
            val richHash = if (m.type == Msg.RICH) (Rich.state(m.id)?.toString()?.hashCode() ?: 0) else 0
            val uploadHash = Net.uploadProgress.value[m.id]?.let { (it.percent * 31) + it.state.hashCode() } ?: 0
            items.add(Item.M(m, if (showSender) senderName(m.sender) else null, sc, r, r?.let { senderName(it.sender) }, m.id == hitId, query, m.id in selected, 31 * richHash + uploadHash))
        }
        val tu = Repo.typingUsers(chatId).filter { it != Prefs.myId }
        if (tu.isNotEmpty()) { val rec = Repo.recordingUsers(chatId).isNotEmpty(); items.add(Item.Typing(rec, if (group) (Repo.contact(tu[0])?.name ?: "") else "")) }
        val lastM = msgs.lastOrNull()
        val wasNear = (b.rv.layoutManager as LinearLayoutManager).findLastVisibleItemPosition() >= adapter.itemCount - 2
        val newLast = lastM?.id != lastKey
        lastKey = lastM?.id
        adapter.submitList(items) {
            if (items.isNotEmpty() && query.isEmpty() && ((newLast && (wasNear || lastM?.outgoing == true)) || (items.last() is Item.Typing && wasNear))) b.rv.scrollToPosition(items.size - 1)
        }
        b.empty.visibility = if (msgs.isEmpty()) View.VISIBLE else View.GONE
    }

    // ---------- pencarian ----------
    private fun openSearch() { b.searchBar.visibility = View.VISIBLE; b.searchInput.requestFocus() }
    private fun closeSearch() { b.searchBar.visibility = View.GONE; b.searchInput.setText(""); hideKeyboard(b.searchInput); setQuery("") }
    private fun setQuery(q: String) {
        query = q
        hits = if (q.isEmpty()) emptyList() else msgs.filter { !it.deleted && it.type == Msg.TEXT && it.body.contains(q, true) }.map { it.id }
        hitIdx = hits.size - 1
        b.searchCount.text = if (q.isEmpty()) "" else if (hits.isEmpty()) "0" else "${hitIdx + 1}/${hits.size}"
        render()
        hits.getOrNull(hitIdx)?.let { scrollToMsg(it) }
    }
    private fun stepHit(d: Int) {
        if (hits.isEmpty()) return
        hitIdx = (hitIdx + d + hits.size) % hits.size
        b.searchCount.text = "${hitIdx + 1}/${hits.size}"
        render(); scrollToMsg(hits[hitIdx])
    }
    private fun scrollToMsg(id: String) {
        val idx = adapter.currentList.indexOfFirst { it is Item.M && it.m.id == id }
        if (idx >= 0) b.rv.post { b.rv.scrollToPosition(idx); (b.rv.layoutManager as LinearLayoutManager).scrollToPositionWithOffset(idx, dp(120)) }
    }

    private fun showAdvancedSearch() {
        val context = this
        val container = LinearLayout(context).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(20), dp(8), dp(20), dp(4)) }
        val keyword = EditText(context).apply { hint = "Kata kunci (opsional jika filter dipilih)"; maxLines = 2; inputType = InputType.TYPE_CLASS_TEXT }
        val type = Spinner(context).apply {
            adapter = ArrayAdapter(context, android.R.layout.simple_spinner_dropdown_item,
                listOf("Semua tipe", "text", "image", "video", "audio", "document", "poll", "event", "album", "file_bundle", "rich"))
        }
        val from = EditText(context).apply { hint = "Dari tanggal · YYYY-MM-DD (opsional)"; inputType = InputType.TYPE_CLASS_DATETIME }
        val to = EditText(context).apply { hint = "Sampai tanggal · YYYY-MM-DD (opsional)"; inputType = InputType.TYPE_CLASS_DATETIME }
        container.addView(keyword); container.addView(type); container.addView(from); container.addView(to)
        MaterialAlertDialogBuilder(context).setTitle("Pencarian lanjutan")
            .setView(container)
            .setNegativeButton("Batal", null)
            .setPositiveButton("Cari", null)
            .create().also { dialog ->
                dialog.setOnShowListener {
                    dialog.getButton(androidx.appcompat.app.AlertDialog.BUTTON_POSITIVE).setOnClickListener {
                        val q = keyword.text.toString().trim()
                        val selectedType = type.selectedItem?.toString().orEmpty().takeIf { it != "Semua tipe" }.orEmpty()
                        val fromText = from.text.toString().trim()
                        val toText = to.text.toString().trim()
                        if (q.length < 2 && selectedType.isBlank() && fromText.isBlank() && toText.isBlank()) {
                            toast("Masukkan kata kunci, tipe pesan, atau rentang tanggal."); return@setOnClickListener
                        }
                        fun validDate(value: String): Boolean = value.isBlank() || runCatching { java.text.SimpleDateFormat("yyyy-MM-dd", Locale.US).apply { isLenient = false }.parse(value); value.length == 10 }.getOrDefault(false)
                        if (!validDate(fromText) || !validDate(toText)) { toast("Tanggal gunakan format YYYY-MM-DD."); return@setOnClickListener }
                        dialog.dismiss()
                        lifecycleScope.launch {
                            try {
                                val params = mutableListOf("conversationId=${java.net.URLEncoder.encode(chatId, "UTF-8")}", "limit=50")
                                if (q.isNotBlank()) params += "q=${java.net.URLEncoder.encode(q, "UTF-8")}"
                                if (selectedType.isNotBlank()) params += "type=${java.net.URLEncoder.encode(selectedType, "UTF-8")}"
                                if (fromText.isNotBlank()) params += "from=${java.net.URLEncoder.encode(fromText + "T00:00:00.000Z", "UTF-8")}"
                                if (toText.isNotBlank()) params += "to=${java.net.URLEncoder.encode(toText + "T23:59:59.999Z", "UTF-8")}"
                                val result = Net.apiRequest("/messages/search?${params.joinToString("&")}")
                                val rows = result.optJSONArray("messages") ?: org.json.JSONArray()
                                if (rows.length() == 0) { MaterialAlertDialogBuilder(context).setTitle("Hasil pencarian").setMessage("Tidak ada pesan yang cocok.").setPositiveButton("OK", null).show(); return@launch }
                                val labels = Array(rows.length()) { index ->
                                    val row = rows.getJSONObject(index)
                                    val preview = row.optString("text").ifBlank { row.optString("mediaName").ifBlank { row.optString("messageType") } }
                                    "${row.optString("senderName", "Pengguna")} · ${row.optString("createdAt").replace('T', ' ').take(16)}\n$preview"
                                }
                                MaterialAlertDialogBuilder(context).setTitle("Hasil pencarian · ${rows.length()}").setItems(labels) { _, index ->
                                    val row = rows.optJSONObject(index) ?: return@setItems
                                    val messageId = row.optString("id")
                                    val localIndex = msgs.indexOfFirst { it.id == messageId }
                                    if (localIndex >= 0) scrollToMsg(messageId) else toast("Pesan ditemukan di server, tetapi belum dimuat di timeline lokal. Muat ulang percakapan untuk membukanya.")
                                }.setPositiveButton("Tutup", null).show()
                            } catch (error: Exception) { toast(error.message ?: "Pencarian gagal.") }
                        }
                    }
                }
                dialog.show()
            }
    }

    // ---------- aksi pesan ----------
    // ---------- multi-pilih ----------
    private fun toggleSelect(m: Msg) { if (!selected.add(m.id)) selected.remove(m.id); updateSel() }
    private fun selMsgs() = msgs.filter { it.id in selected }
    private fun liveSel() = selMsgs().filter { !it.deleted && it.once == 0 }
    private fun clearSel() { selected.clear(); updateSel() }

    private fun updateSel() {
        val on = selected.isNotEmpty()
        adapter.selecting = on
        b.headerRow.visibility = if (on) View.GONE else View.VISIBLE
        b.selBar.visibility = if (on) View.VISIBLE else View.GONE
        b.selCount.text = selected.size.toString()
        val live = liveSel(); val one = selected.size == 1 && live.size == 1
        b.btnSelReply.visibility = if (one) View.VISIBLE else View.GONE
        b.btnSelMore.visibility = if (one) View.VISIBLE else View.GONE
        b.btnSelCopy.visibility = if (live.any { it.type == Msg.TEXT }) View.VISIBLE else View.GONE
        b.btnSelStar.visibility = if (live.isNotEmpty()) View.VISIBLE else View.GONE
        b.btnSelFwd.visibility = if (live.isNotEmpty()) View.VISIBLE else View.GONE
        b.btnSelSave.visibility = if (live.any { it.media != null }) View.VISIBLE else View.GONE
        render()
    }

    private fun setupSelection() {
        b.btnSelClose.setOnClickListener { clearSel() }
        b.btnSelReply.setOnClickListener { liveSel().firstOrNull()?.let { startReply(it) }; clearSel() }
        b.btnSelStar.setOnClickListener {
            val ms = liveSel(); val target = !ms.all { it.starred }
            lifecycleScope.launch(Dispatchers.IO) { ms.filter { it.starred != target }.forEach { Repo.toggleStar(it.id) } }
            clearSel()
        }
        b.btnSelCopy.setOnClickListener {
            val t = liveSel().filter { it.type == Msg.TEXT }.joinToString("\n") { it.body }
            (getSystemService(CLIPBOARD_SERVICE) as ClipboardManager).setPrimaryClip(ClipData.newPlainText("pesan", t)); toast("Pesan disalin"); clearSel()
        }
        b.btnSelSave.setOnClickListener {
            val ms = liveSel().filter { it.media != null }
            lifecycleScope.launch(Dispatchers.IO) { val n = Save.saveAll(this@ChatActivity, ms); withContext(Dispatchers.Main) { toast(if (n > 0) "$n media disimpan ke perangkat (folder R,K,A CHAT)" else "Gagal menyimpan media") } }
            clearSel()
        }
        b.btnSelFwd.setOnClickListener { forwardDialog(liveSel()) }
        b.btnSelDel.setOnClickListener { deleteDialog(selMsgs()) }
        b.btnSelMore.setOnClickListener { v ->
            val m = liveSel().firstOrNull() ?: return@setOnClickListener
            val pm = PopupMenu(this, v)
            pm.menu.add(0, 1, 0, "Beri reaksi")
            if (m.outgoing && m.type == Msg.TEXT) pm.menu.add(0, 2, 1, "Edit")
            if (!m.outgoing && m.sender != BOT_ASISTEN) pm.menu.add(0, 4, 3, "Laporkan pesan")
            pm.menu.add(0, 3, 2, "Info pesan")
            pm.menu.add(0, 7, 3, "Simpan ke RKA Inbox")
            if (!m.deleted && m.once == 0) pm.menu.add(0, 8, 4, "Buka thread")
            if (m.type == Msg.TEXT && !m.deleted) pm.menu.add(0, 5, 5, "Terjemahkan")
            if (!m.deleted && m.once == 0) pm.menu.add(0, 6, 6, "Ingatkan saya")
            if (m.edited && !m.deleted && m.once == 0) pm.menu.add(0, 9, 7, "Riwayat edit")
            if (m.type == Msg.AUDIO && !m.deleted && m.once == 0) pm.menu.add(0, 10, 8, "Transkripsi audio")
            if (!m.deleted && m.once == 0) pm.menu.add(0, 11, 9, if (m.pinned) "Lepas sematan" else "Sematkan pesan")
            val album = try { val p = JSONObject(m.body); p.optString("k") == "album" || p.optString("k") == "file_bundle" } catch (_: Exception) { false }
            if (album && !m.deleted && m.outgoing) pm.menu.add(0, 12, 10, "Kelola album")
            pm.setOnMenuItemClickListener {
                when (it.itemId) { 1 -> reactionSheet(m); 2 -> { startEdit(m); clearSel() }; 3 -> showInfo(m); 4 -> { reportDialog(m.sender, m.id); clearSel() }
                    5 -> { Ext.translateMessage(this, m.body); clearSel() }
                    6 -> { Ext.remindSheet(this, (if (m.outgoing) "Pesan saya: " else (senderName(m.sender) + ": ")) + msgPreview(m)); clearSel() }
                    7 -> { saveMessageToInbox(m); clearSel() }
                    8 -> { showThread(m); clearSel() }
                    9 -> { showEditHistory(m); clearSel() }
                    10 -> { showAudioTranscript(m); clearSel() }
                    11 -> { toggleMessagePin(m); clearSel() }
                    12 -> { manageAlbum(m); clearSel() } }; true
            }
            pm.show()
        }
        onBackPressedDispatcher.addCallback(this, object : androidx.activity.OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                when {
                    selected.isNotEmpty() -> clearSel()
                    b.searchBar.visibility == View.VISIBLE -> closeSearch()
                    else -> { isEnabled = false; onBackPressedDispatcher.onBackPressed() }
                }
            }
        })
    }

    private fun saveMessageToInbox(message: Msg) {
        lifecycleScope.launch {
            try {
                Net.apiRequest("/api/personal-inbox", "POST", JSONObject()
                    .put("kind", "message").put("messageId", message.id)
                    .put("title", msgPreview(message).take(120)).put("collection", "Pesan tersimpan"))
                toast("Pesan disimpan ke RKA Inbox")
            } catch (error: Exception) { toast(error.message ?: "Gagal menyimpan pesan") }
        }
    }

    private fun showPersonalInbox() {
        lifecycleScope.launch {
            try {
                val result = Net.apiRequest("/api/personal-inbox")
                val items = result.optJSONArray("items") ?: org.json.JSONArray()
                val content = LinearLayout(this@ChatActivity).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(18), dp(8), dp(18), dp(8)) }
                val scroll = ScrollView(this@ChatActivity).apply { addView(content) }
                if (items.length() == 0) content.addView(TextView(this@ChatActivity).apply { text = "Inbox masih kosong. Simpan pesan dari menu pesan atau buat catatan pribadi."; textSize = 14f; setTextColor(getColor(R.color.ck_text2)); setPadding(0, dp(12), 0, dp(16)) })
                for (i in 0 until items.length()) {
                    val item = items.optJSONObject(i) ?: continue
                    val row = LinearLayout(this@ChatActivity).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(12), dp(10), dp(12), dp(10)); background = UiKit.round(getColor(R.color.ck_chip), 12, this@ChatActivity) }
                    row.addView(TextView(this@ChatActivity).apply { text = item.optString("title").ifBlank { item.optString("kind").uppercase() }; textSize = 14f; setTypeface(typeface, android.graphics.Typeface.BOLD); setTextColor(getColor(R.color.ck_text)) })
                    val body = item.optString("text").ifBlank { item.optJSONObject("message")?.optString("text").orEmpty() }
                    if (body.isNotBlank()) row.addView(TextView(this@ChatActivity).apply { text = body; textSize = 12.5f; setTextColor(getColor(R.color.ck_text2)); setPadding(0, dp(5), 0, dp(3)) })
                    row.addView(TextView(this@ChatActivity).apply { text = item.optString("collection", "Tersimpan") + if (item.optBoolean("done")) " · Selesai" else ""; textSize = 10.5f; setTextColor(getColor(R.color.ck_text2)) })
                    row.setOnLongClickListener { MaterialAlertDialogBuilder(this@ChatActivity).setItems(arrayOf(if (item.optBoolean("done")) "Tandai belum selesai" else "Tandai selesai", "Hapus dari Inbox")) { _, choice -> lifecycleScope.launch { try { if (choice == 0) Net.apiRequest("/api/personal-inbox/${item.optString("id")}", "PATCH", JSONObject().put("done", !item.optBoolean("done"))) else Net.apiRequest("/api/personal-inbox/${item.optString("id")}", "DELETE"); showPersonalInbox() } catch (error: Exception) { toast(error.message ?: "Tindakan gagal") } } }.show(); true }
                    content.addView(row, LinearLayout.LayoutParams(-1, -2).apply { bottomMargin = dp(8) })
                }
                MaterialAlertDialogBuilder(this@ChatActivity).setTitle("RKA Inbox").setView(scroll)
                    .setPositiveButton("＋ Catatan baru") { _, _ ->
                        val input = EditText(this@ChatActivity).apply { hint = "Tulis catatan pribadi"; minLines = 3; maxLines = 6 }
                        MaterialAlertDialogBuilder(this@ChatActivity).setTitle("Catatan Inbox").setView(input)
                            .setPositiveButton("Simpan") { _, _ -> lifecycleScope.launch { try { Net.apiRequest("/api/personal-inbox", "POST", JSONObject().put("kind", "note").put("title", "Catatan").put("text", input.text.toString()).put("collection", "Catatan")); showPersonalInbox() } catch (error: Exception) { toast(error.message ?: "Catatan gagal disimpan") } } }
                            .setNegativeButton("Batal", null).show()
                    }.setNegativeButton("Tutup", null).show()
            } catch (error: Exception) { toast(error.message ?: "RKA Inbox tidak dapat dimuat") }
        }
    }

    private fun showThread(message: Msg) {
        lifecycleScope.launch {
            try {
                val result = Net.apiRequest("/api/messages/${java.net.URLEncoder.encode(message.id, "UTF-8")}/thread")
                val layout = LinearLayout(this@ChatActivity).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(16), dp(8), dp(16), dp(8)) }
                val scroller = ScrollView(this@ChatActivity).apply { addView(layout) }
                layout.addView(TextView(this@ChatActivity).apply { text = msgPreview(message); textSize = 14f; setTypeface(typeface, android.graphics.Typeface.BOLD); setTextColor(getColor(R.color.ck_text)); setPadding(0, 0, 0, dp(10)) })
                val replies = result.optJSONArray("replies") ?: org.json.JSONArray()
                for (i in 0 until replies.length()) {
                    val reply = replies.optJSONObject(i) ?: continue
                    layout.addView(TextView(this@ChatActivity).apply { text = "${reply.optString("senderName")}: ${reply.optString("text")}"; textSize = 13f; setTextColor(getColor(R.color.ck_text)); setPadding(dp(9), dp(8), dp(9), dp(8)); background = UiKit.round(getColor(R.color.ck_chip), 10, this@ChatActivity) }, LinearLayout.LayoutParams(-1, -2).apply { bottomMargin = dp(6) })
                }
                val input = EditText(this@ChatActivity).apply { hint = "Balas thread…"; maxLines = 3 }
                val box = LinearLayout(this@ChatActivity).apply { orientation = LinearLayout.VERTICAL; addView(scroller, LinearLayout.LayoutParams(-1, dp(300))); addView(input, LinearLayout.LayoutParams(-1, -2)) }
                MaterialAlertDialogBuilder(this@ChatActivity).setTitle("Thread · ${replies.length()} balasan").setView(box)
                    .setPositiveButton("Kirim balasan") { _, _ -> val text = input.text.toString().trim(); if (text.isNotEmpty()) lifecycleScope.launch { try { Net.apiRequest("/api/messages/${java.net.URLEncoder.encode(message.id, "UTF-8")}/thread", "POST", JSONObject().put("text", text)); toast("Balasan thread dikirim") } catch (error: Exception) { toast(error.message ?: "Balasan gagal dikirim") } } }
                    .setNegativeButton("Tutup", null).show()
            } catch (error: Exception) { toast(error.message ?: "Thread tidak tersedia") }
        }
    }

    private fun reportDialog(uid: String, mid: String?) {
        val labels = arrayOf("Penipuan", "Akun palsu", "Menyamar sebagai orang lain", "Spam", "Pelecehan", "Tautan mencurigakan", "Konten ilegal", "Lainnya")
        val categories = arrayOf("scam", "fake", "impersonation", "spam", "harassment", "suspicious_link", "illegal_content", "other")
        MaterialAlertDialogBuilder(this).setTitle("Pilih kategori laporan").setItems(labels) { _, i -> Net.reportUser(uid, mid, categories[i], labels[i]) }.setNegativeButton("Batal", null).show()
    }

    private fun showMentionPreview(user: JSONObject) {
        val uid = user.optString("id")
        if (uid.isBlank() || uid == Prefs.myId) return
        val details = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(22), dp(10), dp(22), dp(4)) }
        details.addView(TextView(this).apply { text = user.optString("name", "Pengguna"); textSize = 20f; setTypeface(typeface, android.graphics.Typeface.BOLD); setTextColor(getColor(R.color.ck_text)) })
        details.addView(TextView(this).apply { text = "@${user.optString("username").ifBlank { "-" }}"; textSize = 14f; setTextColor(getColor(R.color.ck_text2)); setPadding(0, dp(4), 0, dp(2)) })
        details.addView(TextView(this).apply { text = user.optString("about").ifBlank { "Belum ada bio" }; textSize = 14f; setTextColor(getColor(R.color.ck_text)); setPadding(0, dp(6), 0, dp(6)) })
        details.addView(TextView(this).apply { text = "ID: $uid"; textSize = 12f; setTextColor(getColor(R.color.ck_text2)); setTextIsSelectable(true) })
        val tags = user.optJSONArray("tags")
        if (tags != null && tags.length() > 0) details.addView(TextView(this).apply { text = (0 until tags.length()).joinToString(" · ") { tags.optString(it).uppercase() }; textSize = 12f; setTextColor(getColor(R.color.ck_text2)); setPadding(0, dp(8), 0, 0) })
        MaterialAlertDialogBuilder(this).setTitle("Pratinjau profil").setView(details)
            .setPositiveButton("Tambah kontak & chat") { _, _ ->
                Net.lookup(uid)
                lifecycleScope.launch { repeat(20) { if (Repo.contact(uid) != null) { ChatActivity.open(this@ChatActivity, uid); return@launch }; delay(150) }; toast("Profil ditemukan, tetapi kontak belum tersimpan. Coba lagi.") }
            }
            .setNeutralButton("Salin ID") { _, _ -> (getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager).setPrimaryClip(ClipData.newPlainText("R,K,A CHAT user ID", uid)); toast("ID disalin") }
            .setNegativeButton("Tutup", null).show()
    }

    private fun reactionSheet(m: Msg) {
        val dlg = BottomSheetDialog(this)
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(18), dp(18), dp(18), dp(28))
        }
        root.addView(TextView(this).apply {
            text = "Reaksi pesan"
            textSize = 18f
            setTypeface(typeface, android.graphics.Typeface.BOLD)
            setTextColor(getColor(R.color.ck_text))
        })
        root.addView(TextView(this).apply {
            text = "Pilih reaksi cepat atau buka emoji keyboard untuk memakai emoji apa pun."
            textSize = 13f
            setTextColor(getColor(R.color.ck_text2))
            setPadding(0, dp(5), 0, dp(12))
        })
        val row = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER }
        for (k in Reactions.keys) row.addView(android.widget.ImageView(this).apply {
            setImageDrawable(Reactions.drawable(this@ChatActivity, k, dp(28)))
            setPadding(dp(8), dp(8), dp(8), dp(8))
            val tv = android.util.TypedValue(); theme.resolveAttribute(android.R.attr.selectableItemBackgroundBorderless, tv, true); setBackgroundResource(tv.resourceId)
            contentDescription = k
            setOnClickListener { dlg.dismiss(); Chat.react(m, k); clearSel() }
        }, LinearLayout.LayoutParams(0, dp(50), 1f))
        root.addView(row)
        val label = TextView(this).apply { text = "Emoji dari keyboard"; textSize = 13f; setTextColor(getColor(R.color.ck_text2)); setPadding(0, dp(12), 0, dp(6)) }
        root.addView(label)
        val input = EditText(this).apply {
            hint = "Pilih emoji…"
            textSize = 22f
            singleLine = true
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_NORMAL
            imeOptions = EditorInfo.IME_ACTION_DONE
            setPadding(dp(14), dp(10), dp(14), dp(10))
            background = android.graphics.drawable.GradientDrawable().apply { cornerRadius = dp(14).toFloat(); setColor(getColor(R.color.ck_surface)); setStroke(dp(1), getColor(R.color.ck_divider)) }
        }
        root.addView(input, LinearLayout.LayoutParams(-1, dp(54)))
        val submit = com.google.android.material.button.MaterialButton(this).apply { text = "Kirim reaksi"; isEnabled = false }
        root.addView(submit, LinearLayout.LayoutParams(-1, dp(48)).apply { topMargin = dp(12) })
        fun submitEmoji() {
            val emoji = input.text?.toString()?.trim().orEmpty().take(16)
            val hasEmoji = emoji.codePoints().anyMatch { cp ->
                cp in 0x1F000..0x1FAFF || cp in 0x2600..0x27BF || cp in 0x1F1E6..0x1F1FF || cp == 0xFE0F || cp == 0x200D || cp in 0x20E3..0x20E3
            }
            if (!hasEmoji) { toast("Pilih setidaknya satu emoji dari keyboard"); return }
            dlg.dismiss(); Chat.react(m, emoji); clearSel()
        }
        input.addTextChangedListener { submit.isEnabled = it?.isNotBlank() == true }
        input.setOnEditorActionListener { _, actionId, _ -> if (actionId == EditorInfo.IME_ACTION_DONE) { submitEmoji(); true } else false }
        submit.setOnClickListener { submitEmoji() }
        dlg.setContentView(root)
        dlg.setOnShowListener { input.requestFocus(); input.post { (getSystemService(Context.INPUT_METHOD_SERVICE) as android.view.inputmethod.InputMethodManager).showSoftInput(input, android.view.inputmethod.InputMethodManager.SHOW_IMPLICIT) } }
        dlg.show()
    }

    private fun showAttachSheet() {
        val media = listOf(
            Triple(R.drawable.ic_image, "Galeri / Album") { pickMediaAlbum.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageAndVideo)) },
            Triple(R.drawable.ic_file, "Dokumen") { pickDoc.launch(arrayOf("*/*")) },
            Triple(R.drawable.ic_star, "Stiker") { Stickers.showSheet(this, chatId, null) { pickSticker.launch("image/*") } }
        )
        val sections = ArrayList<Pair<String, List<Triple<Int, String, () -> Unit>>>>()
        sections += "Media" to media
        sections += "Lokasi" to listOf(
            Triple(R.drawable.ic_pin, "Lokasi saat ini") { requestLocationShare() },
            Triple(R.drawable.ic_pin, "Live location") { requestLiveLocationShare() }
        )
        if (contact?.botLike != true) {
            sections += "Interaksi" to listOf(
                Triple(R.drawable.ic_poll, "Polling") { Rich.createPoll(this, chatId) },
                Triple(R.drawable.ic_tasks, "Tugas") { Rich.createTasks(this, chatId) },
                Triple(R.drawable.ic_event, "Event") { Rich.createEvent(this, chatId) },
                Triple(R.drawable.ic_file, "Formulir") { Rich.createForm(this, chatId) },
                Triple(R.drawable.ic_sparkle, "Kartu aksi") { Rich.createRichCard(this, chatId) },
                Triple(R.drawable.ic_poll, "Kuis") { Rich.createQuiz(this, chatId) },
                Triple(R.drawable.ic_tasks, "Survei") { Rich.createSurvey(this, chatId) },
                Triple(R.drawable.ic_star, "Katalog") { Rich.createCatalog(this, chatId) },
                Triple(R.drawable.ic_star, "Feedback") { Rich.createFeedback(this, chatId) }
            )
            sections += "Produktivitas" to listOf(
                Triple(R.drawable.ic_event, "Pengingat") { Rich.createReminder(this, chatId) },
                Triple(R.drawable.ic_event, "Jadwalkan") { if (b.input.text.isNullOrBlank()) toast("Ketik pesannya dulu, lalu pilih Jadwalkan") else scheduleCurrent() },
                Triple(R.drawable.ic_timer, "Pesan hilang") { Ext.timerSheet(this, chatId) },
                Triple(R.drawable.ic_chat, "Balasan cepat") { ShopTools.quickReplies(this) { t -> b.input.setText(t); b.input.setSelection(t.length) } },
                Triple(R.drawable.ic_star, "RKA Inbox") { showPersonalInbox() }
            )
            sections += "Alat pesan" to listOf(
                Triple(R.drawable.ic_file, "Blok kode") { Rich.createRichUtility(this, chatId, "code_block") },
                Triple(R.drawable.ic_file, "Tabel") { Rich.createRichUtility(this, chatId, "table") },
                Triple(R.drawable.ic_event, "Peta") { Rich.createRichUtility(this, chatId, "map") },
                Triple(R.drawable.ic_sparkle, "Teks kaya") { Rich.createRichUtility(this, chatId, "rich_text") },
                Triple(R.drawable.ic_link, "Pratinjau tautan") { Rich.createRichUtility(this, chatId, "link_preview") },
                Triple(R.drawable.ic_sparkle, "Asisten AI") { Ext.showAssistant(this, chatId, b.input.text.toString()) { t -> b.input.setText(t); b.input.setSelection(t.length) } }
            )
        }
        UiKit.attachSections(this, "Lampiran & fitur", sections, if (canOnce) "Mode 1× tetap tersedia dari kontrol sekali lihat pada kolom pesan." else null)
    }

    private fun openMedia(m: Msg) {
        var path = m.media
        if (path == null && m.type != Msg.TEXT && m.once != 2) {
            toast("Mengunduh media…")
            lifecycleScope.launch {
                val fetched = withContext(Dispatchers.IO) { Net.fetchMedia(m.id, Net.extFor(m.type, m.body)) }
                if (fetched == null) toast("Media gagal diunduh. Periksa koneksi lalu coba lagi.")
                else { Repo.replaceMediaPath(m.id, fetched); openMedia(Repo.msg(m.id) ?: m.copy(media = fetched)) }
            }
            return
        }
        if (m.once == 1 && !m.outgoing) {
            if (path == null) { toast("Media tidak tersedia"); return }
            startActivity(Intent(this, ViewerActivity::class.java).putExtra("path", path).putExtra("type", m.type).putExtra("mid", m.id).putExtra("once", true).putExtra("dur", m.dur))
            return
        }
        if (path == null) { toast("Berkas tidak tersedia"); return }
        if (m.type == Msg.FILE) openFile(this, path, m.body)
        else startActivity(Intent(this, ViewerActivity::class.java).putExtra("path", path).putExtra("type", m.type).putExtra("mid", m.id).putExtra("dur", m.dur))
    }

    private fun startReply(m: Msg) {
        editing = null; replyTo = m
        b.replyBar.visibility = View.VISIBLE; b.replyName.text = "Membalas " + senderName(m.sender); b.replyText.text = msgPreview(m)
        b.input.requestFocus()
        scheduleDraftSync(b.input.text?.toString().orEmpty())
        (getSystemService(INPUT_METHOD_SERVICE) as android.view.inputmethod.InputMethodManager).showSoftInput(b.input, 0)
    }

    private fun startEdit(m: Msg) {
        replyTo = null; editing = m
        b.replyBar.visibility = View.VISIBLE; b.replyName.text = "Edit pesan"; b.replyText.text = m.body
        b.input.setText(m.body); b.input.setSelection(m.body.length); b.input.requestFocus()
    }

    private fun forwardDialog(list: List<Msg>) {
        val targets = Repo.allContacts().sortedBy { it.name.lowercase() }
        val checked = BooleanArray(targets.size)
        MaterialAlertDialogBuilder(this).setTitle("Teruskan ${list.size} pesan ke…")
            .setMultiChoiceItems(targets.map { it.name }.toTypedArray(), checked) { _, i, c -> checked[i] = c }
            .setPositiveButton("Lanjut") { _, _ ->
                val sel = targets.filterIndexed { i, _ -> checked[i] }.map { it.id }
                if (sel.isNotEmpty()) {
                    androidx.appcompat.app.AlertDialog.Builder(this).setTitle("Privasi penerusan")
                        .setItems(arrayOf("Teruskan dengan atribusi asal", "Kirim sebagai salinan tanpa label diteruskan")) { _, mode ->
                            val privacy = if (mode == 0) "attributed" else "copy"
                            val includeCaption = androidx.appcompat.app.AlertDialog.Builder(this).setTitle("Sertakan teks/caption?")
                                .setMessage("Pilih apakah teks asli ikut diteruskan bersama media.")
                                .setNegativeButton("Tanpa teks") { _, _ -> list.sortedBy { it.ts }.forEach { Chat.forward(it, sel, privacy, false) }; toast("Dikirim sebagai $privacy") ; clearSel() }
                                .setPositiveButton("Sertakan") { _, _ -> list.sortedBy { it.ts }.forEach { Chat.forward(it, sel, privacy, true) }; toast("Dikirim sebagai $privacy"); clearSel() }.create()
                            includeCaption.show()
                        }.setNegativeButton("Batal", null).show()
                } else clearSel()
            }.setNegativeButton("Batal", null).show()
    }

    private fun showEditHistory(m: Msg) {
        lifecycleScope.launch {
            try {
                val result = Net.apiRequest("/messages/${m.id}/history")
                val rows = result.optJSONArray("revisions") ?: org.json.JSONArray()
                val text = buildString {
                    for (i in 0 until rows.length()) { val row = rows.getJSONObject(i); append("#").append(row.optInt("revision")).append(" · ").append(row.optString("editedAt")).append("\n").append(row.optString("text")).append("\n\n") }
                    append("Versi saat ini:\n").append(result.optJSONObject("current")?.optString("text").orEmpty())
                }
                androidx.appcompat.app.AlertDialog.Builder(this@ChatActivity).setTitle("Riwayat revisi pesan").setMessage(text.ifBlank { "Belum ada riwayat." }).setPositiveButton("Tutup", null).show()
            } catch (e: Exception) { toast(e.message ?: "Riwayat pesan tidak tersedia.") }
        }
    }

    private fun showAudioTranscript(m: Msg) {
        lifecycleScope.launch {
            try {
                val result = if (m.outgoing) try { Net.apiRequest("/messages/${m.id}/transcribe", "POST", JSONObject()) } catch (_: Exception) { Net.apiRequest("/messages/${m.id}/transcript") }
                    else Net.apiRequest("/messages/${m.id}/transcript")
                val transcript = result.optJSONObject("transcript")?.optString("text").orEmpty()
                if (transcript.isBlank()) { toast("Transkrip belum tersedia atau provider belum dikonfigurasi."); return@launch }
                androidx.appcompat.app.AlertDialog.Builder(this@ChatActivity).setTitle("Transkrip audio").setMessage(transcript).setPositiveButton("Tutup", null).show()
            } catch (e: Exception) { toast(e.message ?: "Transkripsi tidak tersedia.") }
        }
    }

    private fun toggleMessagePin(m: Msg) {
        lifecycleScope.launch {
            try { Net.apiRequest("/messages/${m.id}/pin", if (m.pinned) "DELETE" else "POST", JSONObject()); toast(if (m.pinned) "Sematan dilepas." else "Pesan disematkan.") }
            catch (e: Exception) { toast(e.message ?: "Tidak dapat mengubah sematan.") }
        }
    }

    private fun manageAlbum(m: Msg) {
        lifecycleScope.launch {
            try {
                val album = Net.apiRequest("/messages/${m.id}/album").optJSONObject("album") ?: return@launch
                val items = album.optJSONArray("items") ?: org.json.JSONArray()
                val ids = (0 until items.length()).mapNotNull { items.optJSONObject(it)?.optString("mediaId")?.takeIf { it.isNotBlank() } }
                if (ids.isEmpty()) { toast("Album kosong."); return@launch }
                val field = android.widget.EditText(this@ChatActivity).apply { setText(ids.joinToString(",")); hint = "Media ID, pisahkan dengan koma" }
                androidx.appcompat.app.AlertDialog.Builder(this@ChatActivity).setTitle("Kelola album")
                    .setMessage("Hapus item dari album dengan menghapus ID-nya. Gunakan hanya ID media asli milikmu.")
                    .setView(field).setPositiveButton("Simpan") { _, _ ->
                        val next = field.text.toString().split(',').map { it.trim() }.filter { it.isNotBlank() }.distinct().take(10)
                        lifecycleScope.launch { try { Net.apiRequest("/messages/${m.id}/album", "PATCH", JSONObject().put("mediaIds", org.json.JSONArray(next))); toast("Album diperbarui.") } catch (e: Exception) { toast(e.message ?: "Album gagal diperbarui.") } }
                    }.setNegativeButton("Batal", null).show()
            } catch (e: Exception) { toast(e.message ?: "Album tidak tersedia.") }
        }
    }

    private fun deleteDialog(list: List<Msg>) {
        val opts = ArrayList<Pair<String, () -> Unit>>()
        opts.add("Hapus untuk saya" to { list.forEach { Chat.deleteForMe(it) } })
        if (list.all { it.outgoing && !it.deleted }) opts.add("Hapus untuk semua orang" to { list.forEach { Chat.deleteForAll(it) } })
        MaterialAlertDialogBuilder(this).setTitle("Hapus ${list.size} pesan?").setItems(opts.map { it.first }.toTypedArray()) { _, i -> opts[i].second(); clearSel() }
            .setNegativeButton("Batal", null).show()
    }

    private fun showInfo(m: Msg) {
        fun t(ts: Long) = if (ts == 0L) "—" else SimpleDateFormat("d MMM yyyy HH:mm:ss", Locale("id", "ID")).format(Date(ts))
        val s = if (m.outgoing) "Dikirim: ${t(m.ts)}\nDiterima: ${t(if (m.status >= 2) m.deliverTs else 0)}\nDibaca: ${t(if (m.status >= 3) m.readTs else 0)}\n\nStatus: " +
            listOf("Menunggu (belum terkirim)", "Terkirim", "Diterima", "Dibaca")[m.status.coerceIn(0, 3)]
        else "Dari: ${senderName(m.sender)}\nDiterima: ${t(m.deliverTs.takeIf { it > 0 } ?: m.ts)}\nDikirim pengirim: ${t(m.ts)}"
        MaterialAlertDialogBuilder(this).setTitle("Info pesan").setMessage(s).setPositiveButton("OK", null).show()
    }

    // ---------- menu & info ----------
    private fun showMenu(anchor: View) {
        val c = contact ?: return
        val pm = PopupMenu(this, anchor)
        pm.menu.add(0, 1, 0, if (c.isGroup) "Info grup" else "Info kontak")
        pm.menu.add(0, 2, 1, "Cari dalam obrolan")
        pm.menu.add(0, 17, 2, "Pesan disematkan")
        pm.menu.add(0, 16, 3, "Pencarian lanjutan")
        pm.menu.add(0, 6, 3, "Asisten AI")
        pm.menu.add(0, 11, 3, "Bagikan lokasi")
        if (c.isGroup) { pm.menu.add(0, 13, 4, "Panggilan grup suara"); pm.menu.add(0, 14, 5, "Panggilan grup video") }
        pm.menu.add(0, 12, 4, if (LiveLocationService.isActiveFor(chatId)) "Hentikan lokasi langsung" else "Bagikan lokasi langsung")
        pm.menu.add(0, 3, 5, "Wallpaper")
        pm.menu.add(0, 4, 4, if (c.muted) "Aktifkan notifikasi" else "Bisukan notifikasi")
        if (!c.botLike) {
            val tm = Prefs.timerOf(c.id)
            pm.menu.add(0, 7, 5, "Pesan hilang" + if (tm > 0) " (${Ext.timerLabel(tm)})" else "")
            pm.menu.add(0, 8, 6, "Pesan terjadwal")
        }
        if (c.shop) pm.menu.add(0, 10, 1, "Lihat toko")
        pm.menu.add(0, 9, 7, if (Lock.isChatLocked(c.id)) "Buka kunci obrolan" else "Kunci obrolan")
        pm.menu.add(0, 5, 8, "Bersihkan obrolan")
        pm.menu.add(0, 15, 9, "Tema bersama")
        pm.setOnMenuItemClickListener {
            when (it.itemId) {
                1 -> showContactInfo(); 2 -> openSearch(); 16 -> showAdvancedSearch(); 17 -> showPinnedMessages(); 11 -> requestLocationShare()
                13 -> GroupCallActivity.open(this, chatId, false)
                14 -> GroupCallActivity.open(this, chatId, true)
                12 -> if (LiveLocationService.isActiveFor(chatId)) LiveLocationService.stop(this) else requestLiveLocationShare()
                6 -> Ext.showAssistant(this, chatId, b.input.text.toString()) { t -> b.input.setText(t); b.input.setSelection(t.length) }
                7 -> Ext.timerSheet(this, chatId)
                8 -> Ext.showScheduled(this)
                9 -> toggleChatLock()
                10 -> ShopTools.view(this, c.id)
                3 -> showWallpaperChooser()
                4 -> lifecycleScope.launch(Dispatchers.IO) { Repo.setFlag(c.id, "muted", !c.muted) }
                5 -> MaterialAlertDialogBuilder(this).setMessage("Hapus semua pesan di obrolan ini?").setPositiveButton("Bersihkan") { _, _ ->
                    lifecycleScope.launch(Dispatchers.IO) { Repo.clearChat(chatId) } }.setNegativeButton("Batal", null).show()
                15 -> showSharedThemeChooser()
            }; true
        }
        pm.show()
    }

    private fun showPinnedMessages() {
        lifecycleScope.launch {
            try {
                val result = Net.apiRequest("/conversations/${java.net.URLEncoder.encode(chatId, "UTF-8")}/pins")
                val rows = result.optJSONArray("messages") ?: org.json.JSONArray()
                if (rows.length() == 0) { toast("Belum ada pesan yang disematkan."); return@launch }
                val ids = ArrayList<String>()
                val labels = ArrayList<String>()
                for (i in 0 until rows.length()) {
                    val item = rows.optJSONObject(i) ?: continue
                    val id = item.optString("id")
                    if (id.isBlank()) continue
                    ids.add(id)
                    val text = item.optString("text").ifBlank { item.optString("messageType").ifBlank { "Lampiran" } }
                    labels.add("${item.optString("senderName", "Pesan")} · ${text.take(90)}")
                }
                if (ids.isEmpty()) { toast("Belum ada pesan yang disematkan."); return@launch }
                MaterialAlertDialogBuilder(this@ChatActivity).setTitle("Pesan disematkan · ${ids.size}")
                    .setItems(labels.toTypedArray()) { _, index ->
                        val position = adapter.currentList.indexOfFirst { it is Item.M && it.m.id == ids[index] }
                        if (position >= 0) b.rv.smoothScrollToPosition(position) else toast("Pesan tidak ada di halaman chat yang sedang dimuat.")
                    }.setNegativeButton("Tutup", null).show()
            } catch (e: Exception) { toast(e.message ?: "Daftar sematan tidak tersedia.") }
        }
    }

    private fun showSharedThemeChooser() {
        val themes = listOf("default", "ocean", "midnight", "forest", "rose", "lavender")
        val labels = arrayOf("Default", "Ocean", "Midnight", "Forest", "Rose", "Lavender")
        MaterialAlertDialogBuilder(this).setTitle("Tema bersama").setItems(labels) { _, index ->
            val theme = themes[index]
            lifecycleScope.launch {
                try {
                    Net.apiRequest("/conversations/${java.net.URLEncoder.encode(chatId, "UTF-8")}/settings", "PATCH", JSONObject().put("theme", theme))
                    applySharedTheme(theme)
                    toast("Tema bersama diperbarui")
                } catch (error: Exception) { toast(error.message ?: "Tema gagal diperbarui") }
            }
        }.setNegativeButton("Batal", null).show()
    }

    private fun applySharedTheme(theme: String) {
        val colors = when (theme) {
            "ocean" -> intArrayOf(0xFF0D2637.toInt(), 0xFF16465A.toInt())
            "midnight" -> intArrayOf(0xFF10131E.toInt(), 0xFF252A3B.toInt())
            "forest" -> intArrayOf(0xFF11261E.toInt(), 0xFF204B37.toInt())
            "rose" -> intArrayOf(0xFF2B1B29.toInt(), 0xFF57334A.toInt())
            "lavender" -> intArrayOf(0xFF211E37.toInt(), 0xFF443B69.toInt())
            else -> null
        }
        b.root.background = if (colors == null) Palette.wallDrawable(this, isNight()) else android.graphics.drawable.GradientDrawable(android.graphics.drawable.GradientDrawable.Orientation.TL_BR, colors)
    }

    private fun showWallpaperChooser() {
        val entries = ArrayList<String>()
        entries.add("Pilih gambar dari galeri…")
        if (WallpaperStore.hasCustom()) entries.add("Hapus gambar kustom")
        entries.addAll(Palette.wallNames.toList())
        MaterialAlertDialogBuilder(this).setTitle("Wallpaper obrolan").setItems(entries.toTypedArray()) { d, which ->
            val label = entries[which]
            when {
                label.startsWith("Pilih gambar") -> wallpaperPicker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly))
                label == "Hapus gambar kustom" -> { WallpaperStore.clear(); b.root.background = Palette.wallDrawable(this, isNight()) }
                else -> { Prefs.wallpaper = Palette.wallNames.indexOf(label).coerceAtLeast(0); WallpaperStore.clear(); b.root.background = Palette.wallDrawable(this, isNight()) }
            }
            d.dismiss()
        }.show()
    }

    private fun toggleChatLock() {
        if (!Lock.deviceSecure(this)) { toast("Atur dulu kunci layar di pengaturan perangkat untuk memakai obrolan terkunci"); return }
        val locked = Lock.isChatLocked(chatId)
        requestAuth(if (locked) "Buka kunci obrolan" else "Kunci obrolan ini") {
            Prefs.lockedChats = if (locked) Prefs.lockedChats - chatId else Prefs.lockedChats + chatId
            if (!locked) { toast("Obrolan dikunci dan disembunyikan dari daftar. Buka lewat Setelan, Privasi dan keamanan."); finish() } else { toast("Kunci obrolan dibuka"); Repo.notifyChange() }
        }
    }

    private fun requestLocationShare() {
        MaterialAlertDialogBuilder(this)
            .setTitle("Bagikan lokasi sekali")
            .setMessage("R,K,A CHAT akan meminta izin lokasi dan mengirim koordinat terkini ke percakapan ini. Lokasi tidak dibagikan terus-menerus.")
            .setNegativeButton("Batal", null)
            .setPositiveButton("Lanjutkan") { _, _ ->
                val fine = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
                val coarse = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
                if (fine || coarse) shareLocationNow()
                else askLocation.launch(arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION))
            }.show()
    }

    @Suppress("MissingPermission")
    private fun requestLiveLocationShare() {
        MaterialAlertDialogBuilder(this)
            .setTitle("Bagikan lokasi langsung")
            .setMessage("Lokasi perangkat akan diperbarui selama durasi yang kamu pilih. Anggota percakapan dapat melihat lokasi sampai kamu menghentikannya atau waktunya berakhir.")
            .setNegativeButton("Batal", null)
            .setPositiveButton("Lanjutkan") { _, _ ->
                val fine = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
                val coarse = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
                if (fine || coarse) chooseLiveLocationDuration() else {
                    pendingLiveLocation = true
                    askLocation.launch(arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION))
                }
            }.show()
    }

    private fun chooseLiveLocationDuration() {
        val labels = arrayOf("15 menit", "1 jam", "8 jam")
        val minutes = intArrayOf(15, 60, 480)
        MaterialAlertDialogBuilder(this).setTitle("Durasi berbagi lokasi")
            .setItems(labels) { _, which ->
                try { LiveLocationService.start(this, chatId, contact?.isGroup == true, minutes[which]) }
                catch (_: Exception) { toast("Layanan lokasi tidak dapat dimulai. Periksa izin lokasi dan coba lagi.") }
            }
            .setNegativeButton("Batal", null).show()
    }

    private fun shareLocationNow() {
        val manager = getSystemService(Context.LOCATION_SERVICE) as android.location.LocationManager
        val provider = when {
            manager.isProviderEnabled(android.location.LocationManager.GPS_PROVIDER) -> android.location.LocationManager.GPS_PROVIDER
            manager.isProviderEnabled(android.location.LocationManager.NETWORK_PROVIDER) -> android.location.LocationManager.NETWORK_PROVIDER
            else -> null
        }
        if (provider == null) { toast("Aktifkan lokasi perangkat lalu coba lagi"); return }
        fun sendLocation(location: android.location.Location?) {
            if (location == null) { toast("Lokasi belum tersedia. Coba lagi di area dengan sinyal lebih baik."); return }
            val url = "https://maps.google.com/?q=${location.latitude},${location.longitude}"
            Chat.sendText(chatId, "📍 Lokasi saya • akurasi ±${location.accuracy.toInt()} m\n$url", null)
            toast("Lokasi dibagikan ke percakapan ini")
        }
        try {
            if (Build.VERSION.SDK_INT >= 30) manager.getCurrentLocation(provider, null, mainExecutor) { sendLocation(it) }
            else manager.requestSingleUpdate(provider, object : android.location.LocationListener {
                override fun onLocationChanged(location: android.location.Location) = sendLocation(location)
                @Deprecated("Deprecated by Android") override fun onStatusChanged(provider: String?, status: Int, extras: android.os.Bundle?) {}
                override fun onProviderEnabled(provider: String) {}
                override fun onProviderDisabled(provider: String) { toast("Penyedia lokasi dinonaktifkan") }
            }, Looper.getMainLooper())
        } catch (_: SecurityException) { toast("Izin lokasi tidak tersedia") }
        catch (_: Exception) { toast("Gagal mengambil lokasi perangkat") }
    }

    private fun showContactInfo() {
        val c = contact ?: return
        val av = AvatarView(this).apply { layoutParams = LinearLayout.LayoutParams(dp(96), dp(96)).apply { gravity = Gravity.CENTER_HORIZONTAL } }
        av.bindContact(c)
        val info = TextView(this).apply {
            gravity = Gravity.CENTER; setPadding(0, dp(12), 0, 0); textSize = 15f; setTextColor(getColor(R.color.ck_text))
            text = c.name + "\n" + (if (c.isGroup) "Anggota: " + (c.members.mapNotNull { Repo.contact(it)?.name } + "Anda").joinToString(", ")
            else c.about + "\n" + (if (Repo.isOnline(c)) "online" else fmtSeen(c.lastSeen)) + (if (c.isBot) "" else "\nID: ${c.id}"))
        }
        val box = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(24), dp(20), dp(24), 0); addView(av); addView(info) }
        MaterialAlertDialogBuilder(this).setView(box).setPositiveButton("Tutup", null).show()
    }

    // ---------- pemutar suara (MediaHub: tetap berjalan saat keluar dari chat) ----------
    private fun togglePlay(m: Msg) {
        val existing = m.media
        if (existing == null) {
            toast("Mengunduh audio…")
            lifecycleScope.launch {
                val path = withContext(Dispatchers.IO) { Net.fetchMedia(m.id, Net.extFor(m.type, m.body)) }
                if (path == null) toast("Audio gagal diunduh. Coba lagi saat koneksi tersedia.")
                else { Repo.replaceMediaPath(m.id, path); togglePlay(Repo.msg(m.id) ?: m.copy(media = path)) }
            }
            return
        }
        val who = Repo.contact(chatId)?.name ?: "R,K,A CHAT"
        if (!MediaHub.play(this, m.id, existing, "$who  •  Audio", chatId, false)) toast("Tidak bisa memutar audio")
    }

    private fun notifyPlay(id: String) {
        val idx = adapter.currentList.indexOfFirst { it is Item.M && it.m.id == id }
        if (idx >= 0) adapter.notifyItemChanged(idx, "p")
    }

    private fun syncPlayState(n: Now?) {
        val old = adapter.playingId
        val id = n?.takeIf { !it.video && it.playing }?.id
        adapter.playingId = id; adapter.progress = if (n != null && id != null) (n.pos * 1000L / n.dur.coerceAtLeast(1)).toInt() else 0
        if (old != null && old != id) notifyPlay(old)
        if (id != null) notifyPlay(id)
    }
}
