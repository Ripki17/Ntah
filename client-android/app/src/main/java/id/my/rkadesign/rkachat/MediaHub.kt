package id.my.rkadesign.rkachat

import android.content.Context
import android.content.Intent
import android.media.MediaPlayer
import android.view.Gravity
import android.view.SurfaceHolder
import android.view.View
import android.view.ViewGroup
import android.widget.FrameLayout
import android.widget.ImageButton
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import androidx.core.graphics.ColorUtils
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.repeatOnLifecycle
import kotlinx.coroutines.*
import kotlinx.coroutines.flow.MutableStateFlow

/** Pemutar media tunggal tingkat aplikasi: tetap berjalan saat pindah layar dan tampil sebagai pratinjau mini di atas. */
data class Now(val id: String, val path: String, val title: String, val chat: String, val video: Boolean, val playing: Boolean, val pos: Int, val dur: Int)

object MediaHub {
    val state = MutableStateFlow<Now?>(null)
    val videoSize = MutableStateFlow(0 to 0)
    private var mp: MediaPlayer? = null
    private var meta: Now? = null
    private var holder: SurfaceHolder? = null
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)
    private var ticker: Job? = null

    fun isCurrent(id: String) = meta?.id == id
    fun current(): Now? = state.value

    fun play(ctx: Context, id: String, path: String, title: String, chat: String, video: Boolean): Boolean {
        if (meta?.id == id && mp != null) { toggle(); return true }
        stop()
        return try {
            val p = MediaPlayer()
            p.setDataSource(path); if (video) holder?.let { p.setDisplay(it) }
            p.prepare(); p.start()
            p.setOnVideoSizeChangedListener { _, w, h -> videoSize.value = w to h }; videoSize.value = p.videoWidth to p.videoHeight
            p.setOnCompletionListener { stop() }
            p.setOnErrorListener { _, _, _ -> stop(); true }
            mp = p; meta = Now(id, path, title, chat, video, true, 0, p.duration.coerceAtLeast(1))
            publish(); startTicker(); true
        } catch (_: Exception) { stop(); false }
    }

    fun toggle() { val p = mp ?: return; try { if (p.isPlaying) p.pause() else p.start() } catch (_: Exception) {}; publish() }
    fun seek(frac: Float) { val p = mp ?: return; try { p.seekTo((p.duration * frac).toInt()) } catch (_: Exception) {}; publish() }

    fun stop() {
        ticker?.cancel(); ticker = null
        try { mp?.release() } catch (_: Exception) {}
        mp = null; meta = null; state.value = null
    }

    fun attachDisplay(h: SurfaceHolder?) { holder = h; try { mp?.setDisplay(h) } catch (_: Exception) {} }

    private fun publish() {
        val p = mp; val m = meta
        state.value = if (p == null || m == null) null else try { m.copy(playing = p.isPlaying, pos = p.currentPosition, dur = p.duration.coerceAtLeast(1)) } catch (_: Exception) { null }
    }

    private fun startTicker() {
        ticker?.cancel()
        ticker = scope.launch { while (isActive) { publish(); delay(200) } }
    }
}

/** Bilah mini di puncak jendela; dipasang oleh BaseActivity agar tampil di semua layar. */
class MiniBar(private val act: BaseActivity) {
    private val bar: LinearLayout
    private val title: TextView
    private val prog: ProgressBar
    private val btn: ImageButton
    private var inset = 0

    init {
        val c = act
        bar = LinearLayout(c).apply {
            orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL; visibility = View.GONE; elevation = c.dp(10).toFloat()
            setPadding(c.dp(6), c.dp(4), c.dp(6), c.dp(4))
            background = android.graphics.drawable.GradientDrawable().apply { cornerRadius = c.dp(22).toFloat(); setColor(c.getColor(R.color.ck_surface)); setStroke(c.dp(1), ColorUtils.setAlphaComponent(c.accent(), 90)) }
        }
        btn = ImageButton(c).apply {
            setBackgroundResource(R.drawable.bg_circle); backgroundTintList = android.content.res.ColorStateList.valueOf(c.accent()); imageTintList = android.content.res.ColorStateList.valueOf(0xFFFFFFFF.toInt()); setPadding(c.dp(8), c.dp(8), c.dp(8), c.dp(8))
            setOnClickListener { MediaHub.toggle() }
        }
        bar.addView(btn, LinearLayout.LayoutParams(c.dp(38), c.dp(38)))
        val mid = LinearLayout(c).apply { orientation = LinearLayout.VERTICAL; setPadding(c.dp(10), 0, c.dp(6), 0) }
        title = TextView(c).apply { textSize = 13.5f; maxLines = 1; ellipsize = android.text.TextUtils.TruncateAt.END; setTextColor(c.getColor(R.color.ck_text)); setTypeface(typeface, android.graphics.Typeface.BOLD) }
        prog = ProgressBar(c, null, android.R.attr.progressBarStyleHorizontal).apply { max = 1000; progressTintList = android.content.res.ColorStateList.valueOf(c.accent()); progressBackgroundTintList = android.content.res.ColorStateList.valueOf(ColorUtils.setAlphaComponent(c.accent(), 50)) }
        mid.addView(title); mid.addView(prog, LinearLayout.LayoutParams(-1, c.dp(4)).apply { topMargin = c.dp(5) })
        bar.addView(mid, LinearLayout.LayoutParams(0, -2, 1f))
        val x = ImageButton(c).apply { setImageResource(R.drawable.ic_close); setBackgroundColor(0); imageTintList = android.content.res.ColorStateList.valueOf(c.getColor(R.color.ck_text2)); setOnClickListener { MediaHub.stop() } }
        bar.addView(x, LinearLayout.LayoutParams(c.dp(36), c.dp(36)))
        bar.setOnClickListener {
            val n = MediaHub.current() ?: return@setOnClickListener
            if (n.video) c.startActivity(Intent(c, ViewerActivity::class.java).putExtra("path", n.path).putExtra("type", Msg.VIDEO).putExtra("mid", n.id))
            else if (n.chat.isNotEmpty() && c !is ChatActivity) ChatActivity.open(c, n.chat)
        }
    }

    fun attach() {
        val decor = act.window.decorView as? ViewGroup ?: return
        val lp = FrameLayout.LayoutParams(-1, -2, Gravity.TOP).apply { marginStart = act.dp(10); marginEnd = act.dp(10) }
        decor.addView(bar, lp)
        ViewCompat.setOnApplyWindowInsetsListener(decor) { v, w ->
            inset = w.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()).top
            (bar.layoutParams as FrameLayout.LayoutParams).topMargin = inset + act.dp(6); bar.requestLayout()
            ViewCompat.onApplyWindowInsets(v, w)
        }
        act.lifecycleScope.launch {
            act.repeatOnLifecycle(androidx.lifecycle.Lifecycle.State.STARTED) {
                MediaHub.state.collect { n ->
                    val hide = n == null || act is ViewerActivity || act is CallActivity
                    bar.visibility = if (hide) View.GONE else View.VISIBLE
                    if (n != null) {
                        title.text = (if (n.video) "Video  •  " else "") + n.title
                        btn.setImageResource(if (n.playing) R.drawable.ic_pause else R.drawable.ic_play)
                        prog.progress = (n.pos * 1000L / n.dur.coerceAtLeast(1)).toInt()
                    }
                }
            }
        }
    }
}
