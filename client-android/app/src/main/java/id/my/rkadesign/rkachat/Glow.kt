package id.my.rkadesign.rkachat

import android.content.Context
import android.graphics.*
import android.graphics.drawable.Drawable
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.text.SpannableStringBuilder
import android.text.Spanned
import android.text.style.ImageSpan
import android.widget.TextView
import androidx.core.content.ContextCompat
import java.util.WeakHashMap
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.min
import kotlin.math.sin

/** Pemicu animasi ringan untuk lencana emas yang "menyala" (tiap ~33 ms, hanya selama ada TextView yang terlihat). */
object Glow {
    private val views = WeakHashMap<TextView, Boolean>()
    private val h = Handler(Looper.getMainLooper())
    private var running = false
    private val tick = object : Runnable {
        override fun run() {
            var any = false
            for (v in views.keys.toList()) if (v.isAttachedToWindow && v.visibility == android.view.View.VISIBLE) { v.invalidate(); any = true }
            if (any) h.postDelayed(this, 33) else running = false
        }
    }
    fun register(tv: TextView) { views[tv] = true; if (!running) { running = true; h.post(tick) } }
}

/** Lencana verifikasi emas dengan halo berdenyut, kilau yang menyapu, dan kerlip bintang. */
class GlowSealDrawable(ctx: Context, private val sizePx: Int) : Drawable() {
    private val seal = ContextCompat.getDrawable(ctx, R.drawable.ic_verified)!!.mutate()
    private val halo = Paint(Paint.ANTI_ALIAS_FLAG)
    private val shine = Paint(Paint.ANTI_ALIAS_FLAG)
    private val star = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.WHITE }
    private val clip = Path()
    init { setBounds(0, 0, sizePx, sizePx) }

    override fun getIntrinsicWidth() = sizePx
    override fun getIntrinsicHeight() = sizePx

    override fun draw(c: Canvas) {
        val b = bounds; val cx = b.exactCenterX(); val cy = b.exactCenterY(); val base = min(b.width(), b.height()) / 2f
        val t = (SystemClock.uptimeMillis() % 2600L) / 2600f
        val pulse = ((sin(2 * PI * t) + 1) / 2).toFloat()
        // halo
        halo.shader = RadialGradient(cx, cy, base, intArrayOf(Color.argb((70 + 110 * pulse).toInt(), 255, 200, 40), Color.argb((30 * pulse).toInt(), 255, 180, 0), Color.TRANSPARENT), floatArrayOf(0.35f, 0.7f, 1f), Shader.TileMode.CLAMP)
        c.drawCircle(cx, cy, base, halo)
        // lencana
        val r = base * (0.62f + 0.05f * pulse)
        seal.setBounds((cx - r).toInt(), (cy - r).toInt(), (cx + r).toInt(), (cy + r).toInt()); seal.draw(c)
        // kilau menyapu pada awal siklus
        if (t < 0.42f) {
            val p = t / 0.42f; val x = cx - r + 2 * r * p
            c.save(); clip.reset(); clip.addCircle(cx, cy, r * 0.96f, Path.Direction.CW); c.clipPath(clip)
            shine.shader = LinearGradient(x - r * 0.35f, cy - r, x + r * 0.35f, cy + r, intArrayOf(Color.TRANSPARENT, Color.argb(190, 255, 255, 255), Color.TRANSPARENT), null, Shader.TileMode.CLAMP)
            c.rotate(18f, cx, cy); c.drawRect(x - r * 0.5f, cy - r * 1.4f, x + r * 0.5f, cy + r * 1.4f, shine); c.restore()
        }
        // kerlip bintang
        for (i in 0..1) {
            val ph = (t + i * 0.5f) % 1f; val a = sin(PI * ph).toFloat().coerceIn(0f, 1f)
            if (a <= 0.05f) continue
            val ang = (i * 130 + 40) * PI / 180; val sx = cx + cos(ang).toFloat() * base * 0.82f; val sy = cy - sin(ang).toFloat() * base * 0.82f; val sr = base * 0.22f * a
            star.alpha = (255 * a).toInt(); c.drawPath(starPath(sx, sy, sr), star)
        }
    }

    private fun starPath(x: Float, y: Float, r: Float): Path = Path().apply {
        moveTo(x, y - r); quadTo(x, y, x + r, y); quadTo(x, y, x, y + r); quadTo(x, y, x - r, y); quadTo(x, y, x, y - r); close()
    }

    override fun setAlpha(a: Int) {}
    override fun setColorFilter(f: ColorFilter?) {}
    @Suppress("OVERRIDE_DEPRECATION") override fun getOpacity() = PixelFormat.TRANSLUCENT
}

/** Menampilkan lencana verifikasi emas tepat di samping teks (panggil setelah teks diatur). [glow]: efek menyala animasi. */
fun TextView.verified(on: Boolean, glow: Boolean = false) {
    setCompoundDrawablesRelative(null, null, null, null)
    if (!on) return
    val d: Drawable = if (glow) GlowSealDrawable(context, (textSize * 1.5f).toInt()) else (ContextCompat.getDrawable(context, R.drawable.ic_verified)?.mutate() ?: return)
    val sz = if (glow) (textSize * 1.45f).toInt() else (textSize * 1.1f).toInt()
    d.setBounds(0, 0, sz, sz)
    val sb = SpannableStringBuilder(text.toString().trimEnd()).append("  ")
    sb.setSpan(CenterSpan(d), sb.length - 1, sb.length, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
    text = sb
    if (glow) Glow.register(this)
}

/** Lencana sesuai akun: Asisten R,K,A CHAT = emas statis, akun terverifikasi (pengembang) = emas menyala. */
fun TextView.verifiedFor(c: Contact?) {
    when {
        c == null -> verified(false)
        c.id == BOT_ASISTEN -> verified(true)
        c.ver -> verified(true, glow = true)
        else -> verified(false)
    }
}

/** ImageSpan yang sejajar tepat di tengah tinggi huruf teks. */
class CenterSpan(d: Drawable) : ImageSpan(d) {
    override fun getSize(paint: Paint, text: CharSequence?, start: Int, end: Int, fm: Paint.FontMetricsInt?): Int {
        val b = drawable.bounds
        return b.right
    }
    override fun draw(c: Canvas, text: CharSequence?, start: Int, end: Int, x: Float, top: Int, y: Int, bottom: Int, paint: Paint) {
        val fm = paint.fontMetricsInt
        val mid = y + (fm.ascent + fm.descent) / 2f
        c.save(); c.translate(x, mid - drawable.bounds.height() / 2f); drawable.draw(c); c.restore()
    }
}

/** Banner emas bercahaya untuk teks resmi di profil akun terverifikasi. */
class GoldBanner(ctx: Context, private val msg: String) : android.view.View(ctx) {
    private val p = Paint(Paint.ANTI_ALIAS_FLAG)
    private val tp = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0xFF3B2A00.toInt(); typeface = Typeface.DEFAULT_BOLD; textSize = 14.5f * ctx.resources.displayMetrics.scaledDensity }
    private val seal = GlowSealDrawable(ctx, (30 * ctx.resources.displayMetrics.density).toInt())
    private val d = ctx.resources.displayMetrics.density
    private var layout: android.text.StaticLayout? = null
    override fun onMeasure(w: Int, h: Int) {
        val width = MeasureSpec.getSize(w)
        val tw = (width - 84 * d).toInt().coerceAtLeast(50)
        layout = android.text.StaticLayout.Builder.obtain(msg, 0, msg.length, android.text.TextPaint(tp), tw).build()
        setMeasuredDimension(width, (layout!!.height + 28 * d).toInt().coerceAtLeast((58 * d).toInt()))
    }
    override fun onDraw(c: Canvas) {
        val t = (SystemClock.uptimeMillis() % 3200L) / 3200f
        val r = RectF(0f, 0f, width.toFloat(), height.toFloat()); val rad = 18 * d
        p.shader = LinearGradient(0f, 0f, width.toFloat(), height.toFloat(), intArrayOf(0xFFFFE27A.toInt(), 0xFFF5B301.toInt(), 0xFFFFD54A.toInt()), null, Shader.TileMode.CLAMP)
        c.drawRoundRect(r, rad, rad, p)
        c.save(); val path = Path().apply { addRoundRect(r, rad, rad, Path.Direction.CW) }; c.clipPath(path)
        val x = -width * 0.3f + width * 1.6f * t
        p.shader = LinearGradient(x - 60 * d, 0f, x + 60 * d, 0f, intArrayOf(Color.TRANSPARENT, Color.argb(150, 255, 255, 255), Color.TRANSPARENT), null, Shader.TileMode.CLAMP)
        c.drawRect(r, p); c.restore()
        c.save(); c.translate(12 * d, (height - 30 * d) / 2f); seal.draw(c); c.restore()
        val l = layout ?: return
        c.save(); c.translate(54 * d, (height - l.height) / 2f); l.draw(c); c.restore()
        postInvalidateOnAnimation()
    }
}
