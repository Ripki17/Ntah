package id.my.rkadesign.rkachat

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.text.Selection
import android.text.Spannable
import android.text.Spanned
import android.text.TextPaint
import android.text.style.ClickableSpan
import android.util.Patterns
import android.view.MotionEvent
import android.widget.TextView

/** Tautan di dalam pesan: berwarna biru, bergaris bawah, dan membuka browser saat diketuk. */
object Links {
    private class MentionSpan(val handle: String, val color: Int) : ClickableSpan() {
        override fun onClick(v: android.view.View) { Net.profileLookup(handle) }
        override fun updateDrawState(ds: TextPaint) { ds.color = color; ds.isUnderlineText = true }
    }

    private class UrlSpan(val url: String, val color: Int) : ClickableSpan() {
        override fun onClick(v: android.view.View) {
            val u = if (url.contains("://")) url else "https://$url"
            try { v.context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(u)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) } catch (_: Exception) { v.context.toast("Tidak ada aplikasi untuk membuka tautan") }
        }
        override fun updateDrawState(ds: TextPaint) { ds.color = color; ds.isUnderlineText = true }
    }

    /** [onAccent]: gelembung keluar berlatar ungu, jadi pakai biru muda agar terbaca. */
    fun apply(sp: android.text.SpannableString, onAccent: Boolean) {
        if (!Prefs.linkPreviewsEnabled) return
        val color = if (onAccent) 0xFF9CC2FF.toInt() else 0xFF1A73E8.toInt()
        val m = Patterns.WEB_URL.matcher(sp)
        while (m.find()) {
            var end = m.end(); while (end > m.start() && sp[end - 1] in ".,;:!?)") end--
            if (end - m.start() < 4) continue
            sp.setSpan(UrlSpan(sp.substring(m.start(), end), color), m.start(), end, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
        }
        // @username and @full-user-id are exact lookups; they do not add a contact
        // until the user confirms from the preview dialog.
        val mentions = Regex("(?<![A-Za-z0-9_.-])@([A-Za-z0-9_.-]{3,100})")
        mentions.findAll(sp.toString()).forEach { match ->
            val start = match.range.first
            val end = match.range.last + 1
            if (sp.getSpans(start, end, ClickableSpan::class.java).isEmpty()) {
                sp.setSpan(MentionSpan(match.groupValues[1], color), start, end, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
            }
        }
    }

    /** Hanya ketukan pada tautan yang ditangani; ketukan lain tetap diteruskan (pilih/tekan lama pesan). */
    fun attach(tv: TextView) {
        tv.setOnTouchListener { v, e ->
            val t = v as TextView; val text = t.text as? Spanned ?: return@setOnTouchListener false
            if (e.action != MotionEvent.ACTION_DOWN && e.action != MotionEvent.ACTION_UP) return@setOnTouchListener false
            val x = e.x.toInt() - t.totalPaddingLeft + t.scrollX; val y = e.y.toInt() - t.totalPaddingTop + t.scrollY
            val l = t.layout ?: return@setOnTouchListener false
            val line = l.getLineForVertical(y); val off = l.getOffsetForHorizontal(line, x.toFloat())
            if (x < 0 || x > l.getLineRight(line)) return@setOnTouchListener false
            val spans = text.getSpans(off, off, ClickableSpan::class.java)
            if (spans.isEmpty()) return@setOnTouchListener false
            if (e.action == MotionEvent.ACTION_UP && e.eventTime - e.downTime < 450) spans[0].onClick(t)
            true
        }
    }
}
