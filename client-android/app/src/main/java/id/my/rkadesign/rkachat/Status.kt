package id.my.rkadesign.rkachat

import android.animation.ValueAnimator
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.os.Bundle
import android.view.View
import android.view.ViewGroup
import android.widget.LinearLayout
import android.widget.ProgressBar
import androidx.lifecycle.lifecycleScope
import androidx.recyclerview.widget.LinearLayoutManager
import id.my.rkadesign.rkachat.databinding.ActivityStarredBinding
import id.my.rkadesign.rkachat.databinding.ActivityStatusViewerBinding
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

class StatusViewerActivity : BaseActivity() {
    companion object {
        fun open(c: Context, author: String) = c.startActivity(Intent(c, StatusViewerActivity::class.java).putExtra("a", author))
    }

    private lateinit var b: ActivityStatusViewerBinding
    private var list: List<StatusItem> = emptyList()
    private var idx = 0
    private var anim: ValueAnimator? = null
    private val bars = ArrayList<ProgressBar>()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        b = ActivityStatusViewerBinding.inflate(layoutInflater)
        setContentView(b.root)
        b.top.insets(top = true, bottom = false)
        val author = intent.getStringExtra("a") ?: run { finish(); return }
        lifecycleScope.launch {
            val (l, c) = withContext(Dispatchers.IO) { Repo.statuses().filter { it.author == author } to (if (author == Prefs.myId) null else Repo.contact(author)) }
            if (l.isEmpty()) { finish(); return@launch }
            list = l
            if (author == Prefs.myId) { b.avatar.bind(Prefs.name, Prefs.color, Prefs.photo); b.author.text = "Status saya"; b.btnDelete.visibility = View.VISIBLE }
            else if (c != null) { b.avatar.bindContact(c); b.author.text = c.name }
            // mulai dari status yang belum dilihat
            idx = l.indexOfFirst { !it.viewed }.let { if (it < 0) 0 else it }
            for (s in l) {
                val p = ProgressBar(this@StatusViewerActivity, null, android.R.attr.progressBarStyleHorizontal).apply {
                    max = 1000; progressTintList = android.content.res.ColorStateList.valueOf(Color.WHITE)
                    progressBackgroundTintList = android.content.res.ColorStateList.valueOf(0x55FFFFFF)
                    layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.MATCH_PARENT, 1f).apply { marginEnd = dp(3); marginStart = dp(3) }
                }
                bars.add(p); b.bars.addView(p)
            }
            show()
        }
        b.tapLeft.setOnClickListener { go(idx - 1) }
        b.tapRight.setOnClickListener { go(idx + 1) }
        b.btnClose.setOnClickListener { finish() }
        buildBar(author)
        b.btnDelete.setOnClickListener {
            val s = list.getOrNull(idx) ?: return@setOnClickListener
            anim?.cancel()
            lifecycleScope.launch(Dispatchers.IO) { Chat.deleteStatus(s.id); withContext(Dispatchers.Main) { finish() } }
        }
    }

    // ---------- penonton, suka, balas ----------
    private var bar: LinearLayout? = null
    private var countTv: android.widget.TextView? = null
    private var likeBtn: android.widget.ImageButton? = null
    private var replyBox: android.widget.EditText? = null
    private var mine = false
    private var viewers: List<Triple<String, Boolean, Long>> = emptyList()
    private val liked = HashSet<String>()

    private fun buildBar(author: String) {
        mine = author == Prefs.myId
        val bar = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = android.view.Gravity.CENTER_VERTICAL; setPadding(dp(14), dp(8), dp(14), dp(14)) }
        if (mine) {
            val pill = LinearLayout(this).apply {
                orientation = LinearLayout.HORIZONTAL; gravity = android.view.Gravity.CENTER_VERTICAL; setPadding(dp(16), dp(10), dp(18), dp(10))
                background = android.graphics.drawable.GradientDrawable().apply { cornerRadius = dp(26).toFloat(); setColor(0x66000000) }
            }
            pill.addView(android.widget.ImageView(this).apply { setImageResource(R.drawable.ic_eye); imageTintList = android.content.res.ColorStateList.valueOf(Color.WHITE) }, LinearLayout.LayoutParams(dp(20), dp(20)))
            countTv = android.widget.TextView(this).apply { text = "  Dilihat 0  •  Suka 0"; setTextColor(Color.WHITE); textSize = 14f; setTypeface(typeface, android.graphics.Typeface.BOLD) }
            pill.addView(countTv)
            pill.setOnClickListener { showViewers() }
            bar.addView(pill, LinearLayout.LayoutParams(-2, -2))
            bar.gravity = android.view.Gravity.CENTER
        } else {
            replyBox = android.widget.EditText(this).apply {
                hint = "Balas status…"; setHintTextColor(0xAAFFFFFF.toInt()); setTextColor(Color.WHITE); textSize = 15f; maxLines = 3
                background = android.graphics.drawable.GradientDrawable().apply { cornerRadius = dp(26).toFloat(); setColor(0x55000000); setStroke(dp(1), 0x66FFFFFF) }
                setPadding(dp(18), dp(10), dp(18), dp(10)); imeOptions = android.view.inputmethod.EditorInfo.IME_ACTION_SEND
                setOnFocusChangeListener { _, f -> if (f) anim?.pause() else anim?.resume() }
                setOnEditorActionListener { _, _, _ -> sendReply(); true }
            }
            bar.addView(replyBox, LinearLayout.LayoutParams(0, -2, 1f))
            likeBtn = android.widget.ImageButton(this).apply {
                setImageResource(R.drawable.ic_r_love); imageTintList = android.content.res.ColorStateList.valueOf(Color.WHITE); contentDescription = "Suka"
                background = android.graphics.drawable.GradientDrawable().apply { shape = android.graphics.drawable.GradientDrawable.OVAL; setColor(0x55000000) }
                setOnClickListener { toggleLike() }
            }
            bar.addView(likeBtn, LinearLayout.LayoutParams(dp(46), dp(46)).apply { marginStart = dp(8) })
            val send = android.widget.ImageButton(this).apply {
                setImageResource(R.drawable.ic_send); imageTintList = android.content.res.ColorStateList.valueOf(Color.WHITE); contentDescription = "Kirim"
                background = android.graphics.drawable.GradientDrawable().apply { shape = android.graphics.drawable.GradientDrawable.OVAL; setColor(accent()) }
                setOnClickListener { sendReply() }
            }
            bar.addView(send, LinearLayout.LayoutParams(dp(46), dp(46)).apply { marginStart = dp(8) })
        }
        this.bar = bar
        b.root.addView(bar, android.widget.FrameLayout.LayoutParams(-1, -2, android.view.Gravity.BOTTOM))
        bar.insets(top = false, bottom = true)
        val lp = b.text.layoutParams as android.widget.FrameLayout.LayoutParams; lp.bottomMargin = dp(84); b.text.layoutParams = lp
    }

    private fun onStatusShown(s: StatusItem) {
        if (mine) {
            lifecycleScope.launch {
                val r = Net.rpc(org.json.JSONObject().put("t", "status_stats").put("id", s.id)) ?: return@launch
                val arr = r.optJSONArray("views") ?: return@launch
                viewers = (0 until arr.length()).map { arr.getJSONObject(it).let { o -> Triple(o.optString("name", "?").ifBlank { "?" }, o.optInt("liked") == 1 || o.optBoolean("liked"), o.optLong("ts")) } }
                if (list.getOrNull(idx)?.id == s.id) countTv?.text = "  Dilihat ${viewers.size}  •  Suka ${r.optInt("lc")}"
            }
        } else {
            Net.sendRaw(org.json.JSONObject().put("t", "status_view").put("id", s.id))
            likeBtn?.imageTintList = android.content.res.ColorStateList.valueOf(if (s.id in liked) 0xFFFF4D67.toInt() else Color.WHITE)
        }
    }

    private fun toggleLike() {
        val s = list.getOrNull(idx) ?: return
        val on = s.id !in liked
        if (on) liked.add(s.id) else liked.remove(s.id)
        likeBtn?.imageTintList = android.content.res.ColorStateList.valueOf(if (on) 0xFFFF4D67.toInt() else Color.WHITE)
        likeBtn?.animate()?.scaleX(1.3f)?.scaleY(1.3f)?.setDuration(120)?.withEndAction { likeBtn?.animate()?.scaleX(1f)?.scaleY(1f)?.setDuration(120)?.start() }?.start()
        Net.sendRaw(org.json.JSONObject().put("t", "status_like").put("id", s.id).put("on", on))
    }

    private fun sendReply() {
        val s = list.getOrNull(idx) ?: return
        val t = replyBox?.text?.toString()?.trim().orEmpty(); if (t.isEmpty()) return
        lifecycleScope.launch {
            try {
                Net.apiRequest("/statuses/${java.net.URLEncoder.encode(s.id, "UTF-8")}/replies", "POST", org.json.JSONObject().put("text", t))
                replyBox?.setText(""); replyBox?.clearFocus()
                (getSystemService(Context.INPUT_METHOD_SERVICE) as android.view.inputmethod.InputMethodManager).hideSoftInputFromWindow(replyBox?.windowToken, 0)
                toast("Balasan status terkirim")
            } catch (error: Exception) {
                toast(error.message ?: "Balasan status gagal dikirim")
            }
        }
    }

    private fun showViewers() {
        anim?.pause()
        val dlg = com.google.android.material.bottomsheet.BottomSheetDialog(this)
        val box = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(20), dp(18), dp(20), dp(24)) }
        box.addView(android.widget.TextView(this).apply { text = "Dilihat oleh ${viewers.size}"; textSize = 19f; setTypeface(typeface, android.graphics.Typeface.BOLD); setTextColor(getColor(R.color.ck_text)); setPadding(0, 0, 0, dp(10)) })
        if (viewers.isEmpty()) box.addView(android.widget.TextView(this).apply { text = "Belum ada yang melihat status ini."; textSize = 14.5f; setTextColor(getColor(R.color.ck_text2)); setPadding(0, dp(8), 0, dp(8)) })
        val list = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        for ((name, liked, ts) in viewers) {
            val row = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = android.view.Gravity.CENTER_VERTICAL; setPadding(0, dp(8), 0, dp(8)) }
            row.addView(AvatarView(this).apply { bind(name, Palette.avatar[(name.hashCode() and 0x7fffffff) % Palette.avatar.size], null) }, LinearLayout.LayoutParams(dp(42), dp(42)))
            val tx = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(14), 0, 0, 0) }
            tx.addView(android.widget.TextView(this).apply { text = name; textSize = 15.5f; setTypeface(typeface, android.graphics.Typeface.BOLD); setTextColor(getColor(R.color.ck_text)); maxLines = 1; ellipsize = android.text.TextUtils.TruncateAt.END })
            tx.addView(android.widget.TextView(this).apply { text = fmtDateHeader(ts) + " " + fmtClock(ts); textSize = 12.5f; setTextColor(getColor(R.color.ck_text2)) })
            row.addView(tx, LinearLayout.LayoutParams(0, -2, 1f))
            if (liked) row.addView(android.widget.ImageView(this).apply { setImageResource(R.drawable.ic_r_love); imageTintList = android.content.res.ColorStateList.valueOf(0xFFFF4D67.toInt()) }, LinearLayout.LayoutParams(dp(22), dp(22)))
            list.addView(row)
        }
        box.addView(android.widget.ScrollView(this).apply { addView(list) }, LinearLayout.LayoutParams(-1, -2))
        dlg.setContentView(box); dlg.setOnDismissListener { anim?.resume() }; dlg.show()
    }

    private fun go(i: Int) {
        if (i < 0) { show(); return }
        if (i >= list.size) { finish(); return }
        idx = i; show()
    }

    private var player: android.media.MediaPlayer? = null
    private var img: android.widget.ImageView? = null
    private var vid: android.widget.VideoView? = null
    private var musicChip: android.widget.TextView? = null

    private fun ensureMediaViews() {
        if (img != null) return
        img = android.widget.ImageView(this).apply { scaleType = android.widget.ImageView.ScaleType.FIT_CENTER; visibility = View.GONE }
        vid = android.widget.VideoView(this).apply { visibility = View.GONE }
        musicChip = android.widget.TextView(this).apply {
            textSize = 13f; setTextColor(Color.WHITE); setPadding(dp(16), dp(11), dp(16), dp(11)); visibility = View.GONE
            background = android.graphics.drawable.GradientDrawable().apply { cornerRadius = dp(22).toFloat(); setColor(0xAA101820.toInt()); setStroke(dp(1), 0x66FFFFFF) }
            elevation = dp(8).toFloat(); maxLines = 2
        }
        b.root.addView(img, 0, android.widget.FrameLayout.LayoutParams(-1, -1)); b.root.addView(vid, 1, android.widget.FrameLayout.LayoutParams(-1, -1, android.view.Gravity.CENTER))
        b.root.addView(musicChip, android.widget.FrameLayout.LayoutParams(-1, -2, android.view.Gravity.BOTTOM).apply { leftMargin = dp(18); rightMargin = dp(18); bottomMargin = dp(88) })
    }

    private fun stopPlayback() { try { player?.release() } catch (_: Exception) {}; player = null; try { vid?.stopPlayback() } catch (_: Exception) {} }

    private fun runBar(ms: Long) {
        anim?.cancel()
        anim = ValueAnimator.ofInt(0, 1000).apply {
            duration = ms.coerceIn(2000, 60000)
            addUpdateListener { bars[idx].progress = it.animatedValue as Int }
            addListener(object : android.animation.AnimatorListenerAdapter() {
                var cancelled = false
                override fun onAnimationCancel(a: android.animation.Animator) { cancelled = true }
                override fun onAnimationEnd(a: android.animation.Animator) { if (!cancelled) go(idx + 1) }
            })
            start()
        }
    }

    private fun show() {
        anim?.cancel(); stopPlayback(); ensureMediaViews()
        val s = list[idx]
        img?.visibility = View.GONE; vid?.visibility = View.GONE; musicChip?.visibility = View.GONE
        b.time.text = fmtDateHeader(s.ts) + " " + fmtClock(s.ts)
        bars.forEachIndexed { i, p -> p.progress = if (i < idx) 1000 else 0 }
        lifecycleScope.launch(Dispatchers.IO) { Repo.markStatusViewed(s.id) }
        onStatusShown(s)
        if (s.musicTitle.isNotBlank() && s.musicArtist.isNotBlank() && s.musicUrl.startsWith("https://")) {
            musicChip?.text = "♫  ${s.musicTitle}  •  ${s.musicArtist}\nBuka tautan musik ↗"
            musicChip?.visibility = View.VISIBLE
            musicChip?.setOnClickListener {
                val uri = runCatching { android.net.Uri.parse(s.musicUrl) }.getOrNull() ?: return@setOnClickListener
                runCatching { startActivity(Intent(Intent.ACTION_VIEW, uri)) }.onFailure { toast("Tidak ada aplikasi untuk membuka tautan musik") }
            }
        }
        val lp = b.text.layoutParams as android.widget.FrameLayout.LayoutParams
        if (s.k == 0) {
            b.root.setBackgroundColor(s.color); b.text.text = s.text; b.text.textSize = 30f; lp.gravity = android.view.Gravity.CENTER; b.text.setBackgroundColor(0)
            runBar(5000)
        } else {
            b.root.setBackgroundColor(Color.BLACK); b.text.text = s.text; b.text.textSize = 17f; lp.gravity = android.view.Gravity.BOTTOM or android.view.Gravity.CENTER_HORIZONTAL
            b.text.setBackgroundColor(if (s.text.isEmpty()) 0 else 0x88000000.toInt()); b.text.visibility = if (s.text.isEmpty()) View.GONE else View.VISIBLE
            val path = s.media
            when {
                path == null || !java.io.File(path).exists() -> { b.text.visibility = View.VISIBLE; b.text.text = "Media tidak tersedia"; runBar(3000) }
                s.k == 1 -> { img?.visibility = View.VISIBLE; img?.setImageBitmap(Bitmaps.load(path, 2000)); runBar(6000) }
                s.k == 3 -> {
                    vid?.visibility = View.VISIBLE
                    vid?.setVideoPath(path)
                    vid?.setOnPreparedListener { mp -> mp.isLooping = false; vid?.start(); runBar(mp.duration.toLong()) }
                    vid?.setOnErrorListener { _, _, _ -> toast("Video tidak dapat diputar"); runBar(2000); true }
                }
                else -> {
                    img?.visibility = View.VISIBLE; img?.setImageResource(R.drawable.ic_mic); img?.imageTintList = android.content.res.ColorStateList.valueOf(Color.WHITE); img?.setPadding(dp(120), dp(120), dp(120), dp(120))
                    try { player = android.media.MediaPlayer().also { mp -> mp.setDataSource(path); mp.prepare(); mp.start(); runBar(mp.duration.toLong()) } } catch (_: Exception) { toast("Audio tidak dapat diputar"); runBar(2000) }
                }
            }
            if (s.k != 2) { img?.imageTintList = null; img?.setPadding(0, 0, 0, 0) }
        }
        b.text.layoutParams = lp
        if (s.k == 0) b.text.visibility = View.VISIBLE
    }

    override fun onDestroy() { super.onDestroy(); anim?.cancel(); stopPlayback() }
}

class StarredActivity : BaseActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val b = ActivityStarredBinding.inflate(layoutInflater)
        setContentView(b.root)
        b.root.insets(top = true, bottom = true)
        b.btnBack.setOnClickListener { finish() }
        val adapter = RowAdapter()
        b.rv.layoutManager = LinearLayoutManager(this); b.rv.adapter = adapter
        lifecycleScope.launch {
            dataFlow().collect {
                val list = withContext(Dispatchers.IO) { Repo.starred() }
                adapter.submitList(list.map { m ->
                    val c = Repo.contact(m.chat); val from = if (m.outgoing) "Anda" else Repo.contact(m.sender)?.name ?: "?"
                    Row(1, m.id, from + (if (c != null && c.isGroup) " › " + c.name else if (!m.outgoing && c != null) "" else " › " + (c?.name ?: "")), msgPreview(m),
                        if (m.outgoing) null else Repo.contact(m.sender), icon = R.drawable.ic_star, trailing = fmtListTime(m.ts),
                        click = { ChatActivity.open(this@StarredActivity, m.chat) })
                })
                b.empty.visibility = if (list.isEmpty()) View.VISIBLE else View.GONE
            }
        }
    }
}
