package id.my.rkadesign.rkachat

import android.app.Application
import android.content.Context
import android.content.res.Configuration
import android.graphics.*
import android.net.Uri
import android.os.Bundle
import kotlinx.coroutines.launch
import androidx.lifecycle.repeatOnLifecycle
import androidx.lifecycle.lifecycleScope
import android.util.AttributeSet
import android.util.LruCache
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.inputmethod.InputMethodManager
import android.widget.EditText
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import androidx.appcompat.app.AppCompatDelegate
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.fragment.app.Fragment
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import java.io.ByteArrayOutputStream
import java.io.File
import java.text.SimpleDateFormat
import java.util.*

class ChatApp : Application() {
    override fun onCreate() {
        super.onCreate()
        Prefs.init(this)
        Repo.init(this)
        AppBoot.init(this)
        applyNightMode()
        CallManager.init(this)
        registerActivityLifecycleCallbacks(object : ActivityLifecycleCallbacks {
            private val h = android.os.Handler(android.os.Looper.getMainLooper())
            private val goIdle = Runnable { if (AppState.started == 0) Net.setActive(false) }
            override fun onActivityStarted(a: android.app.Activity) { AppState.started++; AppState.current = a; h.removeCallbacks(goIdle); if (AppState.started == 1) { Net.setActive(true); Lock.onForeground() } }
            override fun onActivityStopped(a: android.app.Activity) { AppState.started--; if (AppState.started == 0) { Lock.onBackground(); h.removeCallbacks(goIdle); h.postDelayed(goIdle, 600) } }
            override fun onActivityCreated(a: android.app.Activity, s: Bundle?) {}
            override fun onActivityResumed(a: android.app.Activity) {}
            override fun onActivityPaused(a: android.app.Activity) {}
            override fun onActivitySaveInstanceState(a: android.app.Activity, o: Bundle) {}
            override fun onActivityDestroyed(a: android.app.Activity) {}
        })
        if (Prefs.onboarded) { Net.start(this); Push.init(this) }
    }
}

object AppState { @Volatile var started = 0; @Volatile var current: android.app.Activity? = null; val foreground get() = started > 0 }

fun applyNightMode() = AppCompatDelegate.setDefaultNightMode(
    when (Prefs.theme) { 1 -> AppCompatDelegate.MODE_NIGHT_NO; 2 -> AppCompatDelegate.MODE_NIGHT_YES; else -> AppCompatDelegate.MODE_NIGHT_FOLLOW_SYSTEM }
)

open class BaseActivity : AppCompatActivity() {
    private var authCb: (() -> Unit)? = null
    private var authFail: (() -> Unit)? = null
    private var cover: android.view.View? = null
    private val authLauncher = registerForActivityResult(androidx.activity.result.contract.ActivityResultContracts.StartActivityForResult()) { r ->
        Lock.inAuth = false
        val cb = authCb; authCb = null; val fail = authFail; authFail = null
        if (r.resultCode == RESULT_OK) { if (cb != null) cb() else { Lock.unlocked = true; hideCover() } }
        else if (cb == null) moveTaskToBack(true) else fail?.invoke()
    }

    /** Minta konfirmasi kunci layar perangkat (PIN, pola, atau sidik jari) sebelum tindakan sensitif. */
    fun requestAuth(title: String, onFail: (() -> Unit)? = null, onOk: () -> Unit) {
        val i = Lock.intent(this, title, "Konfirmasi dengan kunci layar perangkatmu") ?: run { onOk(); return }
        authCb = onOk; authFail = onFail; Lock.inAuth = true; authLauncher.launch(i)
    }
    private fun promptUnlock() {
        val i = Lock.intent(this, "Buka R,K,A CHAT", "Gunakan kunci layar atau sidik jari") ?: run { Prefs.appLock = false; hideCover(); return }
        authCb = null; Lock.inAuth = true; authLauncher.launch(i)
    }
    private fun hideCover() { cover?.let { (it.parent as? android.view.ViewGroup)?.removeView(it) }; cover = null }
    override fun onStart() {
        super.onStart()
        if (this is CallActivity || this is SplashActivity) return
        if (Lock.need()) {
            if (cover == null) { cover = Lock.cover(this) { promptUnlock() }; (window.decorView as android.view.ViewGroup).addView(cover, android.view.ViewGroup.LayoutParams(-1, -1)) }
            if (!Lock.inAuth) promptUnlock()
        } else hideCover()
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        if (Prefs.secureScreen) window.setFlags(android.view.WindowManager.LayoutParams.FLAG_SECURE, android.view.WindowManager.LayoutParams.FLAG_SECURE)
        theme.applyStyle(Palette.accentStyles[Prefs.accent.coerceIn(0, 5)], true)
        WindowCompat.setDecorFitsSystemWindows(window, false)
        super.onCreate(savedInstanceState)
        val wPx = resources.displayMetrics.widthPixels
        if (wPx > dp(760)) { window.setLayout(dp(720), android.view.ViewGroup.LayoutParams.MATCH_PARENT); window.setGravity(Gravity.CENTER_HORIZONTAL) }
        val night = isNight()
        WindowCompat.getInsetsController(window, window.decorView).apply { isAppearanceLightStatusBars = !night; isAppearanceLightNavigationBars = !night }
        if (this !is SplashActivity) MiniBar(this).attach()
        lifecycleScope.launch { repeatOnLifecycle(androidx.lifecycle.Lifecycle.State.STARTED) { Overlay.queue.collect { Overlay.render(this@BaseActivity, it) } } }
    }
}

fun Context.isNight() = (resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES
fun Context.dp(v: Int) = (v * resources.displayMetrics.density).toInt()
fun View.dp(v: Int) = context.dp(v)
fun Context.attr(a: Int): Int { val tv = TypedValue(); theme.resolveAttribute(a, tv, true); return tv.data }
fun Context.accent() = attr(androidx.appcompat.R.attr.colorPrimary)
fun Context.toast(s: String) = Toaster.show(this, s)
fun Fragment.toast(s: String) = requireContext().toast(s)

/** Padding mengikuti insets sistem (status bar/nav bar/keyboard) tanpa menimpa konten. */
fun View.insets(top: Boolean = true, bottom: Boolean = true, ime: Boolean = false) {
    val l = paddingLeft; val t = paddingTop; val r = paddingRight; val b = paddingBottom
    ViewCompat.setOnApplyWindowInsetsListener(this) { v, w ->
        val types = WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout() or (if (ime) WindowInsetsCompat.Type.ime() else 0)
        val i = w.getInsets(types)
        v.setPadding(l + i.left, t + (if (top) i.top else 0), r + i.right, b + (if (bottom) i.bottom else 0))
        WindowInsetsCompat.CONSUMED
    }
    ViewCompat.requestApplyInsets(this)
}

fun hideKeyboard(v: View) { (v.context.getSystemService(Context.INPUT_METHOD_SERVICE) as InputMethodManager).hideSoftInputFromWindow(v.windowToken, 0) }

private val idLocale = Locale("id", "ID")
fun fmtClock(ts: Long): String = SimpleDateFormat("HH:mm", idLocale).format(Date(ts))
private fun dayStart(ts: Long): Long { val c = Calendar.getInstance(); c.timeInMillis = ts; c.set(Calendar.HOUR_OF_DAY, 0); c.set(Calendar.MINUTE, 0); c.set(Calendar.SECOND, 0); c.set(Calendar.MILLISECOND, 0); return c.timeInMillis }
fun dayDiff(ts: Long) = ((dayStart(System.currentTimeMillis()) - dayStart(ts)) / 86400000L).toInt()
fun fmtListTime(ts: Long): String = when (val d = dayDiff(ts)) { 0 -> fmtClock(ts); 1 -> "Kemarin"; else -> SimpleDateFormat("dd/MM/yy", idLocale).format(Date(ts)) }
fun fmtDateHeader(ts: Long): String = when (dayDiff(ts)) { 0 -> "Hari ini"; 1 -> "Kemarin"; else -> SimpleDateFormat("d MMMM yyyy", idLocale).format(Date(ts)) }
fun fmtSeen(ts: Long): String = if (ts == 0L) "offline" else "terakhir dilihat " + when (dayDiff(ts)) { 0 -> "hari ini " + fmtClock(ts); 1 -> "kemarin " + fmtClock(ts); else -> SimpleDateFormat("d MMM HH:mm", idLocale).format(Date(ts)) }
fun fmtDur(ms: Long): String { val s = (ms / 1000).toInt(); return "%d:%02d".format(s / 60, s % 60) }

fun msgPreview(m: Msg): String = when {
    m.deleted -> "Pesan ini telah dihapus"
    m.once != 0 && m.type != Msg.TEXT -> (when (m.type) { Msg.IMAGE -> "Foto"; Msg.VIDEO -> "Video"; else -> "Pesan suara" }) + " sekali lihat"
    m.type == Msg.IMAGE -> "Foto"
    m.type == Msg.STICKER -> "Stiker"
    m.type == Msg.RICH -> Rich.preview(m)
    m.type == Msg.INTERACTIVE -> Inter.parse(m.body)?.optString("text", "Pesan")?.lineSequence()?.firstOrNull { it.isNotBlank() } ?: "Pesan"
    m.type == Msg.VIDEO -> "Video " + fmtDur(m.dur)
    m.type == Msg.AUDIO -> "Pesan suara " + fmtDur(m.dur)
    m.type == Msg.FILE -> m.body.ifEmpty { "Berkas" }
    else -> CallTag.strip(m.body).removePrefix("[sys]")
}

/** ikon vektor kecil untuk pratinjau pesan (pengganti emoji) */
fun previewIcon(m: Msg): Int = when {
    m.deleted -> R.drawable.ic_block
    m.once != 0 && m.type != Msg.TEXT -> R.drawable.ic_once
    m.type == Msg.IMAGE || m.type == Msg.STICKER -> R.drawable.ic_image
    m.type == Msg.VIDEO -> R.drawable.ic_videocam
    m.type == Msg.AUDIO -> R.drawable.ic_mic
    m.type == Msg.FILE -> R.drawable.ic_file
    CallTag.kind(m.body) == 1 -> R.drawable.ic_call
    CallTag.kind(m.body) == 2 -> R.drawable.ic_call_end
    else -> 0
}

fun Context.input(title: String, hint: String, initial: String = "", ok: String = "OK", onOk: (String) -> Unit) {
    val et = EditText(this).apply { setText(initial); this.hint = hint; setSingleLine(); setSelection(text.length) }
    val box = android.widget.FrameLayout(this).apply { setPadding(dp(24), dp(8), dp(24), 0); addView(et) }
    MaterialAlertDialogBuilder(this).setTitle(title).setView(box).setPositiveButton(ok) { _, _ -> onOk(et.text.toString().trim()) }.setNegativeButton("Batal", null).show()
}

object Bitmaps {
    private val cache = object : LruCache<String, Bitmap>(24 * 1024 * 1024) { override fun sizeOf(k: String, v: Bitmap) = v.byteCount }

    fun load(path: String, max: Int): Bitmap? {
        val f = File(path); if (!f.exists()) return null
        val key = path + f.lastModified() + max
        cache.get(key)?.let { return it }
        return try {
            val o = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            BitmapFactory.decodeFile(path, o)
            var s = 1; while (o.outWidth / s > max * 2 || o.outHeight / s > max * 2) s *= 2
            val b = BitmapFactory.decodeFile(path, BitmapFactory.Options().apply { inSampleSize = s })
            b?.also { cache.put(key, it) }
        } catch (_: Exception) { null }
    }

    fun saveScaled(ctx: Context, uri: Uri, out: File, max: Int): Boolean = try {
        val bytes = ctx.contentResolver.openInputStream(uri)!!.use { it.readBytes() }
        val o = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeByteArray(bytes, 0, bytes.size, o)
        var s = 1; while (o.outWidth / s > max * 2 || o.outHeight / s > max * 2) s *= 2
        var b = BitmapFactory.decodeByteArray(bytes, 0, bytes.size, BitmapFactory.Options().apply { inSampleSize = s })!!
        val ratio = max.toFloat() / maxOf(b.width, b.height)
        if (ratio < 1f) b = Bitmap.createScaledBitmap(b, (b.width * ratio).toInt(), (b.height * ratio).toInt(), true)
        out.outputStream().use { b.compress(Bitmap.CompressFormat.JPEG, 80, it) }
        true
    } catch (_: Exception) { false }

    fun thumbBytes(path: String, size: Int): ByteArray {
        val b = load(path, size) ?: throw IllegalStateException()
        val r = size.toFloat() / maxOf(b.width, b.height)
        val t = if (r < 1f) Bitmap.createScaledBitmap(b, (b.width * r).toInt(), (b.height * r).toInt(), true) else b
        val bo = ByteArrayOutputStream(); t.compress(Bitmap.CompressFormat.JPEG, 70, bo); return bo.toByteArray()
    }
}

class AvatarView @JvmOverloads constructor(c: Context, a: AttributeSet? = null) : View(c, a) {
    private val p = Paint(Paint.ANTI_ALIAS_FLAG)
    private val ringP = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE }
    private val dotP = Paint(Paint.ANTI_ALIAS_FLAG)
    private var name = ""; private var color = 0xFF00A884.toInt(); private var photo: String? = null
    private var iconRes = 0; var ringColor = 0; var showOnline = false

    fun bindContact(c: Contact, ring: Int = 0, online: Boolean = false) {
        val col = when (c.id) { BOT_ASISTEN -> 0xFF128C7E.toInt(); else -> c.color }
        bind(c.name, col, c.photo, if (c.isGroup) R.drawable.ic_group else 0, ring, online)
    }
    private fun readable(c: Int): Int {
        val hsv = FloatArray(3); Color.colorToHSV(c, hsv)
        if (hsv[2] > 0.82f) hsv[2] = 0.82f
        if (hsv[1] < 0.45f) hsv[1] = 0.55f          // buang warna pucat agar teks putih terbaca
        val lum = androidx.core.graphics.ColorUtils.calculateLuminance(Color.HSVToColor(hsv))
        if (lum > 0.32) hsv[2] *= 0.72f
        return Color.HSVToColor(hsv)
    }
    fun bind(n: String, col0: Int, ph: String?, icon: Int = 0, ring: Int = 0, online: Boolean = false) {
        val col = readable(col0)
        name = n; color = col; photo = ph; iconRes = icon; ringColor = ring; showOnline = online; invalidate()
    }

    override fun onDraw(cv: Canvas) {
        val w = width.toFloat(); val h = height.toFloat(); val r = minOf(w, h) / 2f
        val inset = if (ringColor != 0) dp(3).toFloat() else 0f
        val ir = r - inset
        val bmp = photo?.let { Bitmaps.load(it, 192) }
        if (bmp != null) {
            val sh = BitmapShader(bmp, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP)
            val sc = (2 * ir) / minOf(bmp.width, bmp.height)
            val m = Matrix(); m.setScale(sc, sc); m.postTranslate(w / 2 - bmp.width * sc / 2, h / 2 - bmp.height * sc / 2)
            sh.setLocalMatrix(m); p.shader = sh
            cv.drawCircle(w / 2, h / 2, ir, p); p.shader = null
        } else {
            p.shader = LinearGradient(0f, 0f, w, h, color, Palette.accent2(color), Shader.TileMode.CLAMP)
            cv.drawCircle(w / 2, h / 2, ir, p); p.shader = null
            if (iconRes != 0) {
                val d = androidx.core.content.ContextCompat.getDrawable(context, iconRes)!!.mutate()
                d.setTint(Color.WHITE); val s = (ir * 1.0f).toInt()
                d.setBounds((w / 2 - s / 2).toInt(), (h / 2 - s / 2).toInt(), (w / 2 + s / 2).toInt(), (h / 2 + s / 2).toInt()); d.draw(cv)
            } else {
                p.color = Color.WHITE; p.textSize = ir * 0.95f; p.textAlign = Paint.Align.CENTER; p.isFakeBoldText = true
                val t = name.trim().firstOrNull()?.uppercase() ?: "?"
                cv.drawText(t, w / 2, h / 2 - (p.descent() + p.ascent()) / 2, p); p.isFakeBoldText = false
            }
        }
        if (ringColor != 0) { ringP.color = ringColor; ringP.strokeWidth = dp(2).toFloat(); cv.drawCircle(w / 2, h / 2, r - ringP.strokeWidth / 2, ringP) }
        if (showOnline) {
            val rr = r * 0.2f; val cx = w - rr - dp(1); val cy = h - rr - dp(1)
            dotP.color = attrBg(); cv.drawCircle(cx, cy, rr + dp(2), dotP); dotP.color = 0xFF25D366.toInt(); cv.drawCircle(cx, cy, rr, dotP)
        }
    }
    private fun attrBg() = context.getColor(R.color.ck_bg)
}


/** Toast kustom R,K,A CHAT: kapsul melayang di atas layar, senada dengan tema. */
object Toaster {
    private val h = android.os.Handler(android.os.Looper.getMainLooper())
    private var cur: View? = null
    private var hide: Runnable? = null

    fun show(ctx: Context, msg: String) {
        val a = AppState.current
        if (a == null || a.isFinishing) { Toast.makeText(ctx.applicationContext, msg, Toast.LENGTH_SHORT).show(); return }
        h.post {
            val root = a.window.decorView.findViewById<android.view.ViewGroup>(android.R.id.content) ?: return@post
            cur?.let { (it.parent as? android.view.ViewGroup)?.removeView(it) }; hide?.let { h.removeCallbacks(it) }
            val night = a.isNight()
            val tv = TextView(a).apply {
                text = msg; textSize = 14f; setTextColor(0xFFFFFFFF.toInt()); maxLines = 3; gravity = Gravity.CENTER_VERTICAL
                setTypeface(typeface, android.graphics.Typeface.BOLD)
                val g = android.graphics.drawable.GradientDrawable(android.graphics.drawable.GradientDrawable.Orientation.LEFT_RIGHT,
                    if (night) intArrayOf(0xFF2E2A63.toInt(), 0xFF3A2D7A.toInt()) else intArrayOf(0xFF1F1750.toInt(), 0xFF3B2A8C.toInt()))
                g.cornerRadius = a.dp(26).toFloat(); background = g
                setPadding(a.dp(20), a.dp(13), a.dp(20), a.dp(13)); elevation = a.dp(10).toFloat()
                compoundDrawablePadding = a.dp(10)
                val dot = android.graphics.drawable.GradientDrawable().apply { shape = android.graphics.drawable.GradientDrawable.OVAL; setColor(0xFFFF7AB8.toInt()); setSize(a.dp(8), a.dp(8)) }
                setCompoundDrawablesRelativeWithIntrinsicBounds(dot, null, null, null)
            }
            val top = (ViewCompat.getRootWindowInsets(a.window.decorView)?.getInsets(WindowInsetsCompat.Type.systemBars())?.top ?: a.dp(24)) + a.dp(14)
            val lp = android.widget.FrameLayout.LayoutParams(android.view.ViewGroup.LayoutParams.WRAP_CONTENT, android.view.ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.TOP or Gravity.CENTER_HORIZONTAL)
            lp.topMargin = top; lp.leftMargin = a.dp(24); lp.rightMargin = a.dp(24)
            tv.alpha = 0f; tv.translationY = -a.dp(18).toFloat(); root.addView(tv, lp); cur = tv
            tv.animate().alpha(1f).translationY(0f).setDuration(220).start()
            val r = Runnable { tv.animate().alpha(0f).translationY(-a.dp(14).toFloat()).setDuration(200).withEndAction { (tv.parent as? android.view.ViewGroup)?.removeView(tv); if (cur === tv) cur = null }.start() }
            hide = r; h.postDelayed(r, 2400)
        }
    }
}

/** Gambar avatar sebagai Bitmap (untuk notifikasi). */
object AvatarRender {
    fun bitmap(ctx: Context, c: Contact, px: Int): Bitmap {
        val v = AvatarView(ctx); v.bindContact(c)
        v.measure(View.MeasureSpec.makeMeasureSpec(px, View.MeasureSpec.EXACTLY), View.MeasureSpec.makeMeasureSpec(px, View.MeasureSpec.EXACTLY))
        v.layout(0, 0, px, px)
        val b = Bitmap.createBitmap(px, px, Bitmap.Config.ARGB_8888); v.draw(Canvas(b)); return b
    }
}
