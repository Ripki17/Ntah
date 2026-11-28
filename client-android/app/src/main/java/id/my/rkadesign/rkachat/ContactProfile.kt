package id.my.rkadesign.rkachat

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.content.res.ColorStateList
import android.graphics.Matrix
import android.graphics.PointF
import android.graphics.drawable.Drawable
import android.os.Bundle
import android.util.AttributeSet
import android.view.GestureDetector
import android.view.Gravity
import android.view.MotionEvent
import android.view.ScaleGestureDetector
import android.view.View
import android.widget.FrameLayout
import android.widget.HorizontalScrollView
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import androidx.appcompat.widget.AppCompatImageView
import androidx.core.content.ContextCompat
import androidx.core.content.pm.ShortcutInfoCompat
import androidx.core.content.pm.ShortcutManagerCompat
import androidx.core.graphics.drawable.IconCompat
import androidx.core.graphics.ColorUtils
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.repeatOnLifecycle
import id.my.rkadesign.rkachat.databinding.ActivityContactBinding
import id.my.rkadesign.rkachat.databinding.ItemSettingBinding
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/** ImageView dengan cubit-untuk-zoom, geser, dan ketuk dua kali. */
class ZoomImageView @JvmOverloads constructor(c: Context, a: AttributeSet? = null) : AppCompatImageView(c, a) {
    private val m = Matrix()
    private val v = FloatArray(9)
    private var base = 1f
    private var minS = 1f
    private var maxS = 5f
    private val last = PointF()
    private val scaler = ScaleGestureDetector(c, object : ScaleGestureDetector.SimpleOnScaleGestureListener() {
        override fun onScale(d: ScaleGestureDetector): Boolean {
            val cur = cur(); var f = d.scaleFactor
            if (cur * f > maxS) f = maxS / cur
            if (cur * f < minS) f = minS / cur
            m.postScale(f, f, d.focusX, d.focusY); fix(); imageMatrix = m; return true
        }
    })
    private val taps = GestureDetector(c, object : GestureDetector.SimpleOnGestureListener() {
        override fun onDoubleTap(e: MotionEvent): Boolean {
            val target = if (cur() > minS * 1.2f) minS else minS * 2.5f
            val f = target / cur(); m.postScale(f, f, e.x, e.y); fix(); imageMatrix = m; return true
        }
        override fun onSingleTapConfirmed(e: MotionEvent): Boolean { performClick(); return true }
    })
    init { scaleType = ScaleType.MATRIX }

    private fun cur(): Float { m.getValues(v); return v[Matrix.MSCALE_X] }

    private fun fit() {
        val d: Drawable = drawable ?: return
        val dw = d.intrinsicWidth.toFloat(); val dh = d.intrinsicHeight.toFloat()
        if (dw <= 0 || dh <= 0 || width == 0) return
        base = minOf(width / dw, height / dh); minS = base
        m.reset(); m.postScale(base, base); m.postTranslate((width - dw * base) / 2f, (height - dh * base) / 2f); imageMatrix = m
    }

    private fun fix() {
        val d = drawable ?: return
        m.getValues(v)
        val w = d.intrinsicWidth * v[Matrix.MSCALE_X]; val h = d.intrinsicHeight * v[Matrix.MSCALE_Y]
        var dx = 0f; var dy = 0f
        val x = v[Matrix.MTRANS_X]; val y = v[Matrix.MTRANS_Y]
        if (w <= width) dx = (width - w) / 2f - x else { if (x > 0) dx = -x; if (x + w < width) dx = width - (x + w) }
        if (h <= height) dy = (height - h) / 2f - y else { if (y > 0) dy = -y; if (y + h < height) dy = height - (y + h) }
        m.postTranslate(dx, dy)
    }

    override fun onLayout(changed: Boolean, l: Int, t: Int, r: Int, b: Int) { super.onLayout(changed, l, t, r, b); if (changed) fit() }
    override fun setImageBitmap(bm: android.graphics.Bitmap?) { super.setImageBitmap(bm); post { fit() } }
    override fun performClick(): Boolean = super.performClick()

    override fun onTouchEvent(e: MotionEvent): Boolean {
        scaler.onTouchEvent(e); taps.onTouchEvent(e)
        if (!scaler.isInProgress) when (e.actionMasked) {
            MotionEvent.ACTION_DOWN -> { last.set(e.x, e.y); parent.requestDisallowInterceptTouchEvent(true) }
            MotionEvent.ACTION_MOVE -> if (cur() > minS * 1.01f && e.pointerCount == 1) { m.postTranslate(e.x - last.x, e.y - last.y); fix(); imageMatrix = m; last.set(e.x, e.y) }
        }
        return true
    }
}

/** Layar profil lengkap seorang kontak / grup. */
class ContactProfileActivity : BaseActivity() {
    companion object { fun open(c: Context, id: String) = c.startActivity(Intent(c, ContactProfileActivity::class.java).putExtra("id", id)) }

    private lateinit var b: ActivityContactBinding
    private lateinit var id: String

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        id = intent.getStringExtra("id") ?: run { finish(); return }
        b = ActivityContactBinding.inflate(layoutInflater)
        setContentView(b.root)
        val hp = b.hero.paddingTop; val sb = b.scroll.paddingBottom
        androidx.core.view.ViewCompat.setOnApplyWindowInsetsListener(b.scroll) { _, w ->
            val i = w.getInsets(androidx.core.view.WindowInsetsCompat.Type.systemBars() or androidx.core.view.WindowInsetsCompat.Type.displayCutout())
            b.hero.setPadding(b.hero.paddingLeft, hp + i.top, b.hero.paddingRight, b.hero.paddingBottom)
            b.scroll.setPadding(b.scroll.paddingLeft, b.scroll.paddingTop, b.scroll.paddingRight, sb + i.bottom)
            androidx.core.view.WindowInsetsCompat.CONSUMED
        }
        androidx.core.view.ViewCompat.requestApplyInsets(b.scroll)
        b.btnBack.setOnClickListener { finish() }
        lifecycleScope.launch { repeatOnLifecycle(Lifecycle.State.STARTED) { dataFlow().collect { render() } } }
    }

    private fun row(card: LinearLayout, icon: Int, title: String, sub: String, danger: Boolean = false, sw: Boolean? = null, onClick: (Boolean?) -> Unit = {}) {
        if (card.childCount > 0) card.addView(View(this).apply { setBackgroundColor(getColor(R.color.ck_divider)); layoutParams = LinearLayout.LayoutParams(-1, 1).apply { marginStart = dp(70) } })
        val r = ItemSettingBinding.inflate(layoutInflater, card, false)
        val tint = if (danger) 0xFFE5484D.toInt() else accent()
        r.tile.backgroundTintList = ColorStateList.valueOf(ColorUtils.setAlphaComponent(tint, 38))
        r.icon.setImageResource(icon); r.icon.imageTintList = ColorStateList.valueOf(tint)
        r.title.text = title; r.sub.text = sub; r.sub.visibility = if (sub.isEmpty()) View.GONE else View.VISIBLE
        if (danger) r.title.setTextColor(tint)
        if (sw != null) {
            r.chev.visibility = View.GONE; r.sw.visibility = View.VISIBLE; r.sw.isChecked = sw
            r.sw.setOnCheckedChangeListener { _, ch -> onClick(ch) }; r.root.setOnClickListener { r.sw.toggle() }
        } else r.root.setOnClickListener { onClick(null) }
        card.addView(r.root)
    }

    private fun card(title: String? = null): LinearLayout {
        if (title != null) b.body.addView(TextView(this).apply {
            text = title.uppercase(); textSize = 11.5f; letterSpacing = 0.12f; setTypeface(typeface, android.graphics.Typeface.BOLD)
            setTextColor(getColor(R.color.ck_text2)); setPadding(dp(26), dp(20), dp(20), dp(8))
        })
        val c = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL; background = ContextCompat.getDrawable(this@ContactProfileActivity, R.drawable.bg_card)
            layoutParams = LinearLayout.LayoutParams(-1, -2).apply { marginStart = dp(14); marginEnd = dp(14); if (title == null) topMargin = dp(14) }
        }
        b.body.addView(c); return c
    }

    private fun action(icon: Int, label: String, go: () -> Unit): View {
        val col = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; gravity = Gravity.CENTER_HORIZONTAL; setPadding(dp(14), 0, dp(14), 0) }
        val bubble = FrameLayout(this).apply { background = ContextCompat.getDrawable(this@ContactProfileActivity, R.drawable.bg_circle); backgroundTintList = ColorStateList.valueOf(0x33FFFFFF) }
        bubble.addView(ImageView(this).apply { setImageResource(icon); imageTintList = ColorStateList.valueOf(0xFFFFFFFF.toInt()) }, FrameLayout.LayoutParams(dp(24), dp(24), Gravity.CENTER))
        val tv = android.util.TypedValue(); theme.resolveAttribute(android.R.attr.selectableItemBackgroundBorderless, tv, true)
        bubble.foreground = ContextCompat.getDrawable(this, tv.resourceId)
        bubble.setOnClickListener { go() }
        col.addView(bubble, LinearLayout.LayoutParams(dp(54), dp(54)))
        col.addView(TextView(this).apply { text = label; textSize = 12f; setTextColor(0xFFFFFFFF.toInt()); gravity = Gravity.CENTER; setPadding(0, dp(6), 0, 0) })
        return col
    }

    private fun render() {
        val c = Repo.contact(id) ?: run { finish(); return }
        val r = dp(36).toFloat()
        b.hero.background = accentGradient(0f, floatArrayOf(0f, 0f, 0f, 0f, r, r, r, r))
        b.avatar.bindContact(c, 0xFFFFFFFF.toInt())
        b.avatar.setOnClickListener { PhotoPreview.open(this, c.id) }
        b.name.text = c.name; b.name.verifiedFor(c)
        b.name.setOnClickListener { if (c.ver || c.id == BOT_ASISTEN) Overlay.showVerified(this, if (c.id == BOT_ASISTEN) "" else c.vnote) }
        val on = Repo.isOnline(c)
        b.status.text = when { c.isGroup -> "Grup  •  ${c.members.count { it != BOT_ASISTEN } + 1} anggota"; c.id == BOT_ASISTEN -> "Bot resmi terverifikasi  •  selalu aktif"; c.isBot -> "Bot  •  selalu aktif"; on -> "Online"; else -> fmtSeen(c.lastSeen) }
        val dot = if (on || c.isBot) 0xFF3DDC84.toInt() else 0x66FFFFFF
        b.status.setCompoundDrawablesRelativeWithIntrinsicBounds(circle(dot), null, null, null)
        b.status.compoundDrawablePadding = dp(8)

        b.actions.removeAllViews()
        b.actions.addView(action(R.drawable.ic_chat, "Pesan") { ChatActivity.open(this, c.id); finish() })
        if (c.isGroup) {
            b.actions.addView(action(R.drawable.ic_call, "Suara") { GroupCallActivity.open(this, c.id, false) })
            b.actions.addView(action(R.drawable.ic_videocam, "Video") { GroupCallActivity.open(this, c.id, true) })
        } else if (!c.isBot) {
            b.actions.addView(action(R.drawable.ic_call, "Suara") { CallManager.startCall(this, c.id, false) })
            b.actions.addView(action(R.drawable.ic_videocam, "Video") { CallManager.startCall(this, c.id, true) })
        }
        b.actions.addView(action(R.drawable.ic_share, "Bagikan") {
            val text = if (c.isGroup) "Gabung obrolan ${c.name} di R,K,A CHAT. ID grup: ${c.id}" else "Chat dengan ${c.name} di R,K,A CHAT. ID: ${c.id}"
            startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text), "Bagikan profil"))
        })
        b.actions.addView(action(R.drawable.ic_search, "Cari") { startActivity(Intent(this, ChatActivity::class.java).putExtra("id", c.id).putExtra("search", true)); finish() })

        b.body.removeAllViews()
        if (c.ver && c.vnote.isNotBlank()) b.body.addView(GoldBanner(this, c.vnote), LinearLayout.LayoutParams(-1, -2).apply { setMargins(dp(14), dp(14), dp(14), 0) })
        // Tentang
        val about = card("Tentang")
        about.addView(TextView(this).apply {
            text = c.about.ifBlank { if (c.isGroup) "Grup R,K,A CHAT" else "Tidak ada info" }; textSize = 15.5f; setTextColor(getColor(R.color.ck_text)); setPadding(dp(18), dp(16), dp(18), dp(16)); setLineSpacing(dp(3).toFloat(), 1f)
        })
        // Info
        val info = card("Info")
        if (c.shop && !c.isGroup) row(info, R.drawable.ic_store, "Lihat toko", "Katalog produk dan pesan langsung") { ShopTools.view(this, c.id) }
        if (!c.isGroup && !c.isBot) row(info, R.drawable.ic_link, "ID tamu", c.id + "  •  ketuk untuk menyalin") {
            (getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager).setPrimaryClip(ClipData.newPlainText("id", c.id)); toast("ID disalin")
        }
        row(info, R.drawable.ic_info, if (c.isGroup) "Jenis" else "Akun", if (c.isGroup) "Grup obrolan  •  peranmu: " + roleLabel(c.myRole) else if (c.isBot) "Bot resmi R,K,A CHAT (terverifikasi)" else "Pengguna R,K,A CHAT (akun tamu)")
        if (!c.isGroup && !c.isBot) row(info, R.drawable.ic_lock, "Keamanan", "Pesan dikirim lewat server R,K,A CHAT dengan koneksi terenkripsi (TLS)")
        if (!c.isGroup && !c.isBot) row(info, R.drawable.ic_group, "Grup & kontak bersama", "Lihat komunitas dan koneksi yang sama") {
            lifecycleScope.launch {
                try {
                    val result = Net.apiRequest("users/${java.net.URLEncoder.encode(c.id, "UTF-8")}/mutual")
                    val groups = result.optJSONArray("mutualGroups") ?: org.json.JSONArray()
                    val contacts = result.optJSONArray("mutualContacts") ?: org.json.JSONArray()
                    val details = buildString {
                        append("Grup bersama (${groups.length()}):")
                        for (i in 0 until groups.length()) { val group = groups.optJSONObject(i) ?: continue; append("\n• ${group.optString("name")} · ${group.optInt("memberCount")} anggota") }
                        append("\n\nKontak bersama: ")
                        append(if (result.isNull("mutualContactCount")) "disembunyikan oleh pengaturan privasi" else result.optInt("mutualContactCount"))
                        for (i in 0 until contacts.length()) { val person = contacts.optJSONObject(i) ?: continue; append("\n• ${person.optString("displayName")} @${person.optString("handle")}") }
                    }
                    MaterialAlertDialogBuilder(this@ContactProfileActivity).setTitle("Koneksi bersama").setMessage(details).setPositiveButton("Tutup", null).show()
                } catch (e: Exception) { toast(e.message ?: "Koneksi bersama tidak tersedia") }
            }
        }

        // Media bersama
        val msgs = Repo.messages(c.id)
        val media = msgs.filter { !it.deleted && it.once == 0 && it.media != null && (it.type == Msg.IMAGE || it.type == Msg.VIDEO) }.takeLast(20).reversed()
        val files = msgs.count { !it.deleted && it.type == Msg.FILE }
        val starred = msgs.count { it.starred }
        val mc = card("Media, berkas & bintang")
        row(mc, R.drawable.ic_image, "Foto & video", if (media.isEmpty()) "Belum ada" else "${msgs.count { !it.deleted && it.once == 0 && (it.type == Msg.IMAGE || it.type == Msg.VIDEO) }} item")
        if (media.isNotEmpty()) {
            val grid = android.widget.GridLayout(this).apply { columnCount = 3; setPadding(dp(12), dp(4), dp(12), dp(12)) }
            media.take(9).forEachIndexed { index, m ->
                val tile = FrameLayout(this).apply {
                    background = ContextCompat.getDrawable(this@ContactProfileActivity, R.drawable.bg_card)
                    clipToOutline = true
                    outlineProvider = object : android.view.ViewOutlineProvider() { override fun getOutline(v: View, o: android.graphics.Outline) { o.setRoundRect(0, 0, v.width, v.height, dp(10).toFloat()) } }
                }
                val iv = ImageView(this).apply { scaleType = ImageView.ScaleType.CENTER_CROP; setImageBitmap(if (m.type == Msg.IMAGE) m.media?.let { Bitmaps.load(it, 240) } else m.media?.let { VideoThumbs.get(it) }); contentDescription = if (m.type == Msg.VIDEO) "Video" else "Foto" }
                tile.addView(iv, FrameLayout.LayoutParams(-1, -1))
                if (m.type == Msg.VIDEO) tile.addView(ImageView(this).apply { setImageResource(R.drawable.ic_play); imageTintList = ColorStateList.valueOf(0xFFFFFFFF.toInt()); setPadding(dp(6), dp(6), dp(6), dp(6)); background = ContextCompat.getDrawable(this@ContactProfileActivity, R.drawable.bg_call_button) }, FrameLayout.LayoutParams(dp(28), dp(28), Gravity.BOTTOM or Gravity.END).apply { setMargins(0, 0, dp(6), dp(6)) })
                tile.setOnClickListener {
                    val existing = m.media
                    if (existing != null) startActivity(Intent(this, ViewerActivity::class.java).putExtra("path", existing).putExtra("type", m.type).putExtra("mid", m.id).putExtra("dur", m.dur))
                    else lifecycleScope.launch {
                        toast("Mengunduh media…")
                        val path = withContext(Dispatchers.IO) { Net.fetchMedia(m.id, Net.extFor(m.type, m.body)) }
                        if (path == null) toast("Media belum tersedia. Coba lagi saat koneksi aktif.")
                        else { Repo.replaceMediaPath(m.id, path); startActivity(Intent(this@ContactProfileActivity, ViewerActivity::class.java).putExtra("path", path).putExtra("type", m.type).putExtra("mid", m.id).putExtra("dur", m.dur)) }
                    }
                }
                val lp = android.widget.GridLayout.LayoutParams(android.widget.GridLayout.spec(index / 3), android.widget.GridLayout.spec(index % 3, 1f)).apply { width = 0; height = dp(96); setMargins(dp(3), dp(3), dp(3), dp(3)) }
                grid.addView(tile, lp)
            }
            mc.addView(grid)
        }
        row(mc, R.drawable.ic_file, "Berkas", if (files == 0) "Belum ada" else "$files berkas")
        row(mc, R.drawable.ic_star, "Pesan berbintang", if (starred == 0) "Belum ada" else "$starred pesan") { startActivity(Intent(this, StarredActivity::class.java)) }

        // Pengaturan obrolan
        val set = card("Pengaturan obrolan")
        row(set, R.drawable.ic_mute, "Bisukan notifikasi", "Pesan baru tidak berbunyi", sw = c.muted) { v -> lifecycleScope.launch(Dispatchers.IO) { Repo.setFlag(c.id, "muted", v == true) } }
        row(set, R.drawable.ic_pin, "Sematkan obrolan", "Tampil di bagian atas daftar", sw = c.pinned) { v -> lifecycleScope.launch(Dispatchers.IO) { Repo.setFlag(c.id, "pinned", v == true) } }
        row(set, R.drawable.ic_close, if (c.archived) "Keluarkan dari arsip" else "Arsipkan obrolan", "") { lifecycleScope.launch(Dispatchers.IO) { Repo.setFlag(c.id, "archived", !c.archived) } }
        row(set, R.drawable.ic_star, "Tambahkan pintasan layar utama", "Buka chat ${c.name} langsung dari layar utama") { addHomeShortcut(c) }

        // Anggota grup
        if (c.isGroup) {
            val mem = card("Anggota (${c.members.count { it != BOT_ASISTEN } + 1})")
            if (c.amAdmin) {
                row(mem, R.drawable.ic_add, "Tambah anggota", "Pilih dari kontakmu") { addMembers(c) }
                row(mem, R.drawable.ic_share, "Undang dengan tautan", "Buat tautan undangan yang berlaku 7 hari") {
                    lifecycleScope.launch {
                        val url = withContext(Dispatchers.IO) { Net.createGroupInviteLink(c.id) }
                        if (url.isNullOrBlank()) toast("Gagal membuat tautan. Periksa koneksi dan hak admin grup.")
                        else startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, "Gabung grup ${c.name} di R,K,A CHAT:\n$url"), "Bagikan undangan grup"))
                    }
                }
                row(mem, R.drawable.ic_edit, "Ubah nama grup", "") { renameGroup(c) }
                row(mem, R.drawable.ic_camera, "Ubah foto grup", "") { gPicker.launch(androidx.activity.result.PickVisualMediaRequest(androidx.activity.result.contract.ActivityResultContracts.PickVisualMedia.ImageOnly)) }
            }
            val me = LinearLayout(this).apply { gravity = Gravity.CENTER_VERTICAL; setPadding(dp(16), dp(10), dp(16), dp(10)) }
            me.addView(AvatarView(this).also { it.bind(Prefs.name, Prefs.color, Prefs.photo) }, LinearLayout.LayoutParams(dp(44), dp(44)))
            me.addView(TextView(this).apply { text = "Anda"; textSize = 15.5f; setTypeface(typeface, android.graphics.Typeface.BOLD); setTextColor(getColor(R.color.ck_text)); setPadding(dp(14), 0, 0, 0) })
            me.addView(View(this), LinearLayout.LayoutParams(0, 1, 1f)); me.addView(roleChip(c.myRole))
            mem.addView(me)
            c.members.mapNotNull { Repo.contact(it) }.sortedBy { when (c.roleOf(it.id)) { "owner" -> 0; "admin" -> 1; "bot" -> 3; else -> 2 } }.forEach { m ->
                mem.addView(View(this).apply { setBackgroundColor(getColor(R.color.ck_divider)); layoutParams = LinearLayout.LayoutParams(-1, 1).apply { marginStart = dp(70) } })
                val line = LinearLayout(this).apply { gravity = Gravity.CENTER_VERTICAL; setPadding(dp(16), dp(10), dp(16), dp(10)); setOnClickListener { memberActions(c, m) } }
                line.addView(AvatarView(this).also { it.bindContact(m, 0, Repo.isOnline(m)) }, LinearLayout.LayoutParams(dp(44), dp(44)))
                line.addView(LinearLayout(this).apply {
                    orientation = LinearLayout.VERTICAL; setPadding(dp(14), 0, 0, 0)
                    addView(TextView(this@ContactProfileActivity).apply { text = m.name; textSize = 15.5f; setTypeface(typeface, android.graphics.Typeface.BOLD); setTextColor(getColor(R.color.ck_text)); verifiedFor(m) })
                    addView(TextView(this@ContactProfileActivity).apply { text = if (m.isBot) "Bot" else m.about; textSize = 12.5f; setTextColor(getColor(R.color.ck_text2)); maxLines = 1; ellipsize = android.text.TextUtils.TruncateAt.END })
                })
                if (c.roleOf(m.id) != "member") { line.addView(View(this), LinearLayout.LayoutParams(0, 1, 1f)); line.addView(roleChip(c.roleOf(m.id))) }
                mem.addView(line)
            }
        }

        // Zona berbahaya
        val danger = card()
        if (!c.isGroup && !c.isBot) {
            val blocked = Prefs.isBlocked(c.id)
            row(danger, R.drawable.ic_block, if (blocked) "Buka blokir" else "Blokir pengguna", if (blocked) "Kamu akan bisa saling berkirim pesan lagi" else "Pesannya tidak akan sampai kepadamu, dan sebaliknya", danger = !blocked) {
                if (blocked) { Net.blockUser(c.id, false); toast("Blokir dibuka") }
                else MaterialAlertDialogBuilder(this).setTitle("Blokir ${c.name}?").setMessage("Kamu tidak akan menerima pesan darinya dan dia tidak bisa mengirim pesan kepadamu.")
                    .setPositiveButton("Blokir") { _, _ -> Net.blockUser(c.id, true); toast("Pengguna diblokir") }.setNegativeButton("Batal", null).show()
            }
            row(danger, R.drawable.ic_info, "Laporkan pengguna", "Kirim laporan penyalahgunaan ke pengelola", danger = true) {
                val labels = arrayOf("Penipuan", "Akun palsu", "Menyamar sebagai orang lain", "Spam", "Pelecehan", "Tautan mencurigakan", "Konten ilegal", "Lainnya")
                val categories = arrayOf("scam", "fake", "impersonation", "spam", "harassment", "suspicious_link", "illegal_content", "other")
                MaterialAlertDialogBuilder(this).setTitle("Pilih kategori laporan untuk ${c.name}").setItems(labels) { _, i -> Net.reportUser(c.id, null, categories[i], labels[i]) }.setNegativeButton("Batal", null).show()
            }
        }
        row(danger, R.drawable.ic_delete, "Bersihkan obrolan", "Hapus semua pesan di perangkat ini", danger = true) {
            MaterialAlertDialogBuilder(this).setTitle("Bersihkan obrolan?").setMessage("Semua pesan dengan ${c.name} di perangkat ini akan dihapus.")
                .setPositiveButton("Bersihkan") { _, _ -> lifecycleScope.launch(Dispatchers.IO) { Repo.clearChat(c.id) }; toast("Obrolan dibersihkan") }.setNegativeButton("Batal", null).show()
        }
        if (c.isGroup) row(danger, R.drawable.ic_logout, "Keluar dari grup", "Kamu tidak akan menerima pesan grup lagi", danger = true) {
            MaterialAlertDialogBuilder(this).setTitle("Keluar dari grup?").setMessage(if (c.myRole == "owner") "Kamu pembuat grup. Kepemilikan akan dipindahkan ke admin atau anggota lain." else "Kamu tidak akan menerima pesan dari ${c.name} lagi.")
                .setPositiveButton("Keluar") { _, _ -> Net.groupLeave(c.id); finish() }.setNegativeButton("Batal", null).show()
        }
        if (!c.isBot && !c.isGroup) row(danger, R.drawable.ic_logout, if (c.isGroup) "Hapus grup dari perangkat" else "Hapus kontak", "Menghapus kontak dan seluruh obrolannya dari perangkat ini", danger = true) {
            MaterialAlertDialogBuilder(this).setTitle(if (c.isGroup) "Hapus grup?" else "Hapus kontak?").setMessage("${c.name} dan semua pesannya akan dihapus dari perangkat ini.")
                .setPositiveButton("Hapus") { _, _ -> lifecycleScope.launch(Dispatchers.IO) { Repo.deleteContact(c.id); withContext(Dispatchers.Main) { finish() } } }.setNegativeButton("Batal", null).show()
        }
    }

    private fun addHomeShortcut(c: Contact) {
        if (!ShortcutManagerCompat.isRequestPinShortcutSupported(this)) {
            toast("Launcher perangkat ini tidak mendukung pintasan yang dipin.")
            return
        }
        val key = "rka_chat_" + Integer.toHexString(c.id.hashCode())
        val intent = Intent(this, ChatActivity::class.java).setAction(Intent.ACTION_VIEW)
            .putExtra("id", c.id).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
        val info = ShortcutInfoCompat.Builder(this, key)
            .setShortLabel(c.name.take(10).ifBlank { "R,K,A CHAT" })
            .setLongLabel("Obrolan ${c.name} di R,K,A CHAT")
            .setIcon(IconCompat.createWithResource(this, R.drawable.ic_logo_mark))
            .setIntent(intent).build()
        val accepted = ShortcutManagerCompat.requestPinShortcut(this, info, null)
        toast(if (accepted) "Permintaan pintasan dikirim ke launcher" else "Launcher menolak pintasan")
    }

    private val gPicker = registerForActivityResult(androidx.activity.result.contract.ActivityResultContracts.PickVisualMedia()) { uri ->
        if (uri != null) lifecycleScope.launch(Dispatchers.IO) {
            val f = java.io.File(cacheDir, "grp_up.jpg")
            if (Bitmaps.saveScaled(this@ContactProfileActivity, uri, f, 256)) {
                val b64 = android.util.Base64.encodeToString(Bitmaps.thumbBytes(f.absolutePath, 256), android.util.Base64.NO_WRAP)
                Net.groupEdit(id, null, "data:image/jpeg;base64,$b64"); withContext(Dispatchers.Main) { toast("Foto grup dikirim") }
            }
        }
    }

    private fun roleLabel(r: String) = when (r) { "owner" -> "Pembuat"; "admin" -> "Admin"; "bot" -> "Bot"; else -> "Anggota" }

    private fun roleChip(r: String) = TextView(this).apply {
        text = roleLabel(r); textSize = 11.5f; setTypeface(typeface, android.graphics.Typeface.BOLD)
        val col = if (r == "owner") 0xFFC98900.toInt() else accent()
        setTextColor(col); setPadding(dp(10), dp(3), dp(10), dp(3))
        background = android.graphics.drawable.GradientDrawable().apply { cornerRadius = dp(10).toFloat(); setColor(androidx.core.graphics.ColorUtils.setAlphaComponent(col, 36)) }
    }

    private fun renameGroup(c: Contact) {
        val et = android.widget.EditText(this).apply { setText(c.name); setSelection(text.length); filters = arrayOf(android.text.InputFilter.LengthFilter(60)) }
        val box = FrameLayout(this).apply { setPadding(dp(22), dp(8), dp(22), 0); addView(et) }
        MaterialAlertDialogBuilder(this).setTitle("Nama grup").setView(box)
            .setPositiveButton("Simpan") { _, _ -> val n = et.text.toString().trim(); if (n.isNotEmpty() && n != c.name) Net.groupEdit(c.id, n, null) }.setNegativeButton("Batal", null).show()
    }

    private fun addMembers(c: Contact) {
        val cand = Repo.allContacts().filter { !it.isBot && !it.isGroup && it.id !in c.members }.sortedBy { it.name.lowercase() }
        if (cand.isEmpty()) { toast("Semua kontakmu sudah ada di grup"); return }
        val sel = BooleanArray(cand.size)
        MaterialAlertDialogBuilder(this).setTitle("Tambah anggota").setMultiChoiceItems(cand.map { it.name }.toTypedArray(), sel) { _, i, v -> sel[i] = v }
            .setPositiveButton("Tambahkan") { _, _ -> val ids = cand.filterIndexed { i, _ -> sel[i] }.map { it.id }; if (ids.isNotEmpty()) Net.groupAdd(c.id, ids) }.setNegativeButton("Batal", null).show()
    }

    private fun memberActions(c: Contact, m: Contact) {
        val role = c.roleOf(m.id); val opts = ArrayList<Pair<String, () -> Unit>>()
        if (!m.isGroup && !m.isBot) opts.add("Lihat profil" to { open(this, m.id) })
        if (m.id == BOT_ASISTEN) opts.add("Lihat profil" to { open(this, m.id) })
        if (c.myRole == "owner" && role != "owner" && role != "bot") opts.add((if (role == "admin") "Cabut status admin" else "Jadikan admin") to { Net.groupRole(c.id, m.id, if (role == "admin") "member" else "admin") })
        if (c.amAdmin && role != "owner" && role != "bot" && !(c.myRole == "admin" && role == "admin")) opts.add("Keluarkan dari grup" to {
            MaterialAlertDialogBuilder(this).setTitle("Keluarkan ${m.name}?").setPositiveButton("Keluarkan") { _, _ -> Net.groupRemove(c.id, m.id) }.setNegativeButton("Batal", null).show()
        })
        if (opts.isEmpty()) return
        MaterialAlertDialogBuilder(this).setTitle(m.name).setItems(opts.map { it.first }.toTypedArray()) { _, i -> opts[i].second() }.show()
    }

    private fun circle(color: Int): Drawable = android.graphics.drawable.GradientDrawable().apply { shape = android.graphics.drawable.GradientDrawable.OVAL; setColor(color); setSize(dp(8), dp(8)) }
}

/** Pratinjau foto profil layar penuh (dengan zoom). */
object PhotoPreview {
    fun open(c: Context, who: String) {
        c.startActivity(Intent(c, ViewerActivity::class.java).putExtra("type", Msg.IMAGE).putExtra("avatar", who))
    }
}
