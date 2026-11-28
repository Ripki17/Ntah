package id.my.rkadesign.rkachat

import android.content.Context
import android.content.Intent
import android.content.res.ColorStateList
import android.graphics.Color
import android.graphics.drawable.AnimatedImageDrawable
import android.graphics.drawable.GradientDrawable
import android.graphics.ImageDecoder
import android.net.Uri
import android.view.Gravity
import android.view.View
import android.widget.LinearLayout
import android.widget.TextView
import androidx.core.graphics.ColorUtils
import id.my.rkadesign.rkachat.databinding.ItemMsgBinding
import com.google.android.material.bottomsheet.BottomSheetDialog
import org.json.JSONObject
import java.io.File

/** Pesan interaktif ala WhatsApp Business (tombol balas, tombol tautan, daftar menu, footer) dan tampilan stiker. */
object Inter {
    fun parse(body: String): JSONObject? = try { JSONObject(body) } catch (_: Exception) { null }

    fun bindInteractive(b: ItemMsgBinding, m: Msg, acc: Int, tText: Int, tSub: Int, out: Boolean, selecting: Boolean) {
        val ctx = b.root.context
        val j = parse(m.body)
        b.body.visibility = View.VISIBLE
        b.body.text = android.text.SpannableString(j?.optString("text") ?: m.body).also { Links.apply(it, out) }; Links.attach(b.body)
        val footer = j?.optString("footer").orEmpty()
        if (footer.isNotEmpty()) { b.iFooter.visibility = View.VISIBLE; b.iFooter.text = footer; b.iFooter.setTextColor(tSub) }
        b.iBtns.removeAllViews()
        val btns = j?.optJSONArray("btns"); val list = j?.optJSONObject("list")
        val items = ArrayList<Triple<String, Boolean, () -> Unit>>()   // judul, ikon-tautan, aksi
        if (btns != null) for (i in 0 until btns.length()) {
            val o = btns.getJSONObject(i); val title = o.optString("t", "Tombol")
            if (o.optString("k") == "url") items.add(Triple(title, true) { open(ctx, o.optString("u")) })
            else items.add(Triple(title, false) { sendReply(m.chat, o.optString("id"), title, m.id) })
        }
        if (list != null) items.add(Triple(list.optString("btn", "Lihat menu"), false) { showList(ctx, m.chat, list, m.id) })
        if (items.isEmpty()) return
        b.iBtns.visibility = View.VISIBLE
        for ((t, isUrl, act) in items) {
            b.iBtns.addView(View(ctx).apply { setBackgroundColor(ColorUtils.setAlphaComponent(tSub, 60)) }, LinearLayout.LayoutParams(-1, 1))
            b.iBtns.addView(TextView(ctx).apply {
                text = t; textSize = 14.5f; setTypeface(typeface, android.graphics.Typeface.BOLD); gravity = Gravity.CENTER
                setTextColor(if (out) Color.WHITE else acc); includeFontPadding = false
                setPadding(ctx.dp(8), ctx.dp(12), ctx.dp(8), ctx.dp(12))
                if (isUrl) setCompoundDrawablesRelativeWithIntrinsicBounds(androidx.core.content.ContextCompat.getDrawable(ctx, R.drawable.ic_share)?.mutate()?.apply { setTint(if (out) Color.WHITE else acc); setBounds(0, 0, ctx.dp(16), ctx.dp(16)) }, null, null, null).also { compoundDrawablePadding = ctx.dp(6) }
                val tv = android.util.TypedValue(); ctx.theme.resolveAttribute(android.R.attr.selectableItemBackground, tv, true); setBackgroundResource(tv.resourceId)
                setOnClickListener { if (!selecting) act() }
            }, LinearLayout.LayoutParams(-1, -2))
        }
    }

    private fun sendReply(chat: String, id: String, title: String, mid: String) {
        if (id.isBlank()) return
        if (Repo.contact(chat)?.tp == true) Chat.sendCallback(chat, title, id, mid) else Chat.sendText(chat, id, null)
    }

    private fun open(ctx: Context, url: String) {
        if (!(url.startsWith("https://") || url.startsWith("http://"))) return
        try { ctx.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) } catch (_: Exception) {}
    }

    private fun showList(ctx: Context, chat: String, list: JSONObject, mid: String) {
        val dlg = BottomSheetDialog(ctx)
        val root = LinearLayout(ctx).apply { orientation = LinearLayout.VERTICAL; setPadding(0, ctx.dp(8), 0, ctx.dp(24)) }
        root.addView(TextView(ctx).apply { text = list.optString("btn", "Menu"); textSize = 19f; setTypeface(typeface, android.graphics.Typeface.BOLD); setTextColor(ctx.getColor(R.color.ck_text)); setPadding(ctx.dp(22), ctx.dp(14), ctx.dp(22), ctx.dp(6)) })
        val secs = list.optJSONArray("sections")
        if (secs != null) for (i in 0 until secs.length()) {
            val s = secs.getJSONObject(i)
            root.addView(TextView(ctx).apply { text = s.optString("t").uppercase(); textSize = 11.5f; letterSpacing = 0.1f; setTypeface(typeface, android.graphics.Typeface.BOLD); setTextColor(ctx.accent()); setPadding(ctx.dp(22), ctx.dp(16), ctx.dp(22), ctx.dp(4)) })
            val rows = s.optJSONArray("rows") ?: continue
            for (k in 0 until rows.length()) {
                val r = rows.getJSONObject(k)
                root.addView(LinearLayout(ctx).apply {
                    orientation = LinearLayout.VERTICAL; setPadding(ctx.dp(22), ctx.dp(11), ctx.dp(22), ctx.dp(11))
                    val tv = android.util.TypedValue(); ctx.theme.resolveAttribute(android.R.attr.selectableItemBackground, tv, true); setBackgroundResource(tv.resourceId)
                    addView(TextView(ctx).apply { text = r.optString("t"); textSize = 15.5f; setTypeface(typeface, android.graphics.Typeface.BOLD); setTextColor(ctx.getColor(R.color.ck_text)) })
                    val d = r.optString("d")
                    if (d.isNotEmpty()) addView(TextView(ctx).apply { text = d; textSize = 13f; setTextColor(ctx.getColor(R.color.ck_text2)) })
                    setOnClickListener { dlg.dismiss(); sendReply(chat, r.optString("id"), r.optString("t"), mid) }
                })
            }
        }
        dlg.setContentView(android.widget.ScrollView(ctx).apply { addView(root) }); dlg.show()
    }

    fun bindSticker(b: ItemMsgBinding, m: Msg, onTap: (Msg) -> Unit, onLong: (Msg) -> Unit, selecting: Boolean) {
        val iv = b.stickerView; iv.visibility = View.VISIBLE
        val ctx = b.root.context
        val sz = (ctx.resources.displayMetrics.density * 150).toInt()
        iv.layoutParams = iv.layoutParams.apply { width = sz; height = sz }
        val f = m.media?.let { File(it) }
        if (f != null && f.exists()) try {
            val d = ImageDecoder.decodeDrawable(ImageDecoder.createSource(f))
            iv.setImageDrawable(d); if (d is AnimatedImageDrawable) { d.repeatCount = AnimatedImageDrawable.REPEAT_INFINITE; d.start() }
        } catch (_: Exception) { iv.setImageBitmap(Bitmaps.load(f.absolutePath, 400)) }
        iv.setOnClickListener { if (selecting) onTap(m) else Stickers.offerSave(ctx, m) }
        iv.setOnLongClickListener { onLong(m); true }
    }
}
