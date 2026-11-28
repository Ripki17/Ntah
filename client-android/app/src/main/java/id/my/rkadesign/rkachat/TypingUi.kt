package id.my.rkadesign.rkachat

import android.content.Context
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.SystemClock
import android.view.Gravity
import android.view.View
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import androidx.recyclerview.widget.RecyclerView
import kotlin.math.PI
import kotlin.math.sin

/** Tiga titik yang memantul (indikator mengetik ala WhatsApp). */
class TypingDotsView(c: Context) : View(c) {
    private val p = Paint(Paint.ANTI_ALIAS_FLAG)
    init { p.color = c.getColor(R.color.ck_text2) }
    override fun onMeasure(w: Int, h: Int) { setMeasuredDimension(context.dp(40), context.dp(20)) }
    override fun onDraw(cv: Canvas) {
        val t = SystemClock.uptimeMillis() / 1000f; val r = context.dp(3.5f); val gap = context.dp(11).toFloat()
        for (i in 0..2) {
            val ph = (sin(2 * PI * (t * 1.25f - i * 0.17f)).toFloat() + 1) / 2f
            p.alpha = (90 + 165 * ph).toInt()
            cv.drawCircle(context.dp(7) + i * gap, height / 2f - ph * context.dp(4), r * (0.85f + 0.25f * ph), p)
        }
        postInvalidateOnAnimation()
    }
}

private fun Context.dp(v: Float) = (v * resources.displayMetrics.density)

fun typingView(c: Context): LinearLayout = LinearLayout(c).apply {
    orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
    layoutParams = RecyclerView.LayoutParams(-2, -2).apply { setMargins(c.dp(10), c.dp(4), c.dp(10), c.dp(8)) }
    setPadding(c.dp(16), c.dp(10), c.dp(16), c.dp(10))
    background = GradientDrawable().apply { cornerRadii = floatArrayOf(c.dp(20).toFloat(), c.dp(20).toFloat(), c.dp(20).toFloat(), c.dp(20).toFloat(), c.dp(20).toFloat(), c.dp(20).toFloat(), c.dp(6).toFloat(), c.dp(6).toFloat()); setColor(c.getColor(R.color.ck_in)); setStroke(c.dp(1), c.getColor(R.color.ck_divider)) }
}

fun bindTyping(box: LinearLayout, it: Item.Typing) {
    val c = box.context; box.removeAllViews()
    if (it.who.isNotEmpty()) box.addView(TextView(c).apply { text = it.who; textSize = 12.5f; setTypeface(typeface, Typeface.BOLD); setTextColor(c.accent()); setPadding(0, 0, c.dp(8), 0) })
    if (it.rec) {
        box.addView(ImageView(c).apply { setImageResource(R.drawable.ic_mic); imageTintList = android.content.res.ColorStateList.valueOf(0xFFE5484D.toInt()) }, LinearLayout.LayoutParams(c.dp(18), c.dp(18)))
        box.addView(TextView(c).apply { text = "  sedang merekam suara"; textSize = 13.5f; setTextColor(c.getColor(R.color.ck_text2)) })
        box.addView(TypingDotsView(c))
    } else box.addView(TypingDotsView(c))
}
