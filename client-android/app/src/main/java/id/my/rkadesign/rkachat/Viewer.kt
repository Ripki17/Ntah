package id.my.rkadesign.rkachat

import android.content.Intent
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.media.MediaPlayer
import android.os.Bundle
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.widget.FrameLayout
import android.widget.ImageButton
import android.widget.ImageView
import android.widget.TextView
import androidx.lifecycle.lifecycleScope
import kotlinx.coroutines.launch
import androidx.core.content.FileProvider
import java.io.File

fun openFile(ctx: android.content.Context, path: String, name: String) {
    try {
        val f = File(path)
        val uri = FileProvider.getUriForFile(ctx, ctx.packageName + ".files", f)
        val ext = name.substringAfterLast('.', "").lowercase()
        val mime = android.webkit.MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext) ?: "*/*"
        ctx.startActivity(Intent.createChooser(Intent(Intent.ACTION_VIEW).setDataAndType(uri, mime).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION), "Buka dengan"))
    } catch (_: Exception) { ctx.toast("Tidak ada aplikasi untuk membuka berkas ini") }
}

fun fmtSize(b: Long): String = when {
    b >= 1024 * 1024 -> "%.1f MB".format(java.util.Locale.US, b / 1048576.0)
    b >= 1024 -> "${b / 1024} KB"
    else -> "$b B"
}

/**
 * Penampil layar penuh untuk foto, video, dan suara.
 * Mode lihat-sekali: layar dilindungi (tanpa tangkapan layar), berkas dipindah ke cache lalu disalin asli dihapus,
 * server diberi tahu agar menghapus media.
 */
class ViewerActivity : BaseActivity() {
    private var tmp: File? = null
    private var player: MediaPlayer? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val once = intent.getBooleanExtra("once", false)
        val type = intent.getIntExtra("type", 1)
        val mid = intent.getStringExtra("mid") ?: ""
        val avatarOf = intent.getStringExtra("avatar")
        var path = intent.getStringExtra("path") ?: (if (avatarOf != null) "" else run { finish(); return })
        var avatarPhoto: String? = null
        var avatarContact: Contact? = null
        if (avatarOf != null) {
            if (avatarOf == "me") avatarPhoto = Prefs.photo else { avatarContact = Repo.contact(avatarOf); avatarPhoto = avatarContact?.photo }
            path = avatarPhoto ?: ""
        }
        if (once) {
            window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
            val src = File(path)
            if (!src.exists()) { toast("Media sudah tidak tersedia"); finish(); return }
            val t = File(cacheDir, "once_" + System.nanoTime() + "." + src.extension)
            src.copyTo(t, true); tmp = t; path = t.absolutePath
            Repo.markOnceOpened(mid); Net.sendOnceOpen(mid)
        }
        val root = FrameLayout(this).apply { setBackgroundColor(Color.BLACK) }
        setContentView(root)
        when (type) {
            Msg.IMAGE -> if (avatarOf != null && path.isEmpty()) {
                val av = AvatarView(this).also { v -> if (avatarOf == "me") v.bind(Prefs.name, Prefs.color, null) else avatarContact?.let { v.bindContact(it) } }
                root.addView(av, FrameLayout.LayoutParams(dp(280), dp(280), Gravity.CENTER))
                root.addView(TextView(this).apply { text = if (avatarOf == "me") Prefs.name else avatarContact?.name ?: ""; setTextColor(Color.WHITE); textSize = 20f; setTypeface(typeface, android.graphics.Typeface.BOLD); gravity = Gravity.CENTER },
                    FrameLayout.LayoutParams(-2, -2, Gravity.CENTER).apply { topMargin = dp(340) })
            } else root.addView(ZoomImageView(this).apply { setImageBitmap(Bitmaps.load(path, 2400)); setOnClickListener { } }, FrameLayout.LayoutParams(-1, -1))
            Msg.VIDEO -> {
                val vid = mid.ifEmpty { path }
                val sv = android.view.SurfaceView(this)
                root.addView(sv, FrameLayout.LayoutParams(-1, -1, Gravity.CENTER))
                val playBtn = ImageButton(this).apply { setImageResource(R.drawable.ic_pause); imageTintList = android.content.res.ColorStateList.valueOf(Color.WHITE); background = accentGradient(dp(32).toFloat()).also { it.shape = GradientDrawable.OVAL }; alpha = 0.9f }
                root.addView(playBtn, FrameLayout.LayoutParams(dp(64), dp(64), Gravity.CENTER))
                val seek = android.widget.SeekBar(this).apply { max = 1000; progressTintList = android.content.res.ColorStateList.valueOf(Color.WHITE); thumbTintList = android.content.res.ColorStateList.valueOf(Color.WHITE) }
                root.addView(seek, FrameLayout.LayoutParams(-1, -2, Gravity.BOTTOM).apply { leftMargin = dp(16); rightMargin = dp(16); bottomMargin = dp(36) })
                seek.setOnSeekBarChangeListener(object : android.widget.SeekBar.OnSeekBarChangeListener {
                    override fun onProgressChanged(s: android.widget.SeekBar?, v: Int, fromUser: Boolean) { if (fromUser) MediaHub.seek(v / 1000f) }
                    override fun onStartTrackingTouch(s: android.widget.SeekBar?) {}
                    override fun onStopTrackingTouch(s: android.widget.SeekBar?) {}
                })
                playBtn.setOnClickListener { MediaHub.toggle() }
                sv.setOnClickListener { MediaHub.toggle() }
                sv.holder.addCallback(object : android.view.SurfaceHolder.Callback {
                    override fun surfaceCreated(h: android.view.SurfaceHolder) {
                        MediaHub.attachDisplay(h)
                        if (!MediaHub.isCurrent(vid) && !MediaHub.play(this@ViewerActivity, vid, path, "Video", intent.getStringExtra("chat") ?: "", true)) { toast("Video tidak dapat diputar"); finish() }
                    }
                    override fun surfaceChanged(h: android.view.SurfaceHolder, f: Int, w: Int, hh: Int) {}
                    override fun surfaceDestroyed(h: android.view.SurfaceHolder) { MediaHub.attachDisplay(null) }
                })
                lifecycleScope.launch {
                    MediaHub.state.collect { n ->
                        if (n != null && n.id == vid) { playBtn.setImageResource(if (n.playing) R.drawable.ic_pause else R.drawable.ic_play); playBtn.alpha = if (n.playing) 0f else 0.9f; if (!seek.isPressed) seek.progress = (n.pos * 1000L / n.dur.coerceAtLeast(1)).toInt() }
                    }
                }
                lifecycleScope.launch {
                    MediaHub.videoSize.collect { (vw, vh) ->
                        if (vw > 0 && vh > 0) {
                            val sw = resources.displayMetrics.widthPixels; val sh = resources.displayMetrics.heightPixels
                            val sc = minOf(sw / vw.toFloat(), sh / vh.toFloat())
                            sv.layoutParams = FrameLayout.LayoutParams((vw * sc).toInt(), (vh * sc).toInt(), Gravity.CENTER)
                        }
                    }
                }
            }
            Msg.AUDIO -> {
                val dur = intent.getLongExtra("dur", 0)
                val col = android.widget.LinearLayout(this).apply { orientation = android.widget.LinearLayout.VERTICAL; gravity = Gravity.CENTER }
                val wave = WaveView(this).apply { bind(mid.ifEmpty { path }, Color.WHITE, 0x55FFFFFF) }
                val play = ImageButton(this).apply {
                    setImageResource(R.drawable.ic_play); imageTintList = android.content.res.ColorStateList.valueOf(Color.WHITE)
                    background = accentGradient(dp(40).toFloat()).also { it.shape = GradientDrawable.OVAL }
                }
                val label = TextView(this).apply { setTextColor(0xCCFFFFFF.toInt()); textSize = 14f; gravity = Gravity.CENTER; setPadding(0, dp(14), 0, 0); text = "Pesan suara  " + fmtDur(dur) }
                col.addView(wave, android.widget.LinearLayout.LayoutParams(dp(260), dp(60)))
                col.addView(play, android.widget.LinearLayout.LayoutParams(dp(76), dp(76)).apply { topMargin = dp(28) })
                col.addView(label)
                root.addView(col, FrameLayout.LayoutParams(-1, -1))
                val mp = MediaPlayer().also { player = it }
                try { mp.setDataSource(path); mp.prepare() } catch (_: Exception) { toast("Audio tidak dapat diputar") }
                play.setOnClickListener {
                    if (mp.isPlaying) { mp.pause(); play.setImageResource(R.drawable.ic_play) } else { mp.start(); play.setImageResource(R.drawable.ic_pause); tick(mp, wave) }
                }
                mp.setOnCompletionListener { play.setImageResource(R.drawable.ic_play); wave.progress = 0f }
            }
        }
        val close = ImageButton(this).apply {
            setImageResource(R.drawable.ic_close); imageTintList = android.content.res.ColorStateList.valueOf(Color.WHITE); setBackgroundColor(Color.TRANSPARENT)
            setOnClickListener { finish() }
        }
        root.addView(close, FrameLayout.LayoutParams(dp(48), dp(48), Gravity.TOP or Gravity.START).apply { topMargin = dp(8); leftMargin = dp(8) })
        close.insets(top = true, bottom = false)
        if (!once && avatarOf == null && intent.getStringExtra("path") != null) {
            val sv = ImageButton(this).apply {
                setImageResource(R.drawable.ic_download); imageTintList = android.content.res.ColorStateList.valueOf(Color.WHITE); setBackgroundColor(Color.TRANSPARENT)
                setOnClickListener {
                    val m = Msg(mid.ifEmpty { "x" }, "", "", type, intent.getStringExtra("name") ?: "", path, 0, System.currentTimeMillis(), 0, null, false, false, false, "{}", false, 0, 0)
                    kotlin.concurrent.thread { val ok = Save.save(this@ViewerActivity, m); runOnUiThread { toast(if (ok) "Disimpan ke perangkat (folder R,K,A CHAT)" else "Gagal menyimpan") } }
                }
            }
            root.addView(sv, FrameLayout.LayoutParams(dp(48), dp(48), Gravity.TOP or Gravity.END).apply { topMargin = dp(8); rightMargin = dp(8) })
            sv.insets(top = true, bottom = false)
        }
        if (once) root.addView(TextView(this).apply {
            text = "Lihat sekali"; setTextColor(Color.WHITE); textSize = 12.5f; setTypeface(typeface, android.graphics.Typeface.BOLD)
            background = accentGradient(dp(20).toFloat()); setPadding(dp(14), dp(6), dp(14), dp(6))
        }, FrameLayout.LayoutParams(-2, -2, Gravity.TOP or Gravity.CENTER_HORIZONTAL).apply { topMargin = dp(60) })
    }

    private fun tick(mp: MediaPlayer, w: WaveView) {
        w.postDelayed({
            if (isFinishing) return@postDelayed
            try { if (mp.isPlaying) { w.progress = mp.currentPosition.toFloat() / mp.duration.coerceAtLeast(1); tick(mp, w) } } catch (_: Exception) {}
        }, 100)
    }

    override fun onDestroy() {
        try { player?.release() } catch (_: Exception) {}
        if (intent.getBooleanExtra("once", false)) MediaHub.stop()
        tmp?.delete()
        super.onDestroy()
    }
}

