package id.my.rkadesign.rkachat

import android.content.Context
import android.content.res.ColorStateList
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.text.InputType
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.widget.EditText
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import androidx.core.content.ContextCompat
import androidx.core.graphics.ColorUtils
import com.google.android.material.bottomsheet.BottomSheetDialog

/** Pembangun tampilan bersama untuk layar-layar baru: kartu, tombol, baris menu, lembar bawah. Semua melengkung dan seragam. */
object UiKit {
    fun round(color: Int, radiusDp: Int, ctx: Context, stroke: Int = 0): GradientDrawable = GradientDrawable().apply {
        setColor(color); cornerRadius = ctx.dp(radiusDp).toFloat(); if (stroke != 0) setStroke(ctx.dp(1), stroke)
    }

    fun ripple(v: View) {
        val tv = TypedValue(); v.context.theme.resolveAttribute(android.R.attr.selectableItemBackground, tv, true); v.foreground = ContextCompat.getDrawable(v.context, tv.resourceId)
    }

    fun title(ctx: Context, text: String, sizeSp: Float = 20f) = TextView(ctx).apply { this.text = text; textSize = sizeSp; setTypeface(typeface, Typeface.BOLD); setTextColor(ctx.getColor(R.color.ck_text)) }
    fun body(ctx: Context, text: String, sizeSp: Float = 14f) = TextView(ctx).apply { this.text = text; textSize = sizeSp; setTextColor(ctx.getColor(R.color.ck_text2)); setLineSpacing(ctx.dp(2).toFloat(), 1f) }
    fun section(ctx: Context, text: String) = TextView(ctx).apply {
        this.text = text.uppercase(); textSize = 11.5f; letterSpacing = 0.1f; setTypeface(typeface, Typeface.BOLD); setTextColor(ctx.accent()); setPadding(ctx.dp(4), ctx.dp(18), 0, ctx.dp(8))
    }

    /** Tombol utama berwarna aksen, melengkung penuh. */
    fun primary(ctx: Context, text: String, color: Int = ctx.accent(), onClick: () -> Unit) = TextView(ctx).apply {
        this.text = text; textSize = 15.5f; setTypeface(typeface, Typeface.BOLD); setTextColor(android.graphics.Color.WHITE); gravity = Gravity.CENTER
        background = round(color, 26, ctx); setOnClickListener { onClick() }
        layoutParams = LinearLayout.LayoutParams(-1, ctx.dp(52))
    }

    /** Tombol sekunder: isi lembut berwarna aksen. */
    fun soft(ctx: Context, text: String, color: Int = ctx.accent(), onClick: () -> Unit) = TextView(ctx).apply {
        this.text = text; textSize = 14.5f; setTypeface(typeface, Typeface.BOLD); setTextColor(color); gravity = Gravity.CENTER
        background = round(ColorUtils.setAlphaComponent(color, 30), 22, ctx); setOnClickListener { onClick() }
        layoutParams = LinearLayout.LayoutParams(-1, ctx.dp(46))
    }

    fun field(ctx: Context, hint: String, text: String = "", multi: Boolean = false, number: Boolean = false, max: Int = 0) = EditText(ctx).apply {
        this.hint = hint; setText(text); textSize = 15.5f
        setTextColor(ctx.getColor(R.color.ck_text)); setHintTextColor(ctx.getColor(R.color.ck_text2))
        inputType = when { number -> InputType.TYPE_CLASS_NUMBER; multi -> InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_MULTI_LINE or InputType.TYPE_TEXT_FLAG_CAP_SENTENCES; else -> InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_SENTENCES }
        if (multi) { minLines = 3; gravity = Gravity.TOP or Gravity.START } else { maxLines = 1 }
        if (max > 0) filters = arrayOf(android.text.InputFilter.LengthFilter(max))
        background = round(ctx.getColor(R.color.ck_chip), 16, ctx, ctx.getColor(R.color.ck_divider)); setPadding(ctx.dp(14), ctx.dp(12), ctx.dp(14), ctx.dp(12))
        layoutParams = LinearLayout.LayoutParams(-1, -2).apply { bottomMargin = ctx.dp(10) }
    }

    /** Baris menu: ikon dalam petak lembut, judul, keterangan, dan akhiran opsional (mis. sakelar atau tanda panah). */
    fun row(ctx: Context, icon: Int, title: String, sub: String = "", tint: Int = ctx.accent(), trailing: View? = null, onClick: (() -> Unit)? = null): LinearLayout = LinearLayout(ctx).apply {
        orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL; setPadding(ctx.dp(14), ctx.dp(12), ctx.dp(14), ctx.dp(12))
        background = round(ctx.getColor(R.color.ck_chip), 20, ctx)
        val tile = android.widget.FrameLayout(ctx).apply { background = round(ColorUtils.setAlphaComponent(tint, 38), 14, ctx) }
        tile.addView(ImageView(ctx).apply { setImageResource(icon); imageTintList = ColorStateList.valueOf(tint) }, android.widget.FrameLayout.LayoutParams(ctx.dp(22), ctx.dp(22), Gravity.CENTER))
        addView(tile, LinearLayout.LayoutParams(ctx.dp(44), ctx.dp(44)))
        val tx = LinearLayout(ctx).apply { orientation = LinearLayout.VERTICAL; setPadding(ctx.dp(14), 0, ctx.dp(8), 0) }
        tx.addView(TextView(ctx).apply { text = title; textSize = 15.5f; setTypeface(typeface, Typeface.BOLD); setTextColor(ctx.getColor(R.color.ck_text)) })
        if (sub.isNotEmpty()) tx.addView(TextView(ctx).apply { text = sub; textSize = 12.5f; setTextColor(ctx.getColor(R.color.ck_text2)) })
        addView(tx, LinearLayout.LayoutParams(0, -2, 1f))
        trailing?.let { addView(it) }
        if (onClick != null) { setOnClickListener { onClick() }; ripple(this) }
        layoutParams = LinearLayout.LayoutParams(-1, -2).apply { bottomMargin = ctx.dp(8) }
    }

    fun chevron(ctx: Context) = ImageView(ctx).apply { setImageResource(R.drawable.ic_chevron); imageTintList = ColorStateList.valueOf(ctx.getColor(R.color.ck_text2)); layoutParams = LinearLayout.LayoutParams(ctx.dp(20), ctx.dp(20)) }

    /** Lembar bawah standar: judul + isi yang bisa digulir. Mengembalikan kotak isi. */
    fun sheet(ctx: Context, title: String, sub: String = "", build: (LinearLayout, BottomSheetDialog) -> Unit): BottomSheetDialog {
        val dlg = BottomSheetDialog(ctx)
        val box = LinearLayout(ctx).apply { orientation = LinearLayout.VERTICAL; setPadding(ctx.dp(20), ctx.dp(10), ctx.dp(20), ctx.dp(26)) }
        box.addView(title(ctx, title), LinearLayout.LayoutParams(-1, -2).apply { topMargin = ctx.dp(6); bottomMargin = ctx.dp(if (sub.isEmpty()) 12 else 2) })
        if (sub.isNotEmpty()) box.addView(body(ctx, sub, 13.5f), LinearLayout.LayoutParams(-1, -2).apply { bottomMargin = ctx.dp(14) })
        build(box, dlg)
        dlg.setContentView(android.widget.ScrollView(ctx).apply { addView(box) })
        dlg.window?.setSoftInputMode(android.view.WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE)
        dlg.show()
        return dlg
    }

    /** Lembar lampiran ringkas: ikon bulat + judul, 4 per baris. */
    fun attachGrid(ctx: Context, title: String, items: List<Triple<Int, String, () -> Unit>>, footer: String? = null) {
        val dlg = BottomSheetDialog(ctx)
        val box = LinearLayout(ctx).apply { orientation = LinearLayout.VERTICAL; setPadding(ctx.dp(16), ctx.dp(8), ctx.dp(16), ctx.dp(24)) }
        box.addView(title(ctx, title, 18f).apply { setPadding(ctx.dp(8), ctx.dp(10), 0, ctx.dp(10)) })
        for (chunk in items.chunked(4)) {
            val row = LinearLayout(ctx).apply { orientation = LinearLayout.HORIZONTAL; setPadding(0, ctx.dp(6), 0, ctx.dp(6)) }
            for ((icon, label, go) in chunk) {
                val cell = LinearLayout(ctx).apply { orientation = LinearLayout.VERTICAL; gravity = Gravity.CENTER_HORIZONTAL; setPadding(0, ctx.dp(6), 0, ctx.dp(6)); setOnClickListener { dlg.dismiss(); go() } }
                val tile = android.widget.FrameLayout(ctx).apply { background = round(ColorUtils.setAlphaComponent(ctx.accent(), 36), 28, ctx) }
                tile.addView(ImageView(ctx).apply { setImageResource(icon); imageTintList = ColorStateList.valueOf(ctx.accent()) }, android.widget.FrameLayout.LayoutParams(ctx.dp(26), ctx.dp(26), Gravity.CENTER))
                cell.addView(tile, LinearLayout.LayoutParams(ctx.dp(56), ctx.dp(56)))
                cell.addView(TextView(ctx).apply { text = label; textSize = 12.5f; gravity = Gravity.CENTER; maxLines = 1; setTextColor(ctx.getColor(R.color.ck_text)); setPadding(0, ctx.dp(6), 0, 0) })
                row.addView(cell, LinearLayout.LayoutParams(0, -2, 1f))
            }
            repeat(4 - chunk.size) { row.addView(View(ctx), LinearLayout.LayoutParams(0, 1, 1f)) }
            box.addView(row)
        }
        if (footer != null) box.addView(body(ctx, footer, 12.5f).apply { setPadding(ctx.dp(8), ctx.dp(14), ctx.dp(8), 0) })
        dlg.setContentView(box); dlg.show()
    }

    /** Lembar lampiran terkelompok, mengikuti pola menu +: media, interaksi, produktivitas, lalu alat. */
    fun attachSections(ctx: Context, title: String, sections: List<Pair<String, List<Triple<Int, String, () -> Unit>>>>, footer: String? = null) {
        val dlg = BottomSheetDialog(ctx)
        val box = LinearLayout(ctx).apply { orientation = LinearLayout.VERTICAL; setPadding(ctx.dp(16), ctx.dp(8), ctx.dp(16), ctx.dp(24)) }
        box.addView(title(ctx, title, 18f).apply { setPadding(ctx.dp(8), ctx.dp(10), 0, ctx.dp(8)) })
        for ((heading, items) in sections) {
            if (items.isEmpty()) continue
            box.addView(section(ctx, heading))
            for (chunk in items.chunked(3)) {
                val row = LinearLayout(ctx).apply { orientation = LinearLayout.HORIZONTAL; setPadding(0, ctx.dp(3), 0, ctx.dp(3)) }
                for ((icon, label, go) in chunk) {
                    val cell = LinearLayout(ctx).apply {
                        orientation = LinearLayout.VERTICAL; gravity = Gravity.CENTER_HORIZONTAL
                        setPadding(ctx.dp(3), ctx.dp(7), ctx.dp(3), ctx.dp(7))
                        setOnClickListener { dlg.dismiss(); go() }; ripple(this)
                    }
                    val tile = android.widget.FrameLayout(ctx).apply { background = round(ColorUtils.setAlphaComponent(ctx.accent(), 34), 18, ctx) }
                    tile.addView(ImageView(ctx).apply { setImageResource(icon); imageTintList = ColorStateList.valueOf(ctx.accent()) }, android.widget.FrameLayout.LayoutParams(ctx.dp(25), ctx.dp(25), Gravity.CENTER))
                    cell.addView(tile, LinearLayout.LayoutParams(ctx.dp(50), ctx.dp(50)))
                    cell.addView(TextView(ctx).apply { text = label; textSize = 11.5f; gravity = Gravity.CENTER; maxLines = 2; setTextColor(ctx.getColor(R.color.ck_text)); setPadding(0, ctx.dp(5), 0, 0) })
                    row.addView(cell, LinearLayout.LayoutParams(0, -2, 1f))
                }
                repeat(3 - chunk.size) { row.addView(View(ctx), LinearLayout.LayoutParams(0, 1, 1f)) }
                box.addView(row)
            }
        }
        if (footer != null) box.addView(body(ctx, footer, 12f).apply { setPadding(ctx.dp(8), ctx.dp(12), ctx.dp(8), 0) })
        dlg.setContentView(android.widget.ScrollView(ctx).apply { addView(box) })
        dlg.show()
    }

    fun rupiah(n: Long): String = "Rp" + java.text.NumberFormat.getNumberInstance(java.util.Locale("id", "ID")).format(n)

    /** Pemilih tanggal lalu jam; hasilnya waktu epoch (ms). Menolak waktu yang sudah lewat. */
    fun pickDateTime(ctx: Context, minAheadMs: Long = 60_000, title: String = "", onPick: (Long) -> Unit) {
        val cal = java.util.Calendar.getInstance().apply { add(java.util.Calendar.HOUR_OF_DAY, 1); set(java.util.Calendar.MINUTE, 0) }
        val dp = android.app.DatePickerDialog(ctx, { _, y, m, d ->
            android.app.TimePickerDialog(ctx, { _, h, mi ->
                val c = java.util.Calendar.getInstance().apply { set(y, m, d, h, mi, 0); set(java.util.Calendar.MILLISECOND, 0) }
                if (c.timeInMillis < System.currentTimeMillis() + minAheadMs) ctx.toast("Pilih waktu yang akan datang") else onPick(c.timeInMillis)
            }, cal.get(java.util.Calendar.HOUR_OF_DAY), 0, true).apply { if (title.isNotEmpty()) setTitle(title) }.show()
        }, cal.get(java.util.Calendar.YEAR), cal.get(java.util.Calendar.MONTH), cal.get(java.util.Calendar.DAY_OF_MONTH))
        dp.datePicker.minDate = System.currentTimeMillis() - 1000
        if (title.isNotEmpty()) dp.setTitle(title)
        dp.show()
    }

    fun fmtWhen(ts: Long): String = java.text.SimpleDateFormat("EEE, d MMM yyyy HH:mm", java.util.Locale("id", "ID")).format(java.util.Date(ts))
}

/** Diagram batang sederhana (mis. pengikut baru per hari). */
class BarChart(ctx: Context, private val vals: IntArray, private val color: Int) : View(ctx) {
    private val p = android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG)
    private val t = android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG).apply { textSize = ctx.dp(10).toFloat(); textAlign = android.graphics.Paint.Align.CENTER; this.color = ctx.getColor(R.color.ck_text2) }
    override fun onDraw(c: android.graphics.Canvas) {
        if (vals.isEmpty()) return
        val max = maxOf(1, vals.max()); val gap = dp(4).toFloat(); val w = (width - gap * (vals.size - 1)) / vals.size
        val base = height - dp(16).toFloat(); val hMax = base - dp(14)
        for (i in vals.indices) {
            val h = maxOf(dp(3).toFloat(), hMax * vals[i] / max); val x = i * (w + gap)
            p.color = androidx.core.graphics.ColorUtils.setAlphaComponent(color, if (vals[i] > 0) 255 else 70)
            c.drawRoundRect(x, base - h, x + w, base, dp(4).toFloat(), dp(4).toFloat(), p)
            if (vals[i] > 0) c.drawText(vals[i].toString(), x + w / 2, base - h - dp(3), t)
        }
        c.drawText("14 hari lalu", dp(34).toFloat(), height - dp(2).toFloat(), t); c.drawText("hari ini", width - dp(22).toFloat(), height - dp(2).toFloat(), t)
    }
}
