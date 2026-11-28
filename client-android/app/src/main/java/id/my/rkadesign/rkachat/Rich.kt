package id.my.rkadesign.rkachat

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.content.res.ColorStateList
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Typeface
import android.view.Gravity
import android.view.View
import android.widget.FrameLayout
import android.widget.EditText
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.RadioButton
import android.widget.RadioGroup
import android.widget.CheckBox
import androidx.core.graphics.ColorUtils
import id.my.rkadesign.rkachat.databinding.ItemMsgBinding
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.ConcurrentHashMap

/** Latar baris poling: jalur lembut + isi sepanjang persentase suara. */
private class FillBg(val trackColor: Int, val fillColor: Int, val r: Float, val frac: Float) : android.graphics.drawable.Drawable() {
    private val p = Paint(Paint.ANTI_ALIAS_FLAG)
    override fun draw(c: android.graphics.Canvas) {
        val b = android.graphics.RectF(bounds)
        p.color = trackColor; c.drawRoundRect(b, r, r, p)
        if (frac > 0f) { val f = android.graphics.RectF(b.left, b.top, b.left + maxOf(b.height(), b.width() * frac), b.bottom); p.color = fillColor; c.drawRoundRect(f, r, r, p) }
    }
    override fun setAlpha(a: Int) {}
    override fun setColorFilter(cf: android.graphics.ColorFilter?) {}
    @Deprecated("Deprecated in Java") override fun getOpacity() = android.graphics.PixelFormat.TRANSLUCENT
}

/** Pesan kaya (jenis 7): poling, daftar tugas bersama, dan pesanan toko. Isi pesan tetap; status hidup disimpan server dan disiarkan lewat "rich". */
object Rich {
    private val states = ConcurrentHashMap<String, JSONObject>()
    private val asked = ConcurrentHashMap<String, Long>()
    private val sp get() = Prefs.accountPreferences("rich")
    private fun cacheKey(id: String) = "${Prefs.myId}:$id"

    fun state(id: String): JSONObject? {
        val key = cacheKey(id)
        return states[key] ?: sp.getString(id, null)?.let { try { JSONObject(it).also { j -> states[key] = j } } catch (_: Exception) { null } }
    }
    fun onState(id: String, st: JSONObject) { states[cacheKey(id)] = st; sp.edit().putString(id, st.toString()).apply(); Repo.notifyChange() }
    fun onList(a: JSONArray) { for (i in 0 until a.length()) { val o = a.getJSONObject(i); val id = o.getString("id"); val st = o.getJSONObject("st"); states[cacheKey(id)] = st; sp.edit().putString(id, st.toString()).apply() }; Repo.notifyChange() }
    fun ensure(id: String) {
        val key = cacheKey(id)
        val t = System.currentTimeMillis(); if ((asked[key] ?: 0) + 20000 > t) return; asked[key] = t
        Net.sendRaw(JSONObject().put("t", "rich_get").put("ids", JSONArray().put(id)))
    }
    private fun act(id: String, o: JSONObject) { Net.sendRaw(o.put("t", "rich_act").put("id", id)) }

    fun parse(body: String): JSONObject? = try { JSONObject(body) } catch (_: Exception) { null }

    /** Universal Rich shell label; semantic message types remain unchanged for actions and sync. */
    fun headerLabel(m: Msg): String = when (m.type) {
        Msg.TEXT -> when (CallTag.kind(m.body)) { 1 -> "CALL EVENT"; 2 -> "CALL ENDED"; else -> if (m.body.startsWith("[sys]")) "SYSTEM NOTICE" else "MESSAGE" }
        Msg.IMAGE -> "PHOTO"
        Msg.VIDEO -> "VIDEO"
        Msg.AUDIO -> "VOICE"
        Msg.FILE -> "DOCUMENT"
        Msg.STICKER -> "STICKER"
        Msg.INTERACTIVE -> "INTERACTIVE"
        Msg.RICH -> "RICH CARD"
        else -> "MESSAGE"
    }

    /** Ordinary text also uses the universal Rich renderer instead of the legacy bare TextView path. */
    fun bindPlainText(b: ItemMsgBinding, m: Msg, rawText: String, tText: Int, tSub: Int, onAccent: Boolean, highlight: String = "") {
        val ctx = b.root.context
        b.iBtns.removeAllViews()
        b.iBtns.visibility = View.GONE
        b.body.visibility = View.VISIBLE
        b.body.setTypeface(null, Typeface.NORMAL)
        b.body.textSize = 15.5f
        b.body.setTextColor(tText)
        b.body.setPadding(0, ctx.dp(3), 0, ctx.dp(1))
        b.body.setLineSpacing(ctx.dp(2).toFloat(), 1.02f)
        val styled = richInlineText(rawText, tText, onAccent)
        if (highlight.isNotBlank()) {
            var at = styled.toString().indexOf(highlight, 0, true)
            while (at >= 0) {
                styled.setSpan(android.text.style.BackgroundColorSpan(0x99FFD54F.toInt()), at, at + highlight.length, android.text.Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
                at = styled.toString().indexOf(highlight, at + highlight.length, true)
            }
        }
        val finalText = android.text.SpannableString(styled)
        Links.apply(finalText, onAccent)
        b.body.text = finalText
        Links.attach(b.body)
        b.iFooter.text = "TEKS · RKA RICH MESSAGE"
        b.iFooter.setTextColor(tSub)
        b.iFooter.visibility = View.VISIBLE
    }

    private fun richInlineText(source: String, textColor: Int, onAccent: Boolean): android.text.SpannableStringBuilder {
        val result = android.text.SpannableStringBuilder()
        val lines = source.replace("\r\n", "\n").replace('\r', '\n').split('\n')
        val token = Regex("""(`[^`\n]+`|\*\*[^*\n]+\*\*|~~[^~\n]+~~|(?<!\*)\*[^*\n]+\*(?!\*))""")
        lines.forEachIndexed { lineIndex, original ->
            val line = original
            val quote = line.startsWith("> ")
            val content = if (quote) line.drop(2) else line
            val bullet = content.startsWith("- ") || content.startsWith("• ")
            val numbered = Regex("^\\d{1,2}[.)]\\s+").find(content)
            val normalized = when { bullet -> "• " + content.drop(2); numbered != null -> content; else -> content }
            val lineStart = result.length
            var cursor = 0
            token.findAll(normalized).forEach { match ->
                if (match.range.first > cursor) result.append(normalized.substring(cursor, match.range.first))
                val raw = match.value
                val kind = when { raw.startsWith("**") -> "bold"; raw.startsWith("~~") -> "strike"; raw.startsWith("`") -> "code"; else -> "italic" }
                val inner = when (kind) { "bold" -> raw.substring(2, raw.length - 2); "strike", "code" -> raw.substring(1, raw.length - 1); else -> raw.substring(1, raw.length - 1) }
                val start = result.length
                result.append(inner)
                val end = result.length
                when (kind) {
                    "bold" -> result.setSpan(android.text.style.StyleSpan(Typeface.BOLD), start, end, android.text.Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
                    "italic" -> result.setSpan(android.text.style.StyleSpan(Typeface.ITALIC), start, end, android.text.Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
                    "strike" -> result.setSpan(android.text.style.StrikethroughSpan(), start, end, android.text.Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
                    "code" -> {
                        result.setSpan(android.text.style.TypefaceSpan("monospace"), start, end, android.text.Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
                        result.setSpan(android.text.style.BackgroundColorSpan(if (onAccent) 0x33202A35 else 0x182C5870), start, end, android.text.Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
                    }
                }
                cursor = match.range.last + 1
            }
            if (cursor < normalized.length) result.append(normalized.substring(cursor))
            val lineEnd = result.length
            if (quote && lineEnd > lineStart) {
                result.setSpan(android.text.style.QuoteSpan(if (onAccent) 0xFFD7F7F1.toInt() else 0xFF39B9A6.toInt()), lineStart, lineEnd, android.text.Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
            }
            if (lineIndex != lines.lastIndex) result.append("\n")
        }
        return result
    }

    fun preview(m: Msg): String { val j = parse(m.body) ?: return "Pesan"; return when (j.optString("k").ifBlank { j.optString("_rkaType", j.optString("type")) }) {
        "poll", "poll_snapshot" -> "Poling: " + j.optString("question", j.optString("q")); "event", "event_invitation" -> "Acara: " + j.optString("title"); "form", "flow_message" -> "Formulir: " + j.optString("title"); "survey" -> "Survei: " + j.optString("title"); "quiz" -> "Kuis: " + j.optString("title"); "reminder" -> "Pengingat: " + j.optString("title"); "bot_feedback" -> "Penilaian bot"; "rich_card" -> "Kartu: " + j.optString("title"); "carousel", "carousel_message" -> "Carousel: " + j.optString("title"); "tasks" -> "Daftar tugas: " + j.optString("title").ifEmpty { "tanpa judul" }; "order" -> "Pesanan dari " + j.optString("buyer", "pembeli"); "music_message" -> "Musik: " + j.optString("title"); "audio_sticker_message" -> "Stiker bersuara"; "question_message" -> "Pertanyaan: " + j.optString("question"); "comment_message" -> "Komentar: " + j.optString("text"); "status_prompt_message" -> "Prompt status"; "motion_photo" -> "Motion photo"; "sticker_annotation" -> "Anotasi media"; "question_response_message" -> "Jawaban pertanyaan"; "status_question_answer_message" -> "Jawaban status"; "status_quoted_message" -> "Kutipan status"; "poll_add_option_message" -> "Usulan opsi polling"; "ai_prompt_suggestions" -> "Saran prompt AI"; "ai_sources_card" -> "Sumber AI"; "ai_media_collection" -> "Koleksi media AI"; "ai_reel_collection" -> "Koleksi video"; "ai_artifact_card" -> "Artefak AI"; "ai_progress_plan" -> "Progres AI"; "ai_feedback_message" -> "Feedback AI"; "event_response" -> "Respons acara"; "ai_rich_map" -> "Peta AI"; "ai_rich_table" -> "Tabel AI"; "ai_rich_code" -> "Kode AI"; "ai_rich_latex" -> "Matematika AI"; "ai_image_grid" -> "Grid gambar AI"; "ai_inline_image" -> "Gambar inline AI"; "ai_dynamic_chart" -> "Grafik AI"; "study_quiz" -> "Kuis belajar"; "bot_workflow_card" -> "Workflow bot"; "approval_request" -> "Permintaan persetujuan"; "approval_response" -> "Respons persetujuan"; "workflow_step_update" -> "Pembaruan langkah"; "code_diff_card" -> "Perubahan kode"; "voice_transcription_card" -> "Transkripsi audio"; "collaborative_canvas_snapshot" -> "Canvas kolaboratif"; "automation_recipe_card" -> "Resep otomatisasi"; "spoiler_message" -> "Pesan spoiler"; "request_phone_number_message" -> "Permintaan nomor telepon"; "request_location_message" -> "Permintaan lokasi"; "newsletter_follower_invite_message" -> "Undangan channel"; "payment_request" -> "Permintaan pembayaran"; "payment_reminder_message" -> "Pengingat tagihan"; "split_payment_summary_message" -> "Ringkasan pembagian biaya"; "call_log_message" -> "Riwayat panggilan"; "status_add_yours_message" -> "Add Yours · Prompt status"; "status_notification_message" -> "Aktivitas status"; "status_sticker_interaction_message" -> "Reaksi stiker status"; "request_location_update_message" -> "Pembaruan permintaan lokasi"; "media_annotation_card" -> "Anotasi media"; "video_end_card" -> "Kartu akhir video"; "instant_image_message" -> "Foto instan"; "instant_video_message" -> "Video instan"; "group_mention_card" -> "Mention grup"; "bot_forwarded_card" -> "Ringkasan terusan bot"; "newsletter_admin_profile_card" -> "Profil admin channel"; "newsletter_admin_invite_card", "newsletter_admin_invite" -> "Undangan admin channel"; "scheduled_call_update_card" -> "Pembaruan jadwal panggilan"; "event_cover_card" -> "Cover acara"; "generic_extension" -> "Ekstensi developer"; else -> "Pesan" } }

    // ---------------------------------------------------------------- tampilan gelembung
    fun bind(b: ItemMsgBinding, m: Msg, acc: Int, tText: Int, tSub: Int, out: Boolean, selecting: Boolean, onTap: (Msg) -> Unit) {
        val ctx = b.root.context; val j = parse(m.body)
        ensure(m.id)
        b.iBtns.removeAllViews(); b.iBtns.visibility = View.VISIBLE
        b.body.visibility = View.VISIBLE; b.body.setTypeface(null, Typeface.BOLD); b.body.textSize = 15.5f; b.iFooter.visibility = View.VISIBLE; b.iFooter.setTextColor(tSub)
        if (j == null) { b.body.text = "Pesan tidak dapat ditampilkan"; b.iBtns.visibility = View.GONE; b.iFooter.visibility = View.GONE; return }
        val st = state(m.id)
        when (j.optString("k").ifEmpty { j.optString("_rkaType", j.optString("type")) }) {
            "html_app", "game_card" -> bindHtmlApp(ctx, b, j, tText, tSub, selecting)
            "poll", "poll_creation" -> bindPoll(ctx, b, m, j, st, acc, tText, tSub, out, selecting)
            "event", "scheduled_call_creation", "event_invitation" -> bindEvent(ctx, b, m, j, st, acc, tText, tSub, out, selecting)
            "form", "flow_message" -> bindForm(ctx, b, m, j, st, acc, tText, tSub, out, selecting)
            "contact" -> bindContact(ctx, b, j, tText, tSub)
            "contacts", "contact_bundle" -> bindContacts(ctx, b, j, tText, tSub)
            "tasks", "task", "task_update", "checklist" -> bindTasks(ctx, b, m, j, st, acc, tText, tSub, out, selecting)
            "rich_card", "carousel", "carousel_message", "interactive", "rich_response", "template", "buttons_message", "interactive_message", "native_flow_message" -> bindCards(ctx, b, m, j, st, acc, tText, tSub, out, selecting)
            "list_message" -> bindListMessage(ctx, b, m, j, tText, tSub, out, selecting)
            "buttons_response", "list_response", "interactive_response", "native_flow_response", "template_response", "carousel_response" -> bindStructuredCard(ctx, b, j, tText, tSub, "Respons interaktif", j.optString("label").ifEmpty { j.optString("title", j.optString("text", j.optString("name"))) }, listOf(j.optString("messageId"), j.optString("buttonId", j.optString("rowId", j.optString("cardId")))).filter { it.isNotBlank() }.joinToString(" · "))
            "quiz" -> bindQuiz(ctx, b, m, j, st, acc, tText, tSub, out, selecting)
            "survey" -> bindSurvey(ctx, b, m, j, st, acc, tText, tSub, out, selecting)
            "bot_feedback" -> bindFeedback(ctx, b, m, j, st, acc, tText, tSub, out, selecting)
            "reminder" -> bindReminder(ctx, b, m, j, st, acc, tText, tSub, out, selecting)
            "catalog_message", "product_catalog", "product", "product_variant", "product_collection", "shop_storefront" -> bindCatalog(ctx, b, m, j, st, acc, tText, tSub, out, selecting)
            "album", "media_gallery", "file_bundle", "audio_transcript", "sticker_pack", "sticker_pack_message" -> bindMediaBundle(ctx, b, m, j, acc, tText, tSub)
            "voice_note", "audio_stream", "lottie_sticker" -> bindSingleMedia(ctx, b, m, j, tText, tSub)
            "instant_image_message" -> bindInstantMedia(ctx, b, m, j, tText, tSub, false)
            "instant_video_message" -> bindInstantMedia(ctx, b, m, j, tText, tSub, true)
            "location_card" -> bindMap(ctx, b, j, tText, tSub)
            "route_card" -> bindRouteCard(ctx, b, j, tText, tSub)
            "music_message" -> bindMusicMessage(ctx, b, j, tText, tSub)
            "audio_sticker_message" -> bindAudioStickerMessage(ctx, b, m, j, tText, tSub)
            "conditional_reveal_message" -> bindConditionalReveal(ctx, b, j, tText, tSub)
            "question_message" -> bindQuestionMessage(ctx, b, m, j, tText, tSub, selecting)
            "comment_message" -> bindStructuredCard(ctx, b, j, tText, tSub, "Komentar", j.optString("text", j.optString("comment")), "Pesan target · ${j.optString("targetMessageId")}")
            "status_prompt_message" -> bindStatusPrompt(ctx, b, j, tText, tSub)
            "motion_photo" -> bindMotionPhoto(ctx, b, j, tText, tSub)
            "sticker_annotation" -> bindStickerAnnotation(ctx, b, j, tText, tSub)
            "media_annotation_card" -> bindStickerAnnotation(ctx, b, j, tText, tSub)
            "call_log_message" -> bindStructuredRows(ctx, b, j, tText, tSub, if (j.optBoolean("isVideo")) "Panggilan video" else "Panggilan suara", "${j.optString("outcome").replace('_',' ')} · ${j.optLong("durationSeconds")} detik", j.optJSONArray("participants"))
            "status_add_yours_message" -> bindStatusPrompt(ctx, b, JSONObject().put("title", j.optString("title", "Tambahkan milikmu")).put("prompt", j.optString("prompt")).put("hashtag", j.optString("hashtag")).put("expiresAt", j.optString("expiresAt")), tText, tSub)
            "status_notification_message" -> bindStructuredCard(ctx, b, j, tText, tSub, "Aktivitas status · ${j.optString("notificationType").replace('_',' ')}", j.optString("text", j.optString("actorName")), "Status asal · ${j.optString("originalStatusId")}")
            "status_sticker_interaction_message" -> bindStructuredCard(ctx, b, j, tText, tSub, "Reaksi stiker pada status", j.optString("actorName"), "Status · ${j.optString("statusMessageId")}")
            "request_location_update_message" -> bindStructuredCard(ctx, b, j, tText, tSub, "Permintaan lokasi dibatalkan", j.optString("reason", "Berbagi lokasi tidak dilanjutkan."), "Permintaan · ${j.optString("requestMessageId")}")
            "video_end_card" -> bindVideoEndCard(ctx, b, j, tText, tSub)
            "group_mention_card" -> bindStructuredRows(ctx, b, j, tText, tSub, "Mention grup · visual", j.optString("message"), j.optJSONArray("mentions")?.let { arr -> JSONArray().apply { for (i in 0 until arr.length()) { val item = arr.optJSONObject(i) ?: continue; put(JSONObject().put("label", "@" + item.optString("displayName")).put("value", item.optString("userId"))) } } })
            "bot_forwarded_card" -> bindStructuredCard(ctx, b, j, tText, tSub, "Ringkasan terusan bot · ${j.optString("botName")}", j.optString("summary"), j.optString("sourceLabel"))
            "newsletter_admin_profile_card" -> bindNewsletterAdminProfile(ctx, b, j, tText, tSub)
            "newsletter_admin_invite_card", "newsletter_admin_invite" -> bindStructuredCard(ctx, b, j, tText, tSub, "Undangan tinjauan admin · ${j.optString("channelName")}", j.optString("message", "Undangan untuk meninjau akses admin channel."), "Pengundang · ${j.optString("inviterName")} · Berlaku sampai ${j.optString("expiresAt")} · Tidak otomatis memberi hak admin")
            "scheduled_call_update_card" -> bindStructuredCard(ctx, b, j, tText, tSub, if (j.optString("updateType") == "cancel") "Jadwal panggilan dibatalkan" else "Jadwal panggilan diubah", j.optString("note"), "Waktu baru · ${j.optString("scheduledAt")} · ${j.optString("scheduledCallMessageId")}")
            "event_cover_card" -> bindEventCoverCard(ctx, b, j, tText, tSub)
            "generic_extension" -> bindExtensionCard(ctx, b, j, tText, tSub)
            "question_response_message" -> bindStructuredCard(ctx, b, j, tText, tSub, "Jawaban pertanyaan", j.optString("text", j.optString("responseText")), "Pertanyaan · ${j.optString("questionMessageId")}")
            "status_question_answer_message" -> bindStructuredCard(ctx, b, j, tText, tSub, "Jawaban status", j.optString("text"), "Status asal · ${j.optString("statusMessageId")}")
            "status_quoted_message" -> bindStructuredCard(ctx, b, j, tText, tSub, "Kutipan status", j.optString("text"), "Status asal · ${j.optString("originalStatusId")}")
            "poll_add_option_message" -> bindStructuredCard(ctx, b, j, tText, tSub, "Usulan opsi polling", j.optString("optionText"), "Belum mengubah polling · ${j.optString("pollMessageId")}")
            "ai_prompt_suggestions" -> bindAiPromptSuggestions(ctx, b, m, j, tText, tSub, selecting)
            "ai_rich_map" -> bindAiRichMap(ctx, b, j, tText, tSub)
            "ai_rich_table" -> bindAiRichTable(ctx, b, j, tText, tSub)
            "ai_rich_code" -> bindAiRichCode(ctx, b, j, tText, tSub)
            "ai_rich_latex" -> bindAiRichLatex(ctx, b, j, tText, tSub)
            "ai_image_grid" -> bindAiImageGrid(ctx, b, m, j, acc, tText, tSub)
            "ai_inline_image" -> bindAiInlineImage(ctx, b, m, j, acc, tText, tSub)
            "ai_dynamic_chart" -> bindAiDynamicChart(ctx, b, j, acc, tText, tSub)
            "study_quiz" -> bindStudyQuiz(ctx, b, m, j, st, acc, tText, tSub, selecting)
            "bot_workflow_card" -> bindStructuredRows(ctx, b, j, tText, tSub, j.optString("title", "Workflow bot"), j.optString("description"), j.optJSONArray("steps"))
            "approval_request" -> bindStructuredRows(ctx, b, j, tText, tSub, j.optString("title", "Permintaan persetujuan"), j.optString("details"), j.optJSONArray("choices"))
            "approval_response" -> bindStructuredCard(ctx, b, j, tText, tSub, "Respons persetujuan", j.optString("choiceId"), "Permintaan · ${j.optString("requestMessageId")} · ${j.optString("note")}")
            "workflow_step_update" -> bindStructuredCard(ctx, b, j, tText, tSub, "Pembaruan workflow · ${j.optString("status")}", j.optString("summary"), "Workflow · ${j.optString("workflowId")} · Langkah · ${j.optString("stepId")}")
            "code_diff_card" -> bindCode(ctx, b, JSONObject().put("title", j.optString("title", "Perubahan kode")).put("language", j.optString("language", "diff")).put("code", j.optString("diff")), tText, tSub)
            "voice_transcription_card" -> bindStructuredRows(ctx, b, j, tText, tSub, "Transkripsi audio", j.optString("transcript"), j.optJSONArray("segments"))
            "collaborative_canvas_snapshot" -> bindStructuredRows(ctx, b, j, tText, tSub, "Canvas kolaboratif", j.optString("title", "Snapshot canvas"), j.optJSONArray("elements"))
            "automation_recipe_card" -> bindStructuredRows(ctx, b, j, tText, tSub, j.optString("title", "Resep otomatisasi"), j.optString("trigger"), j.optJSONArray("steps"))
            "spoiler_message" -> bindConditionalReveal(ctx, b, JSONObject().put("title", j.optString("title", "Pesan tersembunyi")).put("preview", j.optString("preview", "Konten disembunyikan sampai kamu membukanya.")).put("content", j.optString("content", j.optString("text"))).put("revealLabel", j.optString("revealLabel", "Buka pesan")), tText, tSub)
            "request_phone_number_message" -> bindStructuredCard(ctx, b, j, tText, tSub, j.optString("title", "Permintaan nomor telepon"), j.optString("message", j.optString("purpose")), "Berbagi bersifat sukarela · tidak mengambil kontak otomatis")
            "request_location_message" -> bindStructuredCard(ctx, b, j, tText, tSub, j.optString("title", "Permintaan lokasi"), j.optString("purpose"), "Hanya berbagi setelah persetujuan · ${j.optInt("expiresInSeconds", 300)} detik")
            "newsletter_follower_invite_message" -> bindStructuredCard(ctx, b, j, tText, tSub, j.optString("channelName", "Undangan channel"), j.optString("description"), "Channel · ${j.optString("channelId")}")
            "payment_request" -> bindStructuredCard(ctx, b, j, tText, tSub, "Permintaan pembayaran · informasi", j.optString("description", "Permintaan pembayaran"), "${j.optString("currency", "IDR")} ${j.optString("amount_minor", j.optString("amountMinor"))} · ${j.optString("provider")} · Referensi ${j.optString("reference", "-")} · RKA tidak memproses transaksi")
            "payment_reminder_message" -> bindStructuredCard(ctx, b, j, tText, tSub, j.optString("title", "Pengingat tagihan"), j.optString("description"), "${j.optString("currency", "IDR")} ${j.optString("amount")} · ${j.optString("dueAt")} · informasi saja")
            "split_payment_summary_message" -> bindStructuredRows(ctx, b, j, tText, tSub, j.optString("title", "Pembagian biaya"), "Total ${j.optString("currency", "IDR")} ${j.optString("totalAmount")} · informasi saja", j.optJSONArray("participants"))
            "ai_sources_card" -> bindStructuredRows(ctx, b, j, tText, tSub, "Sumber & sitasi", j.optString("summary"), j.optJSONArray("sources"))
            "ai_media_collection" -> bindStructuredRows(ctx, b, j, tText, tSub, "Koleksi media AI", j.optString("globalCaption"), j.optJSONArray("items"))
            "ai_reel_collection" -> bindStructuredRows(ctx, b, j, tText, tSub, "Koleksi video", "Reel dari AI", j.optJSONArray("reels"))
            "ai_artifact_card" -> bindStructuredCard(ctx, b, j, tText, tSub, j.optString("title", "Artefak AI"), j.optString("description", j.optString("content")), "${j.optString("artifactType")} · ${j.optString("fileName", j.optString("mediaId"))}")
            "ai_progress_plan" -> bindStructuredRows(ctx, b, j, tText, tSub, "Rencana AI", j.optString("description"), j.optJSONArray("steps"))
            "ai_feedback_message" -> bindStructuredCard(ctx, b, j, tText, tSub, if (j.optString("rating") == "positive") "Feedback positif" else "Masukan AI", j.optString("text"), "${j.optString("rating")} · ${j.optString("targetMessageId")}")
            "event_response" -> bindStructuredCard(ctx, b, j, tText, tSub, when(j.optString("response")){"going"->"Akan hadir";"not_going"->"Tidak hadir";else->"Mungkin hadir"}, j.optString("note"), "Acara · ${j.optString("eventMessageId")} · Tamu +${j.optInt("extraGuestCount",0)}")
            "rich_document" -> bindRichDocument(ctx, b, j, tText, tSub)
            "ai_rich_response" -> bindAiRichResponse(ctx, b, j, tText, tSub)
            "code_block", "code_block_v2" -> bindCode(ctx, b, j, tText, tSub)
            "table", "table_data" -> bindTable(ctx, b, j, tText, tSub)
            "map", "map_data", "location" -> bindMap(ctx, b, j, tText, tSub)
            "latex" -> bindLatex(ctx, b, j, tText, tSub)
            "link_preview" -> bindLinkPreview(ctx, b, j, tText, tSub)
            "rich_text" -> bindRichText(ctx, b, j, tText, tSub)
            "order" -> bindOrder(ctx, b, m, j, st, acc, tText, tSub, out, selecting)
            "story_reply", "status_mention" -> bindStructuredCard(ctx, b, j, tText, tSub,
                if (j.optString("k").ifBlank { j.optString("_rkaType", j.optString("type")) } == "story_reply") "Balasan status" else "Mention status",
                j.optString("text").ifEmpty { j.optString("body", j.optString("caption")) },
                j.optString("storyId").takeIf { it.isNotBlank() }?.let { "Story · $it" } ?: "Status RKA")
            "channel_post", "group_announcement", "community_event" -> bindStructuredCard(ctx, b, j, tText, tSub,
                when (j.optString("k").ifBlank { j.optString("_rkaType", j.optString("type")) }) { "channel_post" -> "Posting channel"; "community_event" -> "Acara komunitas"; else -> "Pengumuman grup" },
                j.optString("body").ifEmpty { j.optString("text", j.optString("description")) },
                j.optString("startsAt").ifEmpty { j.optString("channelName", j.optString("groupName")) })
            "user_profile_card", "shared_profile", "business_profile" -> bindStructuredCard(ctx, b, j, tText, tSub,
                when (j.optString("k").ifBlank { j.optString("_rkaType", j.optString("type")) }) { "business_profile" -> "Profil bisnis"; "shared_profile" -> "Profil dibagikan"; else -> "Kartu profil" },
                j.optString("bio").ifEmpty { j.optString("description", j.optString("about")) },
                listOf(j.optString("username").takeIf { it.isNotBlank() }?.let { "@$it" }, j.optString("website").takeIf { it.isNotBlank() }, j.optString("phone").takeIf { it.isNotBlank() }).filterNotNull().joinToString(" · "))
            "bot_menu", "bot_app_card", "bot_inline_result" -> bindStructuredRows(ctx, b, j, tText, tSub,
                when (j.optString("k").ifBlank { j.optString("_rkaType", j.optString("type")) }) { "bot_menu" -> "Menu bot"; "bot_inline_result" -> "Hasil inline bot"; else -> "Aplikasi bot" },
                j.optString("description").ifEmpty { j.optString("body") },
                j.optJSONArray("items") ?: j.optJSONArray("results") ?: j.optJSONArray("commands"))
            "shipping_update", "invoice", "payment_receipt" -> bindStructuredCard(ctx, b, j, tText, tSub,
                when (j.optString("k").ifBlank { j.optString("_rkaType", j.optString("type")) }) { "shipping_update" -> "Pembaruan pengiriman"; "invoice" -> "Invoice"; else -> "Informasi pembayaran" },
                j.optString("description").ifEmpty { j.optString("status", j.optString("providerStatus")) },
                listOf(j.optString("invoiceNumber").takeIf { it.isNotBlank() }, j.optString("trackingNumber").takeIf { it.isNotBlank() }, j.optString("currency", "IDR") + " " + j.optString("total", j.optString("amount"))).filterNotNull().joinToString(" · ") + " · bukan konfirmasi pembayaran")
            "poll_result", "poll_end", "poll_update", "poll_snapshot" -> bindStructuredRows(ctx, b, j, tText, tSub,
                if (j.optString("k").ifBlank { j.optString("_rkaType", j.optString("type")) } == "poll_end") "Polling ditutup" else "Hasil polling",
                j.optString("question").ifEmpty { j.optString("title") }, j.optJSONArray("options") ?: j.optJSONArray("opts"))
            "button_reply", "list_reply" -> bindStructuredCard(ctx, b, j, tText, tSub,
                if (j.optString("k").ifBlank { j.optString("_rkaType", j.optString("type")) } == "button_reply") "Balasan tombol" else "Pilihan daftar",
                j.optString("text").ifEmpty { j.optString("title", j.optString("selectedLabel")) },
                j.optString("selectedId").takeIf { it.isNotBlank() }?.let { "Pilihan · $it" } ?: "Balasan interaktif")
            "order" -> bindOrder(ctx, b, m, j, st, acc, tText, tSub, out, selecting)
            else -> {
                val rawKind = j.optString("_rkaType", j.optString("type", "Konten"))
                val kind = rawKind.replace('_', ' ')
                val labels = mapOf("button_reply" to "Balasan tombol", "list_reply" to "Pilihan daftar", "group_invite" to "Undangan grup", "channel_invite" to "Undangan channel", "community_invite" to "Undangan komunitas", "channel_post" to "Posting channel", "group_announcement" to "Pengumuman grup", "community_event" to "Acara komunitas", "invoice" to "Invoice", "payment_receipt" to "Informasi pembayaran", "shipping_update" to "Pembaruan pengiriman", "user_profile_card" to "Profil pengguna", "shared_profile" to "Profil dibagikan", "business_profile" to "Profil bisnis", "bot_menu" to "Menu bot", "bot_app_card" to "Aplikasi bot", "bot_inline_result" to "Hasil inline bot", "link_preview" to "Pratinjau tautan", "poll_result" to "Hasil polling", "poll_end" to "Polling ditutup", "location_request" to "Permintaan lokasi", "location_share_end" to "Berbagi lokasi dihentikan", "reaction_summary" to "Ringkasan reaksi", "form_response" to "Jawaban formulir", "message_edit" to "Pesan diperbarui", "message_revoke" to "Pesan ditarik", "thread_info" to "Info utas", "forward_info" to "Info penerusan", "bot_progress" to "Progres bot")
                val heading = j.optString("title").ifEmpty { j.optString("question").ifEmpty { j.optString("q") } }
                val contactLine = listOf(j.optString("displayName"), j.optString("phone", j.optString("phone_e164")), j.optString("email")).filter { it.isNotBlank() }.joinToString(" · ")
                val body = j.optString("body").ifEmpty { j.optString("text").ifEmpty { j.optString("description").ifEmpty { j.optString("code").ifEmpty { j.optString("status").ifEmpty { contactLine } } } } }
                b.body.text = heading.ifEmpty { j.optString("displayName").ifEmpty { labels[rawKind] ?: kind.replaceFirstChar { it.uppercase() } } }
                if (body.isNotBlank()) b.iBtns.addView(TextView(ctx).apply { text = body; textSize = 13.5f; setTextColor(tText); setPadding(ctx.dp(10), ctx.dp(8), ctx.dp(10), ctx.dp(8)); setTextIsSelectable(true) }, LinearLayout.LayoutParams(-1, -2))
                val rows = j.optJSONArray("options") ?: j.optJSONArray("opts") ?: j.optJSONArray("items") ?: j.optJSONArray("contacts") ?: j.optJSONArray("results") ?: j.optJSONArray("commands") ?: j.optJSONArray("reactions")
                if (rows != null) for (i in 0 until minOf(rows.length(), 20)) {
                    val row = rows.opt(i)
                    val label = if (row is JSONObject) row.optString("text").ifEmpty { row.optString("title").ifEmpty { row.optString("label").ifEmpty { row.optString("name").ifEmpty { row.optString("command") } } } } else row?.toString().orEmpty()
                    if (label.isNotBlank()) b.iBtns.addView(TextView(ctx).apply { text = "• $label"; textSize = 13.5f; setTextColor(tText); setPadding(ctx.dp(12), ctx.dp(6), ctx.dp(8), ctx.dp(6)) }, LinearLayout.LayoutParams(-1, -2))
                }
                val amount = if (j.has("total")) j.optString("total") else j.optString("amount")
                if (amount.isNotBlank()) b.iBtns.addView(TextView(ctx).apply { text = "${j.optString("currency", "IDR")} $amount"; textSize = 14f; setTypeface(typeface, Typeface.BOLD); setTextColor(if (out) Color.WHITE else acc); setPadding(ctx.dp(10), ctx.dp(5), ctx.dp(10), ctx.dp(5)) })
                if (rawKind == "bot_progress") { val progress = j.optInt("progress", j.optInt("percent", 0)).coerceIn(0, 100); b.iBtns.addView(TextView(ctx).apply { text = "$progress%"; setTextColor(tSub); setPadding(ctx.dp(10), ctx.dp(4), ctx.dp(10), ctx.dp(4)) }) }
                b.iFooter.text = "RKA · ${(labels[rawKind] ?: kind).uppercase()}"
                b.iBtns.visibility = if (body.isNotBlank() || (rows?.length() ?: 0) > 0 || amount.isNotBlank()) View.VISIBLE else View.GONE
                b.iFooter.visibility = View.VISIBLE
            }
        }
    }

    internal fun track(out: Boolean, acc: Int) = if (out) 0x33FFFFFF else ColorUtils.setAlphaComponent(acc, 26)
    internal fun fill(out: Boolean, acc: Int) = if (out) 0x55FFFFFF else ColorUtils.setAlphaComponent(acc, 70)

    /** Menambahkan baris-baris opsi poling ke [parent]. Dipakai gelembung obrolan dan posting saluran. */
    fun pollRows(ctx: Context, parent: LinearLayout, opts: JSONArray, counts: IntArray, mine: Set<Int>, voters: Int, closed: Boolean,
                 out: Boolean, acc: Int, tText: Int, tSub: Int, selecting: Boolean, onVote: (Int) -> Unit) {
        val total = maxOf(1, voters)
        for (i in 0 until opts.length()) {
            val line = LinearLayout(ctx).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL; setPadding(ctx.dp(12), ctx.dp(11), ctx.dp(12), ctx.dp(11)) }
            val frac = if (voters == 0) 0f else counts[i].toFloat() / total
            line.background = FillBg(track(out, acc), fill(out, acc), ctx.dp(14).toFloat(), frac)
            val on = i in mine
            line.addView(ImageView(ctx).apply {
                setImageResource(if (on) R.drawable.ic_check_circle else R.drawable.ic_radio_off); imageTintList = ColorStateList.valueOf(if (on) (if (out) Color.WHITE else acc) else ColorUtils.setAlphaComponent(tSub, 170))
            }, LinearLayout.LayoutParams(ctx.dp(20), ctx.dp(20)))
            val option = opts.opt(i)
            val optionText = if (option is JSONObject) option.optString("text") else option?.toString().orEmpty()
            val optionMediaId = if (option is JSONObject) option.optString("mediaId").ifBlank { option.optString("media_id") } else ""
            if (optionMediaId.isNotBlank()) {
                val thumb = ImageView(ctx).apply { scaleType = ImageView.ScaleType.CENTER_CROP; contentDescription = if (option is JSONObject) option.optString("altText", optionText) else optionText }
                line.addView(thumb, LinearLayout.LayoutParams(ctx.dp(44), ctx.dp(44)).apply { marginStart = ctx.dp(9); marginEnd = ctx.dp(8) })
                Thread { val path = Net.fetchMedia(optionMediaId, ".jpg"); thumb.post { if (path != null) thumb.setImageBitmap(Bitmaps.load(path, 160)) } }.start()
            }
            line.addView(TextView(ctx).apply { text = optionText; textSize = 14.5f; setTextColor(tText); if (on) setTypeface(typeface, Typeface.BOLD) }, LinearLayout.LayoutParams(0, -2, 1f).apply { marginStart = ctx.dp(10); marginEnd = ctx.dp(8) })
            line.addView(TextView(ctx).apply { text = if (voters == 0) "" else "${counts[i]}"; textSize = 13.5f; setTypeface(typeface, Typeface.BOLD); setTextColor(tText) })
            if (!closed) line.setOnClickListener { if (!selecting) onVote(i) }
            parent.addView(line, LinearLayout.LayoutParams(-1, -2).apply { topMargin = ctx.dp(6) })
        }
    }

    private fun bindVideoEndCard(ctx: Context, b: ItemMsgBinding, j: JSONObject, tText: Int, tSub: Int) {
        b.body.text = "Video selesai · @${j.optString("username", "creator")}"
        b.body.setTextColor(tText); b.body.setTypeface(null, Typeface.BOLD)
        val thumbnailId = j.optString("thumbnailMediaId")
        if (thumbnailId.isNotBlank()) {
            val image = ImageView(ctx).apply { adjustViewBounds = true; scaleType = ImageView.ScaleType.CENTER_CROP; contentDescription = "Thumbnail video"; minimumHeight = ctx.dp(110) }
            b.iBtns.addView(image, LinearLayout.LayoutParams(-1, ctx.dp(150)))
            Thread { val path = Net.fetchMedia(thumbnailId, ".jpg"); image.post { if (path != null) image.setImageBitmap(Bitmaps.load(path, 640)) } }.start()
        }
        if (j.optString("caption").isNotBlank()) b.iBtns.addView(TextView(ctx).apply {
            text = j.optString("caption"); textSize = 13.5f; setTextColor(tText); setPadding(ctx.dp(10), ctx.dp(8), ctx.dp(10), ctx.dp(6))
        }, LinearLayout.LayoutParams(-1, -2))
        val profileId = j.optString("profilePictureMediaId")
        if (profileId.isNotBlank()) {
            val row = LinearLayout(ctx).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL; setPadding(ctx.dp(10), ctx.dp(5), ctx.dp(10), ctx.dp(8)) }
            val avatar = ImageView(ctx).apply { scaleType = ImageView.ScaleType.CENTER_CROP; contentDescription = "Foto profil kreator"; background = UiKit.round(ctx.getColor(R.color.ck_chip), 50, ctx) }
            row.addView(avatar, LinearLayout.LayoutParams(ctx.dp(30), ctx.dp(30)))
            row.addView(TextView(ctx).apply { text = "@${j.optString("username")}"; textSize = 12.5f; setTextColor(tSub); setPadding(ctx.dp(8), 0, 0, 0) })
            b.iBtns.addView(row, LinearLayout.LayoutParams(-1, -2))
            Thread { val path = Net.fetchMedia(profileId, ".jpg"); avatar.post { if (path != null) avatar.setImageBitmap(Bitmaps.load(path, 160)) } }.start()
        }
        b.iFooter.text = "RKA · VIDEO END CARD"
        b.iBtns.visibility = View.VISIBLE
    }

    private fun bindExtensionCard(ctx: Context, b: ItemMsgBinding, j: JSONObject, tText: Int, tSub: Int) {
        b.body.text = j.optString("title", "Ekstensi developer")
        b.body.setTextColor(tText); b.body.setTypeface(null, Typeface.BOLD)
        val components = j.optJSONArray("components") ?: JSONArray()
        for (i in 0 until minOf(components.length(), 24)) {
            val item = components.optJSONObject(i) ?: continue
            val kind = item.optString("kind")
            val line = when (kind) {
                "key_value" -> "${item.optString("label")}: ${item.optString("value")}"
                "list" -> (item.optJSONArray("items") ?: JSONArray()).let { a -> (0 until minOf(a.length(), 12)).joinToString(" · ") { a.optString(it) } }
                "divider" -> "────────────"
                "code" -> item.optString("code")
                else -> item.optString("text", item.optString("value", item.optString("label")))
            }
            if (line.isNotBlank()) b.iBtns.addView(TextView(ctx).apply {
                text = when(kind) { "heading" -> line; "badge" -> "[ $line ]"; "quote" -> "“$line”"; else -> line }
                textSize = if (kind == "heading") 14f else 12.5f
                setTextColor(if (kind == "badge") tSub else tText)
                typeface = if (kind == "code") Typeface.MONOSPACE else Typeface.DEFAULT
                setPadding(ctx.dp(10), ctx.dp(6), ctx.dp(10), ctx.dp(6))
            }, LinearLayout.LayoutParams(-1, -2))
        }
        b.iFooter.text = "RKA · ${j.optString("namespace", "DEVELOPER EXTENSION")}"; b.iBtns.visibility = if (components.length() > 0) View.VISIBLE else View.GONE
    }

    private fun bindStructuredCard(ctx: Context, b: ItemMsgBinding, j: JSONObject, tText: Int, tSub: Int, title: String, body: String, meta: String) {
        b.body.text = j.optString("title").ifBlank { title }
        b.body.setTextColor(tText); b.body.setTypeface(null, Typeface.BOLD)
        if (body.isNotBlank()) b.iBtns.addView(TextView(ctx).apply {
            text = body; textSize = 13.5f; setTextColor(tText); setPadding(ctx.dp(11), ctx.dp(9), ctx.dp(11), ctx.dp(5)); setLineSpacing(ctx.dp(2).toFloat(), 1f)
        }, LinearLayout.LayoutParams(-1, -2))
        if (meta.isNotBlank()) b.iBtns.addView(TextView(ctx).apply {
            text = meta; textSize = 11.5f; setTextColor(tSub); setPadding(ctx.dp(11), ctx.dp(5), ctx.dp(11), ctx.dp(8)); maxLines = 2
        }, LinearLayout.LayoutParams(-1, -2))
        b.iFooter.text = "RKA · ${title.uppercase()}"
        b.iBtns.visibility = if (body.isNotBlank() || meta.isNotBlank()) View.VISIBLE else View.GONE
    }

    private fun bindStructuredRows(ctx: Context, b: ItemMsgBinding, j: JSONObject, tText: Int, tSub: Int, title: String, body: String, rows: JSONArray?) {
        b.body.text = j.optString("title").ifBlank { title }
        b.body.setTextColor(tText); b.body.setTypeface(null, Typeface.BOLD)
        if (body.isNotBlank()) b.iBtns.addView(TextView(ctx).apply { text = body; textSize = 13f; setTextColor(tSub); setPadding(ctx.dp(10), ctx.dp(7), ctx.dp(10), ctx.dp(5)) }, LinearLayout.LayoutParams(-1, -2))
        if (rows != null) for (i in 0 until minOf(rows.length(), 12)) {
            val item = rows.opt(i)
            val label = if (item is JSONObject) item.optString("label").ifBlank { item.optString("title").ifBlank { item.optString("name").ifBlank { item.optString("command") } } } else item?.toString().orEmpty()
            if (label.isNotBlank()) b.iBtns.addView(TextView(ctx).apply {
                text = "• $label"; textSize = 13f; setTextColor(tText); setPadding(ctx.dp(12), ctx.dp(7), ctx.dp(10), ctx.dp(7))
                background = UiKit.round(ctx.getColor(R.color.ck_chip), 9, ctx)
            }, LinearLayout.LayoutParams(-1, -2).apply { bottomMargin = ctx.dp(4) })
        }
        b.iFooter.text = "RKA · ${title.uppercase()}"
        b.iBtns.visibility = if (body.isNotBlank() || (rows?.length() ?: 0) > 0) View.VISIBLE else View.GONE
    }

    private fun bindPoll(ctx: Context, b: ItemMsgBinding, m: Msg, j: JSONObject, st: JSONObject?, acc: Int, tText: Int, tSub: Int, out: Boolean, selecting: Boolean) {
        b.body.text = j.optString("question").ifEmpty { j.optString("q") }
        val opts = j.optJSONArray("options") ?: j.optJSONArray("opts") ?: JSONArray()
        val multi = j.optBoolean("allowMultiple", j.optBoolean("multi"))
        val votes = st?.optJSONObject("votes") ?: JSONObject(); val closed = st?.optInt("closed") == 1
        val counts = IntArray(opts.length()); var voters = 0
        val mine = HashSet<Int>()
        for (u in votes.keys()) { val a = votes.getJSONArray(u); voters++; for (i in 0 until a.length()) { val x = a.getInt(i); if (x in counts.indices) { counts[x]++; if (u == Prefs.myId) mine.add(x) } } }
        pollRows(ctx, b.iBtns, opts, counts, mine, voters, closed, out, acc, tText, tSub, selecting) { i ->
            val sel = HashSet(mine); if (multi) { if (!sel.add(i)) sel.remove(i) } else { if (i in sel) sel.clear() else { sel.clear(); sel.add(i) } }
            act(m.id, JSONObject().put("act", "vote").put("opts", JSONArray(sel.toList())))
            // tampilan seketika; server menyiarkan keadaan final
            val v = JSONObject(); st?.optJSONObject("votes")?.let { old -> for (k in old.keys()) v.put(k, old.get(k)) }
            if (sel.isEmpty()) v.remove(Prefs.myId) else v.put(Prefs.myId, JSONArray(sel.toList()))
            onState(m.id, JSONObject().put("votes", v).put("closed", 0))
        }
        b.iFooter.text = when { closed -> "Poling ditutup  \u2022  $voters suara"; multi -> "Pilih lebih dari satu  \u2022  $voters suara"; else -> "Pilih satu jawaban  \u2022  $voters suara" }
        if (!closed && m.outgoing) b.iBtns.addView(TextView(ctx).apply {
            text = "Tutup poling"; textSize = 13.5f; setTypeface(typeface, Typeface.BOLD); setTextColor(if (out) Color.WHITE else acc); gravity = Gravity.CENTER; setPadding(0, ctx.dp(10), 0, ctx.dp(4))
            setOnClickListener { if (!selecting) act(m.id, JSONObject().put("act", "close")) }
        }, LinearLayout.LayoutParams(-1, -2))
    }


    private fun bindEvent(ctx: Context, b: ItemMsgBinding, m: Msg, j: JSONObject, st: JSONObject?, acc: Int, tText: Int, tSub: Int, out: Boolean, selecting: Boolean) {
        b.body.text = j.optString("title").ifEmpty { "Acara" }
        val desc = j.optString("description")
        if (desc.isNotBlank()) b.iBtns.addView(TextView(ctx).apply { text=desc; textSize=13.5f; setTextColor(tText); setPadding(ctx.dp(10),ctx.dp(6),ctx.dp(8),ctx.dp(8)) })
        val whenText = j.optString("startsAt", j.optString("starts_at"))
        val where = j.optString("location")
        b.iBtns.addView(TextView(ctx).apply { text=listOf(whenText,where).filter{it.isNotBlank()}.joinToString(" · "); textSize=12.5f; setTextColor(tSub); setPadding(ctx.dp(10),ctx.dp(4),ctx.dp(8),ctx.dp(8)) })
        val counts=st?.optJSONObject("counts") ?: JSONObject()
        b.iBtns.addView(TextView(ctx).apply { text="✓ ${counts.optInt("going")} hadir  ·  ? ${counts.optInt("maybe")} mungkin  ·  — ${counts.optInt("declined")} tidak"; textSize=12.5f; setTextColor(tSub); setPadding(ctx.dp(10),ctx.dp(4),ctx.dp(8),ctx.dp(8)) })
        val mine=st?.optJSONObject("rsvp")?.optString(Prefs.myId).orEmpty()
        val actions=LinearLayout(ctx).apply { orientation=LinearLayout.HORIZONTAL; gravity=Gravity.CENTER; weightSum=3f }
        listOf("going" to "Hadir","maybe" to "Mungkin","declined" to "Tidak").forEach { (status,label) ->
            actions.addView(TextView(ctx).apply { text=if(mine==status) "✓ $label" else label; textSize=12.5f; gravity=Gravity.CENTER; setTextColor(if(mine==status) acc else tText); setPadding(ctx.dp(5),ctx.dp(10),ctx.dp(5),ctx.dp(10)); setOnClickListener { if(!selecting)act(m.id,JSONObject().put("act","rsvp").put("status",status)) } },LinearLayout.LayoutParams(0,-2,1f))
        }
        b.iBtns.addView(actions,LinearLayout.LayoutParams(-1,-2))
        b.iFooter.text="Konfirmasi kehadiran"
    }

    private fun bindContact(ctx: Context, b: ItemMsgBinding, j: JSONObject, tText: Int, tSub: Int) {
        val name=j.optString("displayName").ifEmpty{j.optString("name","Kontak")}
        val phone=j.optString("phone").ifEmpty{j.optString("phone_e164")}
        val email=j.optString("email")
        b.body.text=name
        b.iBtns.addView(TextView(ctx).apply { text=listOf(phone,email).filter{it.isNotBlank()}.joinToString("\n"); textSize=13.5f; setTextColor(tSub); setPadding(ctx.dp(10),ctx.dp(4),ctx.dp(8),ctx.dp(8)) })
        val actions=LinearLayout(ctx).apply{orientation=LinearLayout.HORIZONTAL;gravity=Gravity.CENTER}
        if(phone.isNotBlank()) actions.addView(TextView(ctx).apply{text="Telepon";setTextColor(tText);setPadding(ctx.dp(12),ctx.dp(9),ctx.dp(12),ctx.dp(9));setOnClickListener{try{ctx.startActivity(Intent(Intent.ACTION_DIAL,Uri.parse("tel:"+phone)))}catch(_:Exception){}}})
        if(email.isNotBlank()) actions.addView(TextView(ctx).apply{text="Email";setTextColor(tText);setPadding(ctx.dp(12),ctx.dp(9),ctx.dp(12),ctx.dp(9));setOnClickListener{try{ctx.startActivity(Intent(Intent.ACTION_SENDTO,Uri.parse("mailto:"+email)))}catch(_:Exception){}}})
        b.iBtns.addView(actions)
        b.iFooter.text="Kartu kontak"
    }


    private fun bindCode(ctx: Context, b: ItemMsgBinding, j: JSONObject, tText: Int, tSub: Int) {
        val language = j.optString("language").ifBlank { "text" }
        val code = j.optString("code")
        b.body.text = j.optString("title").ifBlank { "Kode · $language" }
        b.iBtns.addView(TextView(ctx).apply {
            text = code
            textSize = 12.5f
            typeface = Typeface.MONOSPACE
            setTextColor(tText)
            setTextIsSelectable(true)
            setPadding(ctx.dp(12), ctx.dp(12), ctx.dp(12), ctx.dp(12))
            background = UiKit.round(track(false, tSub), 10, ctx)
        }, LinearLayout.LayoutParams(-1, -2))
        b.iBtns.addView(TextView(ctx).apply {
            text = "Salin kode"
            textSize = 12.5f
            setTextColor(tSub)
            setPadding(ctx.dp(10), ctx.dp(8), ctx.dp(8), ctx.dp(4))
            setOnClickListener {
                try {
                    val clipboard = ctx.getSystemService(Context.CLIPBOARD_SERVICE) as android.content.ClipboardManager
                    clipboard.setPrimaryClip(android.content.ClipData.newPlainText("Kode RKA", code))
                    ctx.toast("Kode disalin")
                } catch (_: Exception) { ctx.toast("Tidak dapat menyalin kode") }
            }
        })
        b.iFooter.text = "Blok kode · $language"
    }

    private fun bindTable(ctx: Context, b: ItemMsgBinding, j: JSONObject, tText: Int, tSub: Int) {
        b.body.text = j.optString("title").ifBlank { "Tabel" }
        val rows = j.optJSONArray("rows") ?: j.optJSONArray("data") ?: JSONArray()
        val headers = j.optJSONArray("headers") ?: j.optJSONArray("columns")
        val table = LinearLayout(ctx).apply { orientation = LinearLayout.VERTICAL; setPadding(ctx.dp(6), ctx.dp(6), ctx.dp(6), ctx.dp(6)); background = UiKit.round(track(false, tSub), 10, ctx) }
        fun addRow(values: List<String>, heading: Boolean) {
            val line = LinearLayout(ctx).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL }
            values.take(8).forEach { value ->
                line.addView(TextView(ctx).apply {
                    text = value.take(500); textSize = 12.5f; setTextColor(if (heading) tText else tSub)
                    if (heading) setTypeface(typeface, Typeface.BOLD)
                    setPadding(ctx.dp(8), ctx.dp(8), ctx.dp(8), ctx.dp(8)); minWidth = ctx.dp(88)
                }, LinearLayout.LayoutParams(0, -2, 1f))
            }
            table.addView(line, LinearLayout.LayoutParams(-1, -2))
            table.addView(View(ctx).apply { setBackgroundColor(ColorUtils.setAlphaComponent(tSub, 55)) }, LinearLayout.LayoutParams(-1, ctx.dp(1)))
        }
        if (headers != null && headers.length() > 0) addRow((0 until minOf(headers.length(), 8)).map { headers.optString(it) }, true)
        for (i in 0 until minOf(rows.length(), 30)) {
            val raw = rows.opt(i)
            val values = when (raw) {
                is JSONArray -> (0 until minOf(raw.length(), 8)).map { raw.optString(it) }
                is JSONObject -> {
                    val keys = if (headers != null) (0 until minOf(headers.length(), 8)).map { headers.optString(it) } else raw.keys().asSequence().take(8).toList()
                    keys.map { raw.optString(it) }
                }
                else -> listOf(raw?.toString().orEmpty())
            }
            addRow(values, false)
        }
        if (rows.length() == 0 && headers == null) table.addView(TextView(ctx).apply { text = j.optString("description", "Tidak ada baris tabel."); setTextColor(tSub); setPadding(ctx.dp(8), ctx.dp(8), ctx.dp(8), ctx.dp(8)) })
        b.iBtns.addView(android.widget.HorizontalScrollView(ctx).apply { isHorizontalScrollBarEnabled = true; addView(table) }, LinearLayout.LayoutParams(-1, -2))
        b.iFooter.text = "Tabel terstruktur · ${rows.length()} baris"
    }

    private fun bindRouteCard(ctx: Context, b: ItemMsgBinding, j: JSONObject, tText: Int, tSub: Int) {
        b.body.text = j.optString("title").ifBlank { "Rute" }
        val stops = j.optJSONArray("stops") ?: JSONArray()
        val labels = ArrayList<String>()
        for (i in 0 until minOf(stops.length(), 10)) {
            val stop = stops.optJSONObject(i) ?: continue
            val label = stop.optString("label").ifBlank { stop.optString("address").ifBlank { if (stop.has("latitude") && stop.has("longitude")) "${stop.optString("latitude")}, ${stop.optString("longitude")}" else "" } }
            if (label.isBlank()) continue
            labels.add(label)
            b.iBtns.addView(TextView(ctx).apply { text = "${i + 1}. $label" + if (stop.optString("note").isNotBlank()) "\n${stop.optString("note")}" else ""; textSize = 13.5f; setTextColor(tText); setPadding(ctx.dp(10), ctx.dp(8), ctx.dp(10), ctx.dp(8)) }, LinearLayout.LayoutParams(-1, -2))
        }
        if (labels.size >= 2) b.iBtns.addView(TextView(ctx).apply {
            text = "↗  Buka rute di Maps"; textSize = 14f; setTypeface(typeface, Typeface.BOLD); setTextColor(ctx.accent()); setPadding(ctx.dp(10), ctx.dp(12), ctx.dp(10), ctx.dp(12))
            setOnClickListener {
                val stopsArray = j.optJSONArray("stops") ?: JSONArray()
                fun point(index: Int): String { val stop = stopsArray.optJSONObject(index) ?: return ""; return stop.optString("address").ifBlank { stop.optString("label").ifBlank { "${stop.optString("latitude")},${stop.optString("longitude")}" } } }
                val origin = android.net.Uri.encode(point(0)); val destination = android.net.Uri.encode(point(stopsArray.length() - 1)); val waypoints = (1 until stopsArray.length() - 1).map { android.net.Uri.encode(point(it)) }.joinToString("%7C")
                val modeRaw = j.optString("travelMode", "driving")
                val mode = when (modeRaw) { "cycling" -> "bicycling"; "driving", "walking", "bicycling", "transit" -> modeRaw; else -> "driving" }
                val url = "https://www.google.com/maps/dir/?api=1&origin=$origin&destination=$destination&waypoints=$waypoints&travelmode=$mode"
                try { ctx.startActivity(Intent(Intent.ACTION_VIEW, android.net.Uri.parse(url))) } catch (_: Exception) { ctx.toast("Maps tidak tersedia") }
            }
        })
        b.iFooter.text = "${labels.size} titik · ${j.optString("travelMode", "driving")}"
    }

    private fun bindMap(ctx: Context, b: ItemMsgBinding, j: JSONObject, tText: Int, tSub: Int) {
        val lat = j.optDouble("latitude", Double.NaN)
        val lon = j.optDouble("longitude", Double.NaN)
        val address = j.optString("address").ifBlank { j.optString("name").ifBlank { j.optString("title") } }
        b.body.text = j.optString("title").ifBlank { "Lokasi" }
        if (address.isNotBlank()) b.iBtns.addView(TextView(ctx).apply { text = address; textSize = 13.5f; setTextColor(tText); setPadding(ctx.dp(10), ctx.dp(6), ctx.dp(8), ctx.dp(6)) })
        val markers = j.optJSONArray("markers") ?: j.optJSONArray("locations")
        if (markers != null) for (i in 0 until minOf(markers.length(), 8)) {
            val marker = markers.optJSONObject(i) ?: continue
            val label = marker.optString("title").ifBlank { marker.optString("name").ifBlank { "Titik ${i + 1}" } }
            b.iBtns.addView(TextView(ctx).apply { text = "• $label"; textSize = 12.5f; setTextColor(tSub); setPadding(ctx.dp(12), ctx.dp(4), ctx.dp(8), ctx.dp(4)) })
        }
        if (lat.isFinite() && lon.isFinite() && lat in -90.0..90.0 && lon in -180.0..180.0) {
            b.iBtns.addView(TextView(ctx).apply {
                text = "Buka di peta  ↗"; textSize = 13.5f; setTypeface(typeface, Typeface.BOLD); setTextColor(tText); setPadding(ctx.dp(10), ctx.dp(10), ctx.dp(8), ctx.dp(8))
                setOnClickListener { try { ctx.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://maps.google.com/?q=$lat,$lon"))) } catch (_: Exception) { ctx.toast("Peta tidak dapat dibuka") } }
            })
        } else if (address.isNotBlank()) {
            b.iBtns.addView(TextView(ctx).apply {
                text = "Cari lokasi di peta  ↗"; textSize = 13.5f; setTextColor(tText); setPadding(ctx.dp(10), ctx.dp(8), ctx.dp(8), ctx.dp(8))
                setOnClickListener { try { ctx.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://maps.google.com/?q=" + Uri.encode(address)))) } catch (_: Exception) { ctx.toast("Peta tidak dapat dibuka") } }
            })
        }
        b.iFooter.text = "Lokasi · koordinat diperiksa sebelum dibuka"
    }

    private fun bindLatex(ctx: Context, b: ItemMsgBinding, j: JSONObject, tText: Int, tSub: Int) {
        val expression = j.optString("expression").ifBlank { j.optString("latex").ifBlank { j.optString("text") } }
        b.body.text = j.optString("title").ifBlank { "Ekspresi matematika" }
        b.iBtns.addView(TextView(ctx).apply {
            text = expression; textSize = 14f; typeface = Typeface.MONOSPACE; setTextColor(tText); setTextIsSelectable(true)
            setPadding(ctx.dp(12), ctx.dp(12), ctx.dp(12), ctx.dp(12)); background = UiKit.round(track(false, tSub), 10, ctx)
        }, LinearLayout.LayoutParams(-1, -2))
        b.iFooter.text = "Ekspresi LaTeX · tampilan teks"
    }

    private fun bindLinkPreview(ctx: Context, b: ItemMsgBinding, j: JSONObject, tText: Int, tSub: Int) {
        val title = j.optString("title").ifBlank { j.optString("domain").ifBlank { "Pratinjau tautan" } }
        val url = j.optString("url")
        b.body.text = title
        val description = j.optString("description")
        if (description.isNotBlank()) b.iBtns.addView(TextView(ctx).apply { text = description; textSize = 13.5f; setTextColor(tSub); setPadding(ctx.dp(10), ctx.dp(6), ctx.dp(8), ctx.dp(4)) })
        val parsed = try { Uri.parse(url) } catch (_: Exception) { null }
        if (parsed?.scheme == "https" && !parsed.host.isNullOrBlank() && parsed.encodedAuthority?.contains("@") != true) {
            b.iBtns.addView(TextView(ctx).apply {
                text = "Buka tautan  ↗"; textSize = 13.5f; setTextColor(tText); setPadding(ctx.dp(10), ctx.dp(10), ctx.dp(8), ctx.dp(8))
                setOnClickListener { try { ctx.startActivity(Intent(Intent.ACTION_VIEW, parsed)) } catch (_: Exception) { ctx.toast("Tautan tidak dapat dibuka") } }
            })
        }
        b.iFooter.text = j.optString("siteName").ifBlank { j.optString("domain") }.ifBlank { "Pratinjau tautan" }
    }

    private fun bindRichText(ctx: Context, b: ItemMsgBinding, j: JSONObject, tText: Int, tSub: Int) {
        b.body.text = j.optString("title").ifBlank { "Teks kaya" }
        val segments = j.optJSONArray("segments") ?: j.optJSONArray("entities")
        if (segments != null && segments.length() > 0) {
            val textView = TextView(ctx).apply { textSize = 14f; setTextColor(tText); setPadding(ctx.dp(10), ctx.dp(8), ctx.dp(8), ctx.dp(8)); setTextIsSelectable(true) }
            val spannable = android.text.SpannableStringBuilder()
            for (i in 0 until minOf(segments.length(), 100)) {
                val segment = segments.optJSONObject(i)
                if (segment == null) { spannable.append(segments.optString(i)); continue }
                val start = spannable.length
                spannable.append(segment.optString("text").ifBlank { segment.optString("value") })
                val end = spannable.length
                when (segment.optString("style").lowercase()) {
                    "bold" -> spannable.setSpan(android.text.style.StyleSpan(Typeface.BOLD), start, end, android.text.Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
                    "italic" -> spannable.setSpan(android.text.style.StyleSpan(Typeface.ITALIC), start, end, android.text.Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
                    "underline" -> spannable.setSpan(android.text.style.UnderlineSpan(), start, end, android.text.Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
                }
            }
            textView.text = spannable
            b.iBtns.addView(textView, LinearLayout.LayoutParams(-1, -2))
        } else {
            val body = j.optString("body").ifBlank { j.optString("text") }
            b.iBtns.addView(TextView(ctx).apply { text = body; textSize = 14f; setTextColor(tText); setPadding(ctx.dp(10), ctx.dp(8), ctx.dp(8), ctx.dp(8)); setTextIsSelectable(true) })
        }
        b.iFooter.text = "Teks terformat RKA"
    }

    private fun bindContacts(ctx: Context, b: ItemMsgBinding, j: JSONObject, tText: Int, tSub: Int) {
        val contacts=j.optJSONArray("contacts")?:JSONArray()
        b.body.text="Kontak (${minOf(contacts.length(),20)})"
        for(i in 0 until minOf(contacts.length(),20)){
            val c=contacts.optJSONObject(i)?:continue
            val name=c.optString("displayName").ifEmpty{c.optString("name","Kontak")}
            val phone=c.optString("phone").ifEmpty{c.optString("phone_e164")}
            val email=c.optString("email")
            b.iBtns.addView(TextView(ctx).apply{text=name+"\n"+listOf(phone,email).filter{it.isNotBlank()}.joinToString(" · ");textSize=13.5f;setTextColor(tText);setPadding(ctx.dp(10),ctx.dp(8),ctx.dp(8),ctx.dp(8))})
            val actions=LinearLayout(ctx).apply{orientation=LinearLayout.HORIZONTAL}
            if(phone.isNotBlank())actions.addView(TextView(ctx).apply{text="Telepon";setTextColor(tText);setPadding(ctx.dp(10),ctx.dp(6),ctx.dp(10),ctx.dp(6));setOnClickListener{try{ctx.startActivity(Intent(Intent.ACTION_DIAL,Uri.parse("tel:"+phone)))}catch(_:Exception){}}})
            if(email.isNotBlank())actions.addView(TextView(ctx).apply{text="Email";setTextColor(tText);setPadding(ctx.dp(10),ctx.dp(6),ctx.dp(10),ctx.dp(6));setOnClickListener{try{ctx.startActivity(Intent(Intent.ACTION_SENDTO,Uri.parse("mailto:"+email)))}catch(_:Exception){}}})
            b.iBtns.addView(actions)
        }
        b.iFooter.text="Kartu kontak"
    }

    private fun bindForm(ctx: Context, b: ItemMsgBinding, m: Msg, j: JSONObject, st: JSONObject?, acc: Int, tText: Int, tSub: Int, out: Boolean, selecting: Boolean) {
        b.body.text = j.optString("title").ifEmpty { "Formulir" }
        if (st?.optBoolean("submittedByMe") == true) {
            b.iBtns.addView(TextView(ctx).apply { text = "✓ Jawaban sudah dikirim"; setTextColor(tText); setPadding(ctx.dp(10), ctx.dp(10), ctx.dp(8), ctx.dp(8)) })
            b.iFooter.text = "Terima kasih"; return
        }
        b.iBtns.addView(TextView(ctx).apply { text = j.optString("description"); setTextColor(tSub); textSize = 13f; setPadding(ctx.dp(10), ctx.dp(4), ctx.dp(8), ctx.dp(8)) })
        b.iBtns.addView(TextView(ctx).apply {
            text = "Buka formulir untuk mengisi ${j.optJSONArray("fields")?.length() ?: 0} kolom"; setTextColor(tText); textSize = 13.5f
            setPadding(ctx.dp(10), ctx.dp(8), ctx.dp(8), ctx.dp(8));
            setOnClickListener {
                if (selecting) return@setOnClickListener
                val fields = j.optJSONArray("fields") ?: JSONArray()
                val box = LinearLayout(ctx).apply { orientation = LinearLayout.VERTICAL; setPadding(ctx.dp(20), ctx.dp(8), ctx.dp(20), ctx.dp(4)) }
                val readValues = linkedMapOf<String, () -> Any?>()
                val fieldMeta = linkedMapOf<String, JSONObject>()
                for (i in 0 until minOf(fields.length(), 20)) {
                    val f = fields.optJSONObject(i) ?: continue
                    val key = f.optString("id").ifEmpty { f.optString("name") }
                    if (key.isBlank()) continue
                    val kind = f.optString("type", "text").lowercase()
                    box.addView(TextView(ctx).apply { text = f.optString("label").ifEmpty { key } + if (f.optBoolean("required")) " *" else ""; setTextColor(tText); setPadding(0, ctx.dp(8), 0, ctx.dp(3)) })
                    if (kind == "select") {
                        val options = f.optJSONArray("options") ?: JSONArray()
                        val values = (0 until options.length()).map { options.optString(it) }.filter { it.isNotBlank() }
                        val spinner = android.widget.Spinner(ctx)
                        val adapter = android.widget.ArrayAdapter(ctx, android.R.layout.simple_spinner_item, listOf("Pilih…") + values)
                        adapter.setDropDownViewResource(android.R.layout.simple_spinner_dropdown_item); spinner.adapter = adapter
                        box.addView(spinner); readValues[key] = { if (spinner.selectedItemPosition > 0) spinner.selectedItem.toString() else "" }
                    } else if (kind == "multiple") {
                        val options = f.optJSONArray("options") ?: JSONArray(); val checks = ArrayList<CheckBox>()
                        for (n in 0 until minOf(options.length(), 10)) { val check = CheckBox(ctx).apply { text = options.optString(n); textSize = 13.5f; setTextColor(tText) }; checks.add(check); box.addView(check) }
                        readValues[key] = { JSONArray().also { arr -> checks.filter { it.isChecked }.forEach { arr.put(it.text.toString()) } } }
                    } else if (kind == "boolean") {
                        val check = CheckBox(ctx).apply { text = "Ya"; textSize = 13.5f; setTextColor(tText) }; box.addView(check)
                        readValues[key] = { check.isChecked }
                    } else {
                        val input = EditText(ctx).apply {
                            hint = when (kind) { "email" -> "nama@email.com"; "number" -> "Angka"; "date" -> "YYYY-MM-DD"; else -> "Jawaban" }
                            textSize = 14f; minLines = 1; maxLines = if (kind == "textarea") 4 else 1
                            inputType = when (kind) { "email" -> android.text.InputType.TYPE_CLASS_TEXT or android.text.InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS; "number" -> android.text.InputType.TYPE_CLASS_NUMBER or android.text.InputType.TYPE_NUMBER_FLAG_DECIMAL or android.text.InputType.TYPE_NUMBER_FLAG_SIGNED; "date" -> android.text.InputType.TYPE_CLASS_DATETIME or android.text.InputType.TYPE_DATETIME_VARIATION_DATE; else -> android.text.InputType.TYPE_CLASS_TEXT }
                        }
                        box.addView(input); readValues[key] = { input.text?.toString()?.trim().orEmpty() }
                    }
                    fieldMeta[key] = f
                }
                androidx.appcompat.app.AlertDialog.Builder(ctx).setTitle(j.optString("title", "Formulir")).setView(box).setNegativeButton("Batal", null).setPositiveButton("Kirim", null).create().also { dialog ->
                    dialog.setOnShowListener {
                        dialog.getButton(-1).setOnClickListener {
                            val answers = JSONObject(); var valid = true
                            for ((key, reader) in readValues) {
                                val raw = reader(); val meta = fieldMeta[key] ?: JSONObject(); val kind = meta.optString("type", "text").lowercase()
                                val valueText = when (raw) { is JSONArray -> if (raw.length() == 0) "" else "selected"; is Boolean -> raw.toString(); else -> raw?.toString().orEmpty() }
                                if (meta.optBoolean("required") && valueText.isBlank()) { valid = false; ctx.toast("Kolom ${meta.optString("label", key)} wajib diisi"); break }
                                if (valueText.isNotBlank() && kind == "email" && !android.util.Patterns.EMAIL_ADDRESS.matcher(valueText).matches()) { valid = false; ctx.toast("Format email tidak valid"); break }
                                if (valueText.isNotBlank() && kind == "number" && valueText.toDoubleOrNull() == null) { valid = false; ctx.toast("Isi angka yang valid"); break }
                                if (valueText.isNotBlank() && kind == "date" && !Regex("\\d{4}-\\d{2}-\\d{2}").matches(valueText)) { valid = false; ctx.toast("Tanggal gunakan format YYYY-MM-DD"); break }
                                if (valueText.isNotBlank()) answers.put(key, raw)
                            }
                            if (valid) { act(m.id, JSONObject().put("act", "form_submit").put("answers", answers)); dialog.dismiss() }
                        }
                    }
                    dialog.show()
                }
            }
        }, LinearLayout.LayoutParams(-1, -2))
        b.iFooter.text = "Formulir interaktif"
    }

    private fun bindSurvey(ctx: Context, b: ItemMsgBinding, m: Msg, j: JSONObject, st: JSONObject?, acc: Int, tText: Int, tSub: Int, out: Boolean, selecting: Boolean) {
        b.body.text = j.optString("title").ifEmpty { "Survei" }
        if (st?.optBoolean("submitted") == true) {
            b.iBtns.addView(TextView(ctx).apply { text = "✓ Jawaban survei tersimpan"; textSize = 14f; setTextColor(tText); setPadding(ctx.dp(10), ctx.dp(10), ctx.dp(8), ctx.dp(8)) })
            b.iFooter.text = "${st.optInt("participants")} peserta"; return
        }
        val questions = j.optJSONArray("questions") ?: JSONArray()
        val answerRows = ArrayList<Pair<String, () -> Any?>>()
        for (i in 0 until minOf(questions.length(), 20)) {
            val q = questions.optJSONObject(i) ?: continue
            val key = q.optString("id").ifEmpty { "q_${i + 1}" }
            val kind = q.optString("type", "single").lowercase()
            b.iBtns.addView(TextView(ctx).apply { text = "${i + 1}. ${q.optString("prompt").ifEmpty { q.optString("question") }}${if (q.optBoolean("required")) " *" else ""}"; textSize = 13.5f; setTypeface(typeface, Typeface.BOLD); setTextColor(tText); setPadding(ctx.dp(10), ctx.dp(10), ctx.dp(8), ctx.dp(4)) })
            if (kind == "text" || kind == "textarea") {
                val input = EditText(ctx).apply { hint = "Jawaban"; textSize = 13.5f; maxLines = if (kind == "textarea") 4 else 1; setTextColor(tText) }
                b.iBtns.addView(input, LinearLayout.LayoutParams(-1, -2).apply { setMargins(ctx.dp(8), ctx.dp(2), ctx.dp(8), ctx.dp(6)) })
                answerRows.add(key to { input.text?.toString()?.trim().orEmpty() })
            } else if (kind == "multiple") {
                val checks = ArrayList<CheckBox>()
                val options = q.optJSONArray("options") ?: JSONArray()
                for (k in 0 until minOf(options.length(), 12)) {
                    val value = options.opt(k).let { if (it is JSONObject) it.optString("value").ifEmpty { it.optString("label").ifEmpty { it.optString("text") } } else it?.toString().orEmpty() }
                    val check = CheckBox(ctx).apply { text = value; textSize = 13f; setTextColor(tText) }; checks.add(check); b.iBtns.addView(check)
                }
                answerRows.add(key to { JSONArray().also { arr -> checks.filter { it.isChecked }.forEach { arr.put(it.text.toString()) } } })
            } else {
                val group = RadioGroup(ctx).apply { orientation = RadioGroup.VERTICAL }
                val options = q.optJSONArray("options") ?: JSONArray()
                for (k in 0 until minOf(options.length(), 12)) {
                    val value = options.opt(k).let { if (it is JSONObject) it.optString("value").ifEmpty { it.optString("label").ifEmpty { it.optString("text") } } else it?.toString().orEmpty() }
                    group.addView(RadioButton(ctx).apply { text = value; textSize = 13f; setTextColor(tText); id = View.generateViewId(); tag = value })
                }
                b.iBtns.addView(group); answerRows.add(key to { group.findViewById<RadioButton>(group.checkedRadioButtonId)?.tag?.toString() ?: "" })
            }
        }
        b.iBtns.addView(TextView(ctx).apply {
            text = "Kirim survei"; gravity = Gravity.CENTER; textSize = 14f; setTypeface(typeface, Typeface.BOLD); setTextColor(Color.WHITE); setPadding(ctx.dp(12), ctx.dp(11), ctx.dp(12), ctx.dp(11)); background = UiKit.round(acc, 12, ctx)
            setOnClickListener { if (!selecting) { val answers = JSONObject(); answerRows.forEach { (key, getter) -> val value = getter(); if (value is JSONArray) answers.put(key, value) else if (value != null && value.toString().isNotBlank()) answers.put(key, value) }; act(m.id, JSONObject().put("act", "survey_submit").put("answers", answers)) } }
        }, LinearLayout.LayoutParams(-1, -2).apply { topMargin = ctx.dp(8) })
        b.iFooter.text = "Jawaban tersimpan secara privat"
    }

    private fun bindFeedback(ctx: Context, b: ItemMsgBinding, m: Msg, j: JSONObject, st: JSONObject?, acc: Int, tText: Int, tSub: Int, out: Boolean, selecting: Boolean) {
        b.body.text = j.optString("title").ifEmpty { j.optString("question", "Nilai jawaban bot") }
        val mine = st?.optInt("myScore", 0) ?: 0
        if (mine in 1..5) {
            b.iBtns.addView(TextView(ctx).apply { text = "Penilaian kamu: $mine/5"; textSize = 14f; setTypeface(typeface, Typeface.BOLD); setTextColor(tText); setPadding(ctx.dp(10), ctx.dp(10), ctx.dp(8), ctx.dp(8)) })
            b.iFooter.text = "${st?.optInt("total") ?: 0} penilaian · rata-rata ${"%.1f".format(st?.optDouble("average") ?: 0.0)}"; return
        }
        val selected = intArrayOf(0)
        val row = LinearLayout(ctx).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER }
        for (score in 1..5) {
            val scoreView = TextView(ctx).apply { text = score.toString(); textSize = 15f; gravity = Gravity.CENTER; setTextColor(tText); setPadding(ctx.dp(12), ctx.dp(10), ctx.dp(12), ctx.dp(10)) }
            scoreView.setOnClickListener {
                selected[0] = score
                for (i in 0 until row.childCount) { val item = row.getChildAt(i) as? TextView ?: continue; val active = i + 1 == score; item.setTypeface(null, if (active) Typeface.BOLD else Typeface.NORMAL); item.setTextColor(if (active) acc else tText) }
            }
            row.addView(scoreView, LinearLayout.LayoutParams(0, -2, 1f))
        }
        b.iBtns.addView(row)
        val comment = EditText(ctx).apply { hint = "Komentar opsional"; textSize = 13f; maxLines = 3; setTextColor(tText) }
        b.iBtns.addView(comment, LinearLayout.LayoutParams(-1, -2).apply { setMargins(ctx.dp(8), ctx.dp(4), ctx.dp(8), ctx.dp(4)) })
        b.iBtns.addView(TextView(ctx).apply { text = "Kirim penilaian"; gravity = Gravity.CENTER; setTextColor(Color.WHITE); setPadding(ctx.dp(10), ctx.dp(10), ctx.dp(10), ctx.dp(10)); background = UiKit.round(acc, 12, ctx); setOnClickListener { if (!selecting && selected[0] in 1..5) act(m.id, JSONObject().put("act", "feedback_submit").put("score", selected[0]).put("comment", comment.text?.toString().orEmpty())) } })
        b.iFooter.text = "${st?.optInt("total") ?: 0} penilaian"
    }

    private fun bindReminder(ctx: Context, b: ItemMsgBinding, m: Msg, j: JSONObject, st: JSONObject?, acc: Int, tText: Int, tSub: Int, out: Boolean, selecting: Boolean) {
        b.body.text = j.optString("title").ifEmpty { j.optString("text", "Pengingat") }
        val due = j.optString("dueAt").ifEmpty { j.optString("due_at") }.ifEmpty { j.optString("remindAt") }
        if (due.isNotBlank()) b.iBtns.addView(TextView(ctx).apply { text = due; textSize = 12.5f; setTextColor(tSub); setPadding(ctx.dp(10), ctx.dp(4), ctx.dp(8), ctx.dp(8)) })
        if (st?.optBoolean("acknowledged") == true) {
            b.iBtns.addView(TextView(ctx).apply { text = "✓ Sudah ditandai selesai"; setTextColor(tText); setPadding(ctx.dp(10), ctx.dp(8), ctx.dp(8), ctx.dp(8)) }); b.iFooter.text = "Pengingat selesai"; return
        }
        val actions = LinearLayout(ctx).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER }
        actions.addView(TextView(ctx).apply { text = "Selesai"; gravity = Gravity.CENTER; setTextColor(if (out) Color.WHITE else acc); setPadding(ctx.dp(10), ctx.dp(10), ctx.dp(10), ctx.dp(10)); setOnClickListener { if (!selecting) act(m.id, JSONObject().put("act", "reminder_ack")) } }, LinearLayout.LayoutParams(0, -2, 1f))
        actions.addView(TextView(ctx).apply { text = "Tunda 15m"; gravity = Gravity.CENTER; setTextColor(tText); setPadding(ctx.dp(8), ctx.dp(10), ctx.dp(8), ctx.dp(10)); setOnClickListener { if (!selecting) act(m.id, JSONObject().put("act", "reminder_snooze").put("duration", "15m")) } }, LinearLayout.LayoutParams(0, -2, 1f))
        b.iBtns.addView(actions); b.iFooter.text = st?.optString("snoozedUntil")?.takeIf { !it.isNullOrBlank() }?.let { "Ditunda sampai $it" } ?: "Pengingat"
    }

    private fun bindTasks(ctx: Context, b: ItemMsgBinding, m: Msg, j: JSONObject, st: JSONObject?, acc: Int, tText: Int, tSub: Int, out: Boolean, selecting: Boolean) {
        b.body.text = j.optString("title").ifEmpty { "Daftar tugas" }
        val items = st?.optJSONArray("items") ?: JSONArray().also { a -> val init = j.optJSONArray("items"); if (init != null) for (i in 0 until init.length()) a.put(JSONObject().put("t", init.getString(i)).put("d", 0)) }
        var done = 0
        for (i in 0 until items.length()) {
            val item = items.getJSONObject(i); val d = item.optInt("d") == 1; if (d) done++
            val line = LinearLayout(ctx).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL; setPadding(ctx.dp(10), ctx.dp(9), ctx.dp(10), ctx.dp(9)); background = UiKit.round(track(out, acc), 12, ctx) }
            line.addView(ImageView(ctx).apply { setImageResource(if (d) R.drawable.ic_check_circle else R.drawable.ic_radio_off); imageTintList = ColorStateList.valueOf(if (d) (if (out) Color.WHITE else acc) else ColorUtils.setAlphaComponent(tSub, 170)) }, LinearLayout.LayoutParams(ctx.dp(20), ctx.dp(20)))
            line.addView(TextView(ctx).apply { text = item.optString("t"); textSize = 14.5f; setTextColor(if (d) tSub else tText); if (d) paintFlags = paintFlags or Paint.STRIKE_THRU_TEXT_FLAG }, LinearLayout.LayoutParams(0, -2, 1f).apply { marginStart = ctx.dp(10) })
            line.setOnClickListener { if (!selecting) act(m.id, JSONObject().put("act", "toggle").put("i", i)) }
            line.setOnLongClickListener { if (!selecting) { androidx.appcompat.app.AlertDialog.Builder(ctx).setMessage("Hapus tugas \"${item.optString("t")}\"?").setNegativeButton("Batal", null).setPositiveButton("Hapus") { _, _ -> act(m.id, JSONObject().put("act", "del").put("i", i)) }.show() }; true }
            b.iBtns.addView(line, LinearLayout.LayoutParams(-1, -2).apply { topMargin = ctx.dp(5) })
        }
        b.iFooter.text = if (items.length() == 0) "Belum ada tugas" else "$done dari ${items.length()} selesai"
        b.iBtns.addView(TextView(ctx).apply {
            text = "+  Tambah tugas"; textSize = 14f; setTypeface(typeface, Typeface.BOLD); setTextColor(if (out) Color.WHITE else acc); gravity = Gravity.CENTER; setPadding(0, ctx.dp(11), 0, ctx.dp(4))
            setOnClickListener { if (!selecting) ctx.input("Tambah tugas", "Tulis tugas", "", "Tambah") { t -> if (t.isNotBlank()) act(m.id, JSONObject().put("act", "add").put("text", t.trim())) } }
        }, LinearLayout.LayoutParams(-1, -2))
    }

    private fun bindHtmlApp(ctx: Context, b: ItemMsgBinding, j: JSONObject, tText: Int, tSub: Int, selecting: Boolean) {
        val title = j.optString("title").ifBlank { "Mini App RKA" }
        val html = j.optString("html")
        b.body.text = title
        b.iBtns.addView(TextView(ctx).apply {
            text = j.optString("description").ifBlank { "Mini app HTML · berjalan offline dalam sandbox R,K,A CHAT" }
            textSize = 13.5f; setTextColor(tSub); setPadding(ctx.dp(8), ctx.dp(4), ctx.dp(8), ctx.dp(9))
        })
        val open = TextView(ctx).apply {
            text = "▶  Buka mini app"; textSize = 14f; typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER; setTextColor(Color.WHITE); setPadding(ctx.dp(12), ctx.dp(12), ctx.dp(12), ctx.dp(12))
            background = UiKit.round(ctx.accent(), 14, ctx)
            setOnClickListener { if (!selecting) HtmlAppActivity.open(ctx, title, html) }
        }
        b.iBtns.addView(open, LinearLayout.LayoutParams(-1, -2))
        b.iFooter.text = "HTML sandbox · tanpa koneksi jaringan atau akses file"
        b.iFooter.visibility = View.VISIBLE
    }

    private fun bindCards(ctx: Context, b: ItemMsgBinding, m: Msg, j: JSONObject, st: JSONObject?, acc: Int, tText: Int, tSub: Int, out: Boolean, selecting: Boolean) {
        b.body.text = j.optString("title").ifEmpty { "Konten interaktif" }
        val body = j.optString("body").ifEmpty { j.optString("description", j.optString("text")) }
        if (body.isNotBlank()) b.iBtns.addView(TextView(ctx).apply { text = body; textSize = 13.5f; setTextColor(tSub); setPadding(ctx.dp(8), ctx.dp(4), ctx.dp(8), ctx.dp(8)) })
        val sections = j.optJSONArray("sections")
        if (sections != null) {
            for (sectionIndex in 0 until minOf(sections.length(), 10)) {
                val section = sections.optJSONObject(sectionIndex) ?: continue
                val heading = section.optString("title").ifBlank { section.optString("name") }
                if (heading.isNotBlank()) b.iBtns.addView(TextView(ctx).apply { text = heading; textSize = 13f; setTypeface(typeface, Typeface.BOLD); setTextColor(tText); setPadding(ctx.dp(8), ctx.dp(10), ctx.dp(8), ctx.dp(4)) })
                val rows = section.optJSONArray("rows") ?: JSONArray()
                for (rowIndex in 0 until minOf(rows.length(), 10)) {
                    val item = rows.optJSONObject(rowIndex) ?: continue
                    val actionId = item.optString("id")
                    if (actionId.isBlank()) continue
                    val button = TextView(ctx).apply {
                        text = item.optString("title").ifBlank { item.optString("label", "Pilih") } + if (item.optString("description").isNotBlank()) "\n${item.optString("description")}" else ""
                        textSize = 13.5f; setTextColor(tText); setPadding(ctx.dp(11), ctx.dp(10), ctx.dp(10), ctx.dp(10)); background = UiKit.round(track(out, acc), 11, ctx)
                        setOnClickListener { if (!selecting) act(m.id, JSONObject().put("act", "button").put("actionId", actionId)) }
                    }
                    b.iBtns.addView(button, LinearLayout.LayoutParams(-1, -2).apply { topMargin = ctx.dp(5) })
                }
            }
        }
        val cards = j.optJSONArray("cards") ?: JSONArray().also { if (j.has("title") || j.has("body")) it.put(j) }
        val scroll = android.widget.HorizontalScrollView(ctx).apply { isHorizontalScrollBarEnabled = false; clipToPadding = false }
        val row = LinearLayout(ctx).apply { orientation = LinearLayout.HORIZONTAL; setPadding(ctx.dp(2), ctx.dp(4), ctx.dp(12), ctx.dp(6)) }
        for (i in 0 until minOf(cards.length(), 10)) {
            val card = cards.optJSONObject(i) ?: continue
            val cardId = card.optString("id").ifEmpty { card.optString("cardId", "card_${i + 1}") }
            val panel = LinearLayout(ctx).apply { orientation = LinearLayout.VERTICAL; setPadding(ctx.dp(12), ctx.dp(12), ctx.dp(12), ctx.dp(12)); background = UiKit.round(track(out, acc), 14, ctx) }
            panel.addView(TextView(ctx).apply { text = card.optString("title").ifEmpty { "Pilihan ${i + 1}" }; textSize = 15f; setTypeface(typeface, Typeface.BOLD); setTextColor(tText) })
            val desc = card.optString("description").ifEmpty { card.optString("body", card.optString("text")) }
            if (desc.isNotBlank()) panel.addView(TextView(ctx).apply { text = desc; textSize = 13.5f; setTextColor(tSub); setPadding(0, ctx.dp(5), 0, ctx.dp(7)) })
            if (card.has("price")) panel.addView(TextView(ctx).apply { text = card.optString("priceLabel").ifEmpty { card.optString("price") }; textSize = 14f; setTypeface(typeface, Typeface.BOLD); setTextColor(if (out) Color.WHITE else acc) })
            val actions = card.optJSONArray("actions") ?: if (card === j) (j.optJSONArray("buttons") ?: JSONArray()) else JSONArray()
            for (a in 0 until minOf(actions.length(), 6)) {
                val action = actions.optJSONObject(a) ?: continue
                val actionId = action.optString("id").ifEmpty { action.optString("actionId") }
                if (actionId.isBlank()) continue
                val actionType = action.optString("type", action.optString("action", "callback")).lowercase()
                val actionValue = action.optString("url").ifEmpty { action.optString("value", action.optString("text")) }
                panel.addView(TextView(ctx).apply {
                    text = action.optString("label").ifEmpty { action.optString("title", "Buka") }; textSize = 13.5f; setTypeface(typeface, Typeface.BOLD); gravity = Gravity.CENTER
                    setTextColor(if (out) Color.WHITE else acc); setPadding(ctx.dp(9), ctx.dp(9), ctx.dp(9), ctx.dp(9)); background = UiKit.round(fill(out, acc), 12, ctx)
                    setOnClickListener {
                        if (selecting) return@setOnClickListener
                        act(m.id, JSONObject().put("act", "button").put("actionId", actionId).put("cardId", cardId))
                        if (actionType == "open_url" || actionType == "url") {
                            val uri = try { Uri.parse(actionValue) } catch (_: Exception) { null }
                            if (uri?.scheme == "https" && !uri.host.isNullOrBlank() && uri.userInfo == null) try { ctx.startActivity(Intent(Intent.ACTION_VIEW, uri)) } catch (_: Exception) { ctx.toast("Tautan tidak dapat dibuka") }
                        } else if (actionType == "copy" || actionType == "copy_text") {
                            try { val cm = ctx.getSystemService(Context.CLIPBOARD_SERVICE) as android.content.ClipboardManager; cm.setPrimaryClip(android.content.ClipData.newPlainText("RKA", actionValue)); ctx.toast("Teks disalin") } catch (_: Exception) { ctx.toast("Clipboard tidak tersedia") }
                        }
                    }
                }, LinearLayout.LayoutParams(-1, -2).apply { topMargin = ctx.dp(6) })
            }
            if (cardId.isNotBlank()) panel.addView(TextView(ctx).apply {
                text = if (st?.optString("selectedCardId") == cardId) "✓ Dipilih" else "Pilih kartu"; textSize = 12.5f; gravity = Gravity.CENTER; setTextColor(tSub); setPadding(0, ctx.dp(8), 0, 0)
                setOnClickListener { if (!selecting) act(m.id, JSONObject().put("act", "select_card").put("cardId", cardId)) }
            })
            row.addView(panel, LinearLayout.LayoutParams(ctx.dp(244), -2).apply { marginEnd = ctx.dp(9) })
        }
        if (cards.length() > 0) { scroll.addView(row); b.iBtns.addView(scroll, LinearLayout.LayoutParams(-1, -2)) }
        b.iFooter.text = "Kartu interaktif · ${st?.optJSONObject("actionCounts")?.length() ?: 0} jenis aksi"
        b.iFooter.visibility = View.VISIBLE
    }

    private fun bindAiRichMap(ctx: Context, b: ItemMsgBinding, j: JSONObject, tText: Int, tSub: Int) {
        val markers = JSONArray()
        val annotations = j.optJSONArray("annotations") ?: JSONArray()
        for (i in 0 until minOf(annotations.length(), 20)) {
            val item = annotations.optJSONObject(i) ?: continue
            markers.put(JSONObject().put("title", item.optString("title", "Titik ${i + 1}"))
                .put("latitude", item.optDouble("latitude", Double.NaN))
                .put("longitude", item.optDouble("longitude", Double.NaN)))
        }
        val map = JSONObject().put("title", j.optString("title", "Peta AI"))
            .put("latitude", j.optDouble("centerLatitude", Double.NaN))
            .put("longitude", j.optDouble("centerLongitude", Double.NaN)).put("markers", markers)
        bindMap(ctx, b, map, tText, tSub)
        b.iFooter.text = "Peta AI · ${annotations.length()} anotasi"
    }

    private fun bindAiRichTable(ctx: Context, b: ItemMsgBinding, j: JSONObject, tText: Int, tSub: Int) {
        val source = j.optJSONArray("rows") ?: JSONArray()
        val rows = JSONArray()
        for (i in 0 until minOf(source.length(), 31)) {
            val row = source.optJSONObject(i) ?: continue
            rows.put(row.optJSONArray("items") ?: JSONArray())
        }
        bindTable(ctx, b, JSONObject().put("title", j.optString("title", "Tabel AI")).put("rows", rows), tText, tSub)
        b.iFooter.text = "Tabel terstruktur AI · ${rows.length()} baris"
    }

    private fun bindAiRichCode(ctx: Context, b: ItemMsgBinding, j: JSONObject, tText: Int, tSub: Int) {
        val blocks = j.optJSONArray("codeBlocks") ?: JSONArray()
        val code = buildString {
            for (i in 0 until minOf(blocks.length(), 20)) {
                val block = blocks.optJSONObject(i) ?: continue
                if (isNotEmpty()) append("\n\n")
                append(block.optString("codeContent", block.optString("code")))
            }
        }
        bindCode(ctx, b, JSONObject().put("title", j.optString("title", "Kode AI"))
            .put("language", j.optString("codeLanguage", j.optString("language", "text"))).put("code", code), tText, tSub)
    }

    private fun bindAiRichLatex(ctx: Context, b: ItemMsgBinding, j: JSONObject, tText: Int, tSub: Int) {
        val rows = j.optJSONArray("expressions") ?: JSONArray()
        val expression = buildString {
            if (j.optString("text").isNotBlank()) append(j.optString("text")).append("\n\n")
            for (i in 0 until minOf(rows.length(), 20)) {
                val item = rows.optJSONObject(i) ?: continue
                if (isNotEmpty()) append("\n")
                append(item.optString("latexExpression", item.optString("expression")))
            }
        }
        bindLatex(ctx, b, JSONObject().put("title", j.optString("title", "Matematika AI")).put("expression", expression), tText, tSub)
    }

    private fun bindAiImageGrid(ctx: Context, b: ItemMsgBinding, m: Msg, j: JSONObject, acc: Int, tText: Int, tSub: Int) {
        val wrapped = JSONObject().put("_rkaType", "media_gallery").put("title", j.optString("title", "Galeri gambar AI"))
            .put("items", j.optJSONArray("items") ?: JSONArray())
        bindMediaBundle(ctx, b, m, wrapped, acc, tText, tSub)
    }

    private fun bindAiInlineImage(ctx: Context, b: ItemMsgBinding, m: Msg, j: JSONObject, acc: Int, tText: Int, tSub: Int) {
        val item = JSONObject().put("mediaId", j.optString("mediaId", j.optString("media_id")))
            .put("name", j.optString("alt", "Gambar inline AI")).put("caption", j.optString("caption"))
        val wrapped = JSONObject().put("_rkaType", "media_gallery").put("title", j.optString("caption", "Gambar inline AI"))
            .put("items", JSONArray().put(item))
        bindMediaBundle(ctx, b, m, wrapped, acc, tText, tSub)
    }

    private fun bindAiDynamicChart(ctx: Context, b: ItemMsgBinding, j: JSONObject, acc: Int, tText: Int, tSub: Int) {
        b.body.text = j.optString("title", "Grafik AI")
        val labels = j.optJSONArray("labels") ?: JSONArray()
        val series = j.optJSONArray("series") ?: JSONArray()
        var maxValue = 1.0
        for (i in 0 until minOf(series.length(), 6)) {
            val values = series.optJSONObject(i)?.optJSONArray("values") ?: continue
            for (n in 0 until values.length()) maxValue = maxOf(maxValue, kotlin.math.abs(values.optDouble(n, 0.0)))
        }
        for (i in 0 until minOf(series.length(), 6)) {
            val item = series.optJSONObject(i) ?: continue
            b.iBtns.addView(TextView(ctx).apply { text = item.optString("name", item.optString("label", "Data")); textSize = 12.5f; setTypeface(typeface, Typeface.BOLD); setTextColor(tSub); setPadding(ctx.dp(6), ctx.dp(6), 0, ctx.dp(3)) })
            val values = item.optJSONArray("values") ?: JSONArray()
            for (n in 0 until minOf(values.length(), labels.length(), 60)) {
                val value = values.optDouble(n, 0.0)
                val row = LinearLayout(ctx).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL }
                row.addView(TextView(ctx).apply { text = labels.optString(n); textSize = 11.5f; setTextColor(tSub) }, LinearLayout.LayoutParams(ctx.dp(82), -2))
                val trackView = FrameLayout(ctx).apply { background = UiKit.round(track(false, tSub), 6, ctx) }
                val bar = View(ctx).apply { background = UiKit.round(acc, 6, ctx) }
                trackView.addView(bar, FrameLayout.LayoutParams((ctx.dp(120) * (kotlin.math.abs(value) / maxValue).toFloat()).toInt().coerceAtLeast(ctx.dp(3)), ctx.dp(8), Gravity.CENTER_VERTICAL or Gravity.START))
                row.addView(trackView, LinearLayout.LayoutParams(0, ctx.dp(14), 1f))
                row.addView(TextView(ctx).apply { text = value.toString(); textSize = 11.5f; setTextColor(tText); gravity = Gravity.END }, LinearLayout.LayoutParams(ctx.dp(60), -2))
                b.iBtns.addView(row, LinearLayout.LayoutParams(-1, -2).apply { topMargin = ctx.dp(4) })
            }
        }
        b.iFooter.text = "Grafik ${j.optString("chartType", j.optString("type", "bar"))} · ${labels.length()} kategori"
    }

    private fun bindStudyQuiz(ctx: Context, b: ItemMsgBinding, m: Msg, j: JSONObject, st: JSONObject?, acc: Int, tText: Int, tSub: Int, selecting: Boolean) {
        b.body.text = j.optString("title", "Kuis belajar")
        val question = TextView(ctx).apply { text = j.optString("question"); textSize = 14.5f; setTypeface(typeface, Typeface.BOLD); setTextColor(tText); setPadding(ctx.dp(8), ctx.dp(5), ctx.dp(8), ctx.dp(8)) }
        b.iBtns.addView(question)
        val options = j.optJSONArray("options") ?: JSONArray()
        val answered = st?.optBoolean("answered") == true
        if (answered) {
            val ids = st?.optJSONObject("myResponse")?.optJSONArray("optionIds") ?: JSONArray()
            val selected = (0 until ids.length()).joinToString(", ") { ids.optString(it) }
            b.iBtns.addView(TextView(ctx).apply { text = "✓ Jawaban tersimpan: $selected"; textSize = 13f; setTextColor(acc); setPadding(ctx.dp(10), ctx.dp(8), ctx.dp(8), ctx.dp(8)) })
            if (j.optString("explanation").isNotBlank()) b.iBtns.addView(TextView(ctx).apply { text = j.optString("explanation"); textSize = 12.5f; setTextColor(tSub); setPadding(ctx.dp(10), ctx.dp(6), ctx.dp(8), ctx.dp(8)) })
        } else {
            val multiple = j.optString("answerMode", "single") == "multiple"
            val ids = mutableListOf<String>()
            val controls = mutableListOf<android.widget.CompoundButton>()
            val optionsView: android.view.ViewGroup = if (multiple) LinearLayout(ctx).apply { orientation = LinearLayout.VERTICAL } else RadioGroup(ctx).apply { orientation = RadioGroup.VERTICAL }
            for (i in 0 until minOf(options.length(), 8)) {
                val option = options.optJSONObject(i) ?: continue
                val id = option.optString("id")
                val control: android.widget.CompoundButton = if (multiple) CheckBox(ctx) else RadioButton(ctx)
                control.text = option.optString("label", option.optString("text")); control.textSize = 13f; control.setTextColor(tText); control.isEnabled = !selecting
                control.tag = id; controls.add(control); optionsView.addView(control)
            }
            b.iBtns.addView(optionsView)
            val submit = TextView(ctx).apply { text = "Kirim jawaban"; textSize = 13f; setTypeface(typeface, Typeface.BOLD); setTextColor(acc); setPadding(ctx.dp(12), ctx.dp(10), ctx.dp(12), ctx.dp(8)); isEnabled = !selecting; alpha = if (selecting) .5f else 1f
                setOnClickListener {
                    ids.clear(); controls.filter { it.isChecked }.forEach { ids.add(it.tag?.toString().orEmpty()) }
                    if (ids.isEmpty()) { ctx.toast("Pilih jawaban terlebih dahulu"); return@setOnClickListener }
                    if (!multiple && ids.size > 1) { ctx.toast("Pilih satu jawaban"); return@setOnClickListener }
                    isEnabled = false; act(m.id, JSONObject().put("act", "study_quiz_answer").put("optionIds", JSONArray(ids)))
                    ctx.toast("Jawaban dikirim")
                }
            }
            b.iBtns.addView(submit)
        }
        b.iFooter.text = "Kuis belajar · ${st?.optInt("participants", 0) ?: 0} peserta · jawaban privat"
    }

    private fun bindAiPromptSuggestions(ctx: Context, b: ItemMsgBinding, m: Msg, j: JSONObject, tText: Int, tSub: Int, selecting: Boolean) {
        b.body.text = j.optString("title").ifBlank { "Lanjutkan percakapan" }
        val rows = j.optJSONArray("suggestions") ?: JSONArray()
        for (i in 0 until minOf(rows.length(), 8)) {
            val item = rows.optJSONObject(i) ?: continue
            val id = item.optString("promptId").ifBlank { item.optString("id") }
            val prompt = item.optString("prompt").ifBlank { item.optString("text") }
            if (id.isBlank() || prompt.isBlank()) continue
            b.iBtns.addView(TextView(ctx).apply {
                text = prompt; textSize = 13.5f; setTextColor(tText); setPadding(ctx.dp(12), ctx.dp(10), ctx.dp(12), ctx.dp(10)); background = UiKit.round(track(out, ctx.accent()), 12, ctx)
                setOnClickListener { if (!selecting) act(m.id, JSONObject().put("act", "prompt_select").put("promptId", id)) }
            }, LinearLayout.LayoutParams(-1, -2).apply { topMargin = ctx.dp(5) })
        }
        b.iFooter.text = "Saran prompt · pilih untuk mengirim sebagai balasan"
    }

    private fun bindListMessage(ctx: Context, b: ItemMsgBinding, m: Msg, j: JSONObject, tText: Int, tSub: Int, out: Boolean, selecting: Boolean) {
        b.body.text = j.optString("title").ifBlank { "Pilih salah satu" }
        if (j.optString("body").isNotBlank()) b.iBtns.addView(TextView(ctx).apply { text = j.optString("body"); textSize = 13.5f; setTextColor(tSub); setPadding(ctx.dp(8), ctx.dp(4), ctx.dp(8), ctx.dp(7)) })
        val sections = j.optJSONArray("sections") ?: JSONArray()
        for (i in 0 until minOf(sections.length(), 10)) {
            val section = sections.optJSONObject(i) ?: continue
            val title = section.optString("title")
            if (title.isNotBlank()) b.iBtns.addView(TextView(ctx).apply { text = title; textSize = 13f; setTypeface(typeface, Typeface.BOLD); setTextColor(tText); setPadding(ctx.dp(8), ctx.dp(10), ctx.dp(8), ctx.dp(5)) })
            val rows = section.optJSONArray("rows") ?: JSONArray()
            for (n in 0 until minOf(rows.length(), 10)) {
                val row = rows.optJSONObject(n) ?: continue
                val id = row.optString("id")
                if (id.isBlank()) continue
                b.iBtns.addView(TextView(ctx).apply {
                    text = row.optString("title").ifBlank { row.optString("label", "Pilihan") } + if (row.optString("description").isNotBlank()) "\n${row.optString("description")}" else ""
                    textSize = 13.5f; setTextColor(tText); setPadding(ctx.dp(11), ctx.dp(10), ctx.dp(10), ctx.dp(10)); background = UiKit.round(track(out, ctx.accent()), 11, ctx)
                    setOnClickListener { if (!selecting) act(m.id, JSONObject().put("act", "button").put("actionId", id)) }
                }, LinearLayout.LayoutParams(-1, -2).apply { topMargin = ctx.dp(5) })
            }
        }
        b.iFooter.text = "Daftar interaktif · pilih satu opsi"
    }

    private fun bindSingleMedia(ctx: Context, b: ItemMsgBinding, m: Msg, j: JSONObject, tText: Int, tSub: Int) {
        val kind = j.optString("_rkaType").ifBlank { j.optString("k").ifBlank { j.optString("type") } }
        val mediaId = m.media ?: j.optString("mediaId").ifBlank { j.optString("media_id") }
        val name = j.optString("fileName").ifBlank { if (kind == "lottie_sticker") "stiker-animasi.${j.optString("format", "tgs")}" else "voice-note.${if (kind == "lottie_sticker") "tgs" else "ogg"}" }
        b.body.text = j.optString("title").ifBlank { if (kind == "lottie_sticker") "Stiker animasi" else "Voice note" }
        if (kind != "lottie_sticker") {
            val seconds = j.optDouble("durationSeconds", j.optDouble("duration", m.dur.toDouble())).toInt().coerceAtLeast(0)
            b.iBtns.addView(TextView(ctx).apply { text = "Audio · ${seconds / 60}:${(seconds % 60).toString().padStart(2, '0')}"; textSize = 12.5f; setTextColor(tSub); setPadding(ctx.dp(8), ctx.dp(5), ctx.dp(8), ctx.dp(5)) })
            if (j.optString("transcript").isNotBlank()) b.iBtns.addView(TextView(ctx).apply { text = j.optString("transcript"); textSize = 13.5f; setTextColor(tText); setPadding(ctx.dp(8), ctx.dp(4), ctx.dp(8), ctx.dp(8)); setTextIsSelectable(true) })
        }
        val row = TextView(ctx).apply { text = if (kind == "lottie_sticker") "↓  Unduh stiker animasi" else "↓  Unduh voice note"; textSize = 13.5f; setTextColor(tText); setPadding(ctx.dp(12), ctx.dp(12), ctx.dp(12), ctx.dp(12)); background = UiKit.round(track(false, tSub), 12, ctx) }
        b.iBtns.addView(row, LinearLayout.LayoutParams(-1, -2).apply { topMargin = ctx.dp(6) })
        row.setOnClickListener {
            if (mediaId.isBlank()) { ctx.toast("Lampiran media tidak tersedia"); return@setOnClickListener }
            row.isEnabled = false; row.alpha = .65f
            val ext = if (kind == "lottie_sticker") ".${j.optString("format", "tgs")}" else when (j.optString("codec")) { "mp3" -> ".mp3"; "aac" -> ".m4a"; else -> ".ogg" }
            Thread { val path = Net.fetchMedia(mediaId, ext); row.post { row.isEnabled = true; row.alpha = 1f; if (path != null) openFile(ctx, path, name) else ctx.toast("Media tidak dapat diunduh") } }.start()
        }
        b.iFooter.text = if (kind == "lottie_sticker") "Stiker animasi · file tervalidasi" else "Voice note · audio dan transkrip opsional"
    }

    private fun bindMusicMessage(ctx: Context, b: ItemMsgBinding, j: JSONObject, tText: Int, tSub: Int) {
        b.body.text = j.optString("title").ifBlank { "Musik" }
        val artist = j.optString("artist")
        val album = j.optString("album")
        val duration = j.optInt("durationSeconds", 0).coerceAtLeast(0)
        val metadata = listOf(artist, album, if (duration > 0) "${duration / 60}:${(duration % 60).toString().padStart(2, '0')}" else "").filter { it.isNotBlank() }.joinToString(" · ")
        if (metadata.isNotBlank()) b.iBtns.addView(TextView(ctx).apply { text = metadata; textSize = 12.5f; setTextColor(tSub); setPadding(ctx.dp(9), ctx.dp(4), ctx.dp(9), ctx.dp(8)) })
        val audioId = j.optString("audioMediaId")
        val songUri = j.optString("songUri")
        val play = TextView(ctx).apply {
            text = if (audioId.isNotBlank()) "▶  Putar / buka audio" else "↗  Buka sumber musik"
            textSize = 13.5f; setTypeface(typeface, Typeface.BOLD); setTextColor(tText); setPadding(ctx.dp(12), ctx.dp(12), ctx.dp(12), ctx.dp(12)); background = UiKit.round(track(false, ctx.accent()), 12, ctx)
        }
        b.iBtns.addView(play, LinearLayout.LayoutParams(-1, -2))
        play.setOnClickListener {
            if (audioId.isNotBlank()) {
                play.isEnabled = false
                Thread { val path = Net.fetchMedia(audioId, ".mp3"); play.post { play.isEnabled = true; if (path != null) openFile(ctx, path, j.optString("fileName").ifBlank { "musik.mp3" }) else ctx.toast("Audio tidak dapat diunduh") } }.start()
            } else {
                val uri = try { Uri.parse(songUri) } catch (_: Exception) { null }
                if (uri?.scheme == "https") try { ctx.startActivity(Intent(Intent.ACTION_VIEW, uri)) } catch (_: Exception) { ctx.toast("Sumber musik tidak dapat dibuka") } else ctx.toast("Sumber musik tidak tersedia")
            }
        }
        val lyrics = j.optJSONArray("lyrics")
        if (lyrics != null && lyrics.length() > 0) {
            val lyricText = (0 until minOf(lyrics.length(), 30)).mapNotNull { lyrics.optJSONObject(it)?.optString("text")?.takeIf(String::isNotBlank) }.joinToString("\n")
            if (lyricText.isNotBlank()) b.iBtns.addView(TextView(ctx).apply { text = lyricText; textSize = 13f; setTextColor(tSub); setPadding(ctx.dp(10), ctx.dp(10), ctx.dp(10), ctx.dp(8)); setLineSpacing(ctx.dp(3).toFloat(), 1f); maxLines = 12; setOnClickListener { maxLines = if (maxLines == 12) 80 else 12 } })
        }
        b.iFooter.text = "Music card · ${j.optString("style", "bubble").uppercase()}"
    }

    private fun bindAudioStickerMessage(ctx: Context, b: ItemMsgBinding, m: Msg, j: JSONObject, tText: Int, tSub: Int) {
        b.body.text = j.optString("altText").ifBlank { "Stiker bersuara" }
        val image = ImageView(ctx).apply { adjustViewBounds = true; scaleType = ImageView.ScaleType.FIT_CENTER; contentDescription = "Stiker"; minimumHeight = ctx.dp(96) }
        b.iBtns.addView(image, LinearLayout.LayoutParams(ctx.dp(144), ctx.dp(144)))
        val local = m.media?.takeIf { it.isNotBlank() }
        val stickerId = j.optString("stickerMediaId")
        if (local != null) image.setImageBitmap(Bitmaps.load(local, 420))
        else if (stickerId.isNotBlank()) Thread { val path = Net.fetchMedia(stickerId, ".webp"); image.post { if (path != null) image.setImageBitmap(Bitmaps.load(path, 420)) } }.start()
        val audioId = j.optString("audioMediaId")
        val button = TextView(ctx).apply { text = "▶  Putar suara stiker"; textSize = 13.5f; setTextColor(tText); setTypeface(typeface, Typeface.BOLD); setPadding(ctx.dp(12), ctx.dp(11), ctx.dp(12), ctx.dp(11)); background = UiKit.round(track(false, ctx.accent()), 12, ctx) }
        b.iBtns.addView(button, LinearLayout.LayoutParams(-1, -2))
        button.setOnClickListener { if (audioId.isBlank()) { ctx.toast("Audio stiker tidak tersedia"); return@setOnClickListener }; button.isEnabled = false; Thread { val path = Net.fetchMedia(audioId, ".ogg"); button.post { button.isEnabled = true; if (path != null) openFile(ctx, path, "audio-sticker.ogg") else ctx.toast("Audio stiker gagal diunduh") } }.start() }
        b.iFooter.text = "Audio sticker · ${j.optInt("durationSeconds", 0)} detik"
    }

    private fun bindConditionalReveal(ctx: Context, b: ItemMsgBinding, j: JSONObject, tText: Int, tSub: Int) {
        b.body.text = j.optString("title").ifBlank { "Pesan tersembunyi" }
        val preview = TextView(ctx).apply { text = j.optString("preview").ifBlank { "Konten disembunyikan sampai kamu membukanya." }; textSize = 13f; setTextColor(tSub); setPadding(ctx.dp(9), ctx.dp(6), ctx.dp(9), ctx.dp(8)) }
        val reveal = TextView(ctx).apply { text = j.optString("revealText", j.optString("content")); textSize = 14f; setTextColor(tText); setPadding(ctx.dp(10), ctx.dp(10), ctx.dp(10), ctx.dp(10)); background = UiKit.round(track(false, tSub), 10, ctx); visibility = View.GONE; setTextIsSelectable(true) }
        val action = TextView(ctx).apply { text = j.optString("revealLabel").ifBlank { "Buka pesan" }; textSize = 13.5f; setTypeface(typeface, Typeface.BOLD); setTextColor(ctx.accent()); setPadding(ctx.dp(9), ctx.dp(10), ctx.dp(9), ctx.dp(8)) }
        b.iBtns.addView(preview); b.iBtns.addView(action); b.iBtns.addView(reveal, LinearLayout.LayoutParams(-1, -2))
        action.setOnClickListener { val open = reveal.visibility != View.VISIBLE; reveal.visibility = if (open) View.VISIBLE else View.GONE; preview.visibility = if (open) View.GONE else View.VISIBLE; action.text = if (open) "Tutup pesan" else j.optString("revealLabel").ifBlank { "Buka pesan" } }
        b.iFooter.text = "Spoiler presentation · bukan enkripsi atau pesan privat"
    }

    private fun bindQuestionMessage(ctx: Context, b: ItemMsgBinding, m: Msg, j: JSONObject, tText: Int, tSub: Int, selecting: Boolean) {
        b.body.text = j.optString("question").ifBlank { j.optString("title", "Pertanyaan") }
        val options = j.optJSONArray("options") ?: JSONArray()
        for (i in 0 until minOf(options.length(), 8)) {
            val option = options.optJSONObject(i) ?: continue
            val id = option.optString("id")
            if (id.isBlank()) continue
            val button = TextView(ctx).apply { text = option.optString("label").ifBlank { option.optString("text", "Pilihan ${i + 1}") }; textSize = 13.5f; setTextColor(tText); setPadding(ctx.dp(12), ctx.dp(11), ctx.dp(12), ctx.dp(11)); background = UiKit.round(track(false, ctx.accent()), 11, ctx); isEnabled = !selecting }
            button.setOnClickListener { if (!selecting) { button.isEnabled = false; act(m.id, JSONObject().put("act", "button").put("actionId", id)) } }
            b.iBtns.addView(button, LinearLayout.LayoutParams(-1, -2).apply { topMargin = ctx.dp(5) })
        }
        b.iFooter.text = "Question · pilih satu opsi untuk membalas"
    }

    private fun bindStatusPrompt(ctx: Context, b: ItemMsgBinding, j: JSONObject, tText: Int, tSub: Int) {
        b.body.text = j.optString("title").ifBlank { "Prompt status" }
        val prompt = j.optString("prompt")
        b.iBtns.addView(TextView(ctx).apply { text = prompt; textSize = 14f; setTextColor(tText); setPadding(ctx.dp(10), ctx.dp(9), ctx.dp(10), ctx.dp(8)) })
        if (j.optString("hashtag").isNotBlank()) b.iBtns.addView(TextView(ctx).apply { text = j.optString("hashtag"); textSize = 12.5f; setTextColor(ctx.accent()); setPadding(ctx.dp(10), ctx.dp(3), ctx.dp(10), ctx.dp(8)) })
        val copy = TextView(ctx).apply { text = "Salin prompt"; textSize = 13.5f; setTypeface(typeface, Typeface.BOLD); setTextColor(ctx.accent()); setPadding(ctx.dp(10), ctx.dp(10), ctx.dp(10), ctx.dp(8)) }
        b.iBtns.addView(copy)
        copy.setOnClickListener { try { val clipboard = ctx.getSystemService(Context.CLIPBOARD_SERVICE) as android.content.ClipboardManager; clipboard.setPrimaryClip(android.content.ClipData.newPlainText("Prompt status", listOf(prompt, j.optString("hashtag")).filter { it.isNotBlank() }.joinToString(" "))); ctx.toast("Prompt disalin") } catch (_: Exception) { ctx.toast("Clipboard tidak tersedia") } }
        b.iFooter.text = "Status prompt · buat kontribusimu sendiri"
    }

    private fun bindInstantMedia(ctx: Context, b: ItemMsgBinding, m: Msg, j: JSONObject, tText: Int, tSub: Int, video: Boolean) {
        val mediaId = m.media?.takeIf { it.isNotBlank() } ?: j.optString("mediaId").ifBlank { j.optString("media_id") }
        val title = j.optString("title").ifBlank { if (video) "Video instan" else "Foto instan" }
        b.body.text = title; b.body.setTextColor(tText); b.body.setTypeface(null, Typeface.BOLD)
        if (!video) {
            val image = ImageView(ctx).apply { adjustViewBounds = true; scaleType = ImageView.ScaleType.CENTER_CROP; contentDescription = j.optString("altText").ifBlank { j.optString("caption", title) }; minimumHeight = ctx.dp(120) }
            b.iBtns.addView(image, LinearLayout.LayoutParams(-1, ctx.dp(190)))
            if (mediaId.isNotBlank()) Thread { val path = Net.fetchMedia(mediaId, ".jpg"); image.post { if (path != null) image.setImageBitmap(Bitmaps.load(path, 720)) } }.start()
            if (j.optString("caption").isNotBlank()) b.iBtns.addView(TextView(ctx).apply { text = j.optString("caption"); textSize = 13.5f; setTextColor(tText); setPadding(ctx.dp(8), ctx.dp(6), ctx.dp(8), ctx.dp(6)) })
            b.iFooter.text = "Instant image · media terdaftar"
        } else {
            val play = TextView(ctx).apply { text = "▶  Putar / buka video"; textSize = 14f; setTypeface(typeface, Typeface.BOLD); setTextColor(tText); setPadding(ctx.dp(13), ctx.dp(14), ctx.dp(13), ctx.dp(14)); background = UiKit.round(track(false, ctx.accent()), 12, ctx) }
            b.iBtns.addView(play, LinearLayout.LayoutParams(-1, -2))
            play.setOnClickListener { if (mediaId.isBlank()) { ctx.toast("Lampiran video tidak tersedia"); return@setOnClickListener }; play.isEnabled = false; Thread { val path = Net.fetchMedia(mediaId, ".mp4"); play.post { play.isEnabled = true; if (path != null) openFile(ctx, path, j.optString("fileName").ifBlank { "video-instan.mp4" }) else ctx.toast("Video tidak dapat diunduh") } }.start() }
            if (j.optString("caption").isNotBlank()) b.iBtns.addView(TextView(ctx).apply { text = j.optString("caption"); textSize = 13.5f; setTextColor(tText); setPadding(ctx.dp(8), ctx.dp(6), ctx.dp(8), ctx.dp(6)) })
            b.iFooter.text = "Instant video · diputar saat diketuk"
        }
    }

    private fun bindNewsletterAdminProfile(ctx: Context, b: ItemMsgBinding, j: JSONObject, tText: Int, tSub: Int) {
        val channelName = j.optString("channelName", "Channel")
        b.body.text = channelName
        b.body.setTextColor(tText)
        b.body.setTypeface(null, Typeface.BOLD)
        val row = LinearLayout(ctx).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL; setPadding(ctx.dp(9), ctx.dp(8), ctx.dp(9), ctx.dp(8)) }
        val avatarId = j.optString("avatarMediaId")
        if (avatarId.isNotBlank()) {
            val avatar = ImageView(ctx).apply { scaleType = ImageView.ScaleType.CENTER_CROP; contentDescription = "Avatar ${j.optString("adminDisplayName", "Admin")}"; background = UiKit.round(ctx.getColor(R.color.ck_chip), 40, ctx); clipToOutline = true }
            row.addView(avatar, LinearLayout.LayoutParams(ctx.dp(48), ctx.dp(48)).apply { marginEnd = ctx.dp(11) })
            Thread { val path = Net.fetchMedia(avatarId, ".jpg"); avatar.post { if (path != null) avatar.setImageBitmap(Bitmaps.load(path, 160)) } }.start()
        }
        row.addView(LinearLayout(ctx).apply {
            orientation = LinearLayout.VERTICAL
            addView(TextView(ctx).apply { text = j.optString("adminDisplayName", "Admin"); textSize = 14f; setTypeface(typeface, Typeface.BOLD); setTextColor(tText) })
            if (j.optString("about").isNotBlank()) addView(TextView(ctx).apply { text = j.optString("about"); textSize = 12.5f; setTextColor(tSub) })
        }, LinearLayout.LayoutParams(0, -2, 1f))
        b.iBtns.addView(row, LinearLayout.LayoutParams(-1, -2))
        b.iBtns.addView(TextView(ctx).apply { text = "ID channel · ${j.optString("channelId")} · Profil publik"; textSize = 11.5f; setTextColor(tSub); setPadding(ctx.dp(10), ctx.dp(4), ctx.dp(10), ctx.dp(7)) }, LinearLayout.LayoutParams(-1, -2))
        b.iFooter.text = "Profil admin channel · tidak memberikan hak admin"
        b.iBtns.visibility = View.VISIBLE
    }

    private fun bindEventCoverCard(ctx: Context, b: ItemMsgBinding, j: JSONObject, tText: Int, tSub: Int) {
        b.body.text = j.optString("title", "Cover acara"); b.body.setTextColor(tText); b.body.setTypeface(null, Typeface.BOLD)
        val mediaId = j.optString("coverMediaId")
        if (mediaId.isNotBlank()) {
            val image = ImageView(ctx).apply { adjustViewBounds = true; scaleType = ImageView.ScaleType.CENTER_CROP; contentDescription = j.optString("altText").ifBlank { j.optString("title", "Cover acara") }; minimumHeight = ctx.dp(120) }
            b.iBtns.addView(image, LinearLayout.LayoutParams(-1, ctx.dp(176)))
            Thread { val path = Net.fetchMedia(mediaId, ".jpg"); image.post { if (path != null) image.setImageBitmap(Bitmaps.load(path, 640)) } }.start()
        }
        if (j.optString("caption").isNotBlank()) b.iBtns.addView(TextView(ctx).apply { text = j.optString("caption"); textSize = 13.5f; setTextColor(tText); setPadding(ctx.dp(9), ctx.dp(7), ctx.dp(9), ctx.dp(5)) })
        b.iFooter.text = "Cover acara · ${j.optString("eventMessageId")}"
    }

    private fun bindMotionPhoto(ctx: Context, b: ItemMsgBinding, j: JSONObject, tText: Int, tSub: Int) {
        b.body.text = j.optString("title").ifBlank { "Motion photo" }
        val frame = FrameLayout(ctx)
        val image = ImageView(ctx).apply { adjustViewBounds = true; scaleType = ImageView.ScaleType.CENTER_CROP; contentDescription = j.optString("altText").ifBlank { "Foto bergerak" }; minimumHeight = ctx.dp(150) }
        frame.addView(image, FrameLayout.LayoutParams(-1, ctx.dp(190)))
        b.iBtns.addView(frame, LinearLayout.LayoutParams(-1, -2))
        val stillId = j.optString("stillMediaId")
        val motionId = j.optString("motionMediaId")
        if (stillId.isNotBlank()) Thread { val path = Net.fetchMedia(stillId, ".jpg"); image.post { if (path != null) image.setImageBitmap(Bitmaps.load(path, 640)) } }.start()
        val play = TextView(ctx).apply { text = "▶  Putar klip gerak"; textSize = 13.5f; setTypeface(typeface, Typeface.BOLD); setTextColor(tText); setPadding(ctx.dp(12), ctx.dp(11), ctx.dp(12), ctx.dp(11)); background = UiKit.round(track(false, ctx.accent()), 11, ctx) }
        b.iBtns.addView(play, LinearLayout.LayoutParams(-1, -2).apply { topMargin = ctx.dp(6) })
        play.setOnClickListener { if (motionId.isBlank()) { ctx.toast("Klip gerak tidak tersedia"); return@setOnClickListener }; play.isEnabled = false; Thread { val path = Net.fetchMedia(motionId, ".mp4"); play.post { play.isEnabled = true; if (path != null) openFile(ctx, path, "motion-photo.mp4") else ctx.toast("Klip tidak dapat diunduh") } }.start() }
        if (j.optString("caption").isNotBlank()) b.iBtns.addView(TextView(ctx).apply { text = j.optString("caption"); textSize = 13f; setTextColor(tSub); setPadding(ctx.dp(8), ctx.dp(7), ctx.dp(8), ctx.dp(5)) })
        b.iFooter.text = "Motion photo · foto dan klip terpisah"
    }

    private fun bindStickerAnnotation(ctx: Context, b: ItemMsgBinding, j: JSONObject, tText: Int, tSub: Int) {
        b.body.text = j.optString("title").ifBlank { "Anotasi media" }
        val frame = FrameLayout(ctx)
        val base = ImageView(ctx).apply { adjustViewBounds = true; scaleType = ImageView.ScaleType.FIT_CENTER; contentDescription = "Media dengan anotasi"; minimumHeight = ctx.dp(160) }
        frame.addView(base, FrameLayout.LayoutParams(-1, ctx.dp(210)))
        b.iBtns.addView(frame, LinearLayout.LayoutParams(-1, -2))
        val targetId = j.optString("targetMediaId")
        if (targetId.isNotBlank()) Thread { val path = Net.fetchMedia(targetId, ".jpg"); base.post { if (path != null) base.setImageBitmap(Bitmaps.load(path, 640)) } }.start()
        val annotations = j.optJSONArray("annotations") ?: JSONArray()
        for (i in 0 until minOf(annotations.length(), 20)) {
            val item = annotations.optJSONObject(i) ?: continue
            val kind = item.optString("kind", item.optString("type", "text"))
            val view = TextView(ctx).apply {
                text = when (kind) { "emoji" -> item.optString("emoji"); "sticker" -> "▣"; else -> item.optString("text") }
                textSize = if (kind == "emoji") 24f else 12.5f
                setTypeface(typeface, Typeface.BOLD); setTextColor(Color.WHITE); gravity = Gravity.CENTER
                setPadding(ctx.dp(4), ctx.dp(2), ctx.dp(4), ctx.dp(2)); background = UiKit.round(0xAA101820.toInt(), 8, ctx)
            }
            val x = item.optDouble("x", 50.0).coerceIn(0.0, 100.0); val y = item.optDouble("y", 50.0).coerceIn(0.0, 100.0)
            val lp = FrameLayout.LayoutParams(-2, -2, Gravity.TOP or Gravity.START)
            frame.addView(view, lp)
            // Position overlays only after FrameLayout has a measured size; frame.width is 0 before layout.
            frame.post {
                val measured = view.layoutParams as? FrameLayout.LayoutParams ?: return@post
                val maxX = (frame.width - view.measuredWidth).coerceAtLeast(0)
                val maxY = (frame.height - view.measuredHeight).coerceAtLeast(0)
                measured.leftMargin = (maxX * x / 100.0).toInt()
                measured.topMargin = (maxY * y / 100.0).toInt()
                view.layoutParams = measured
            }
            if (kind == "sticker" && item.optString("stickerMediaId").isNotBlank()) {
                val stickerId = item.optString("stickerMediaId")
                Thread { val path = Net.fetchMedia(stickerId, ".webp"); view.post { if (path != null) { val bmp = Bitmaps.load(path, 160); view.text = ""; view.background = null; view.setCompoundDrawablesWithIntrinsicBounds(null, null, null, null); val iv = ImageView(ctx).apply { setImageBitmap(bmp); layoutParams = FrameLayout.LayoutParams(ctx.dp(60), ctx.dp(60)) }; frame.removeView(view); frame.addView(iv, lp) } } }.start()
            }
        }
        b.iFooter.text = "Sticker annotation · posisi relatif terhadap media"
    }

    private fun bindRichDocument(ctx: Context, b: ItemMsgBinding, j: JSONObject, tText: Int, tSub: Int) {
        b.body.text = j.optString("title").ifBlank { "Dokumen" }
        if (j.optString("summary").isNotBlank()) b.iBtns.addView(TextView(ctx).apply { text = j.optString("summary"); textSize = 13.5f; setTextColor(tSub); setPadding(ctx.dp(8), ctx.dp(5), ctx.dp(8), ctx.dp(8)) })
        val blocks = j.optJSONArray("blocks") ?: JSONArray()
        for (i in 0 until minOf(blocks.length(), 30)) {
            val block = blocks.optJSONObject(i) ?: continue
            val kind = block.optString("type", "text")
            val view = TextView(ctx).apply {
                text = when (kind) { "list" -> (block.optJSONArray("items") ?: JSONArray()).let { a -> (0 until a.length()).joinToString("\n") { "• ${a.optString(it)}" } }; "code" -> block.optString("code", block.optString("text")); else -> block.optString("text", block.optString("value", block.optString("title"))) }
                textSize = if (kind == "heading") 15.5f else 13.5f; if (kind == "heading") setTypeface(typeface, Typeface.BOLD); if (kind == "code") typeface = Typeface.MONOSPACE
                setTextColor(tText); setPadding(ctx.dp(10), ctx.dp(8), ctx.dp(10), ctx.dp(8)); setTextIsSelectable(true)
            }
            b.iBtns.addView(view, LinearLayout.LayoutParams(-1, -2).apply { topMargin = ctx.dp(3) })
        }
        b.iFooter.text = "Dokumen kaya · teks terstruktur"
    }

    private fun bindAiRichResponse(ctx: Context, b: ItemMsgBinding, j: JSONObject, tText: Int, tSub: Int) {
        b.body.text = j.optString("title").ifBlank { "Jawaban AI" }
        val items = j.optJSONArray("items") ?: JSONArray()
        for (i in 0 until minOf(items.length(), 30)) {
            val item = items.optJSONObject(i) ?: continue
            val kind = item.optString("type")
            val label = when (kind) { "heading" -> item.optString("text", item.optString("title")); "code" -> item.optString("code"); "list" -> (item.optJSONArray("items") ?: JSONArray()).let { a -> (0 until a.length()).joinToString("\n") { "• ${a.optString(it)}" } }; "table" -> "Tabel · ${(item.optJSONArray("rows")?.length() ?: 0)} baris"; "map" -> "Peta · ${item.optDouble("latitude")}, ${item.optDouble("longitude")}"; "image" -> item.optString("url"); "source" -> item.optString("title", item.optString("url")); else -> item.optString("text") }
            if (label.isBlank()) continue
            b.iBtns.addView(TextView(ctx).apply { text = label; textSize = if (kind == "heading") 15f else 13.5f; if (kind == "heading") setTypeface(typeface, Typeface.BOLD); if (kind == "code") typeface = Typeface.MONOSPACE; setTextColor(tText); setTextIsSelectable(true); setPadding(ctx.dp(10), ctx.dp(7), ctx.dp(10), ctx.dp(7)); background = if (kind == "code") UiKit.round(track(false, tSub), 10, ctx) else null }, LinearLayout.LayoutParams(-1, -2).apply { topMargin = ctx.dp(3) })
        }
        b.iFooter.text = "Respons AI terstruktur · ${items.length()} komponen"
    }

    private fun bindQuiz(ctx: Context, b: ItemMsgBinding, m: Msg, j: JSONObject, st: JSONObject?, acc: Int, tText: Int, tSub: Int, out: Boolean, selecting: Boolean) {
        b.body.text = j.optString("title").ifEmpty { "Kuis" }
        val mine = st?.optJSONObject("quizMine")
        if (mine != null) {
            b.iBtns.addView(TextView(ctx).apply { text = "✓ Selesai · Skor ${mine.optInt("score")} dari ${mine.optInt("total")}"; textSize = 15f; setTypeface(typeface, Typeface.BOLD); setTextColor(tText); setPadding(ctx.dp(10), ctx.dp(12), ctx.dp(8), ctx.dp(8)) })
            b.iFooter.text = "${st.optInt("participants")} peserta mengerjakan"; return
        }
        val questions = j.optJSONArray("questions") ?: JSONArray()
        val groups = ArrayList<RadioGroup>()
        for (i in 0 until minOf(questions.length(), 50)) {
            val q = questions.optJSONObject(i) ?: continue
            b.iBtns.addView(TextView(ctx).apply { text = "${i + 1}. ${q.optString("prompt").ifEmpty { q.optString("question") }}"; textSize = 14f; setTypeface(typeface, Typeface.BOLD); setTextColor(tText); setPadding(ctx.dp(8), ctx.dp(10), ctx.dp(8), ctx.dp(4)) })
            val group = RadioGroup(ctx).apply { orientation = RadioGroup.VERTICAL }
            val options = q.optJSONArray("options") ?: JSONArray()
            for (k in 0 until minOf(options.length(), 8)) {
                val option = options.opt(k)
                val label = if (option is JSONObject) option.optString("label").ifEmpty { option.optString("text") } else option?.toString().orEmpty()
                group.addView(RadioButton(ctx).apply { text = label; textSize = 13.5f; setTextColor(tText); id = View.generateViewId(); tag = k })
            }
            groups.add(group); b.iBtns.addView(group)
        }
        b.iBtns.addView(TextView(ctx).apply {
            text = "Kirim jawaban"; gravity = Gravity.CENTER; textSize = 14f; setTypeface(typeface, Typeface.BOLD); setTextColor(Color.WHITE); setPadding(ctx.dp(12), ctx.dp(12), ctx.dp(12), ctx.dp(12)); background = UiKit.round(acc, 14, ctx)
            setOnClickListener {
                if (selecting) return@setOnClickListener
                val answers = JSONArray(); var complete = true
                groups.forEach { group -> val checked = group.findViewById<RadioButton>(group.checkedRadioButtonId); if (checked == null) complete = false else answers.put(checked.tag as Int) }
                if (!complete || groups.isEmpty()) { ctx.toast("Jawab semua pertanyaan terlebih dahulu"); return@setOnClickListener }
                act(m.id, JSONObject().put("act", "quiz_submit").put("answers", answers))
            }
        }, LinearLayout.LayoutParams(-1, -2).apply { topMargin = ctx.dp(8) })
        b.iFooter.text = "${st?.optInt("participants") ?: 0} peserta mengerjakan"
    }

    private fun bindCatalog(ctx: Context, b: ItemMsgBinding, m: Msg, j: JSONObject, st: JSONObject?, acc: Int, tText: Int, tSub: Int, out: Boolean, selecting: Boolean) {
        b.body.text = j.optString("title").ifEmpty { "Katalog" }
        val products = j.optJSONArray("products") ?: j.optJSONArray("items") ?: JSONArray().apply { if (j.has("id") || j.has("productId") || j.has("sku")) put(j) }
        for (i in 0 until minOf(products.length(), 50)) {
            val p = products.optJSONObject(i) ?: continue
            val id = p.optString("id").ifEmpty { p.optString("productId", p.optString("sku")) }
            val name = p.optString("title").ifEmpty { p.optString("name", "Produk") }
            val price = p.optLong("price", p.optLong("unitPrice", p.optLong("amount")))
            val card = LinearLayout(ctx).apply { orientation = LinearLayout.VERTICAL; setPadding(ctx.dp(10), ctx.dp(9), ctx.dp(10), ctx.dp(9)); background = UiKit.round(track(out, acc), 12, ctx) }
            card.addView(TextView(ctx).apply { text = name; textSize = 14f; setTypeface(typeface, Typeface.BOLD); setTextColor(tText) })
            card.addView(TextView(ctx).apply { text = UiKit.rupiah(price); textSize = 13f; setTextColor(tSub); setPadding(0, ctx.dp(3), 0, ctx.dp(5)) })
            card.addView(TextView(ctx).apply { text = "+  Tambah ke keranjang"; textSize = 13f; setTypeface(typeface, Typeface.BOLD); setTextColor(if (out) Color.WHITE else acc); setPadding(0, ctx.dp(5), 0, 0); setOnClickListener { if (!selecting) act(m.id, JSONObject().put("act", "cart_add").put("productId", id).put("quantity", 1)) } })
            b.iBtns.addView(card, LinearLayout.LayoutParams(-1, -2).apply { topMargin = ctx.dp(6) })
        }
        val cart = st?.optJSONArray("cartMine") ?: JSONArray()
        val total = st?.optLong("cartTotal") ?: 0L
        b.iBtns.addView(TextView(ctx).apply { text = "Keranjang: ${cart.length()} produk · ${UiKit.rupiah(total)}"; textSize = 13.5f; setTypeface(typeface, Typeface.BOLD); setTextColor(tText); setPadding(ctx.dp(8), ctx.dp(10), ctx.dp(8), ctx.dp(5)) })
        if (cart.length() > 0) b.iBtns.addView(TextView(ctx).apply {
            text = "Ajukan pesanan"; gravity = Gravity.CENTER; textSize = 14f; setTypeface(typeface, Typeface.BOLD); setTextColor(Color.WHITE); setPadding(ctx.dp(12), ctx.dp(12), ctx.dp(12), ctx.dp(12)); background = UiKit.round(acc, 14, ctx)
            setOnClickListener { if (!selecting) act(m.id, JSONObject().put("act", "order_create")) }
        }, LinearLayout.LayoutParams(-1, -2).apply { topMargin = ctx.dp(5) })
        val orders = st?.optJSONArray("orders") ?: JSONArray()
        if (orders.length() > 0) b.iBtns.addView(TextView(ctx).apply { text = "Pesanan"; textSize = 14f; setTypeface(typeface, Typeface.BOLD); setTextColor(tText); setPadding(ctx.dp(8), ctx.dp(12), 0, ctx.dp(4)) })
        for (i in 0 until minOf(orders.length(), 20)) {
            val order = orders.optJSONObject(i) ?: continue
            val orderId = order.optString("id")
            val status = order.optString("status", "baru")
            val seller = m.outgoing
            val box = LinearLayout(ctx).apply { orientation = LinearLayout.VERTICAL; setPadding(ctx.dp(10), ctx.dp(9), ctx.dp(10), ctx.dp(9)); background = UiKit.round(track(out, acc), 12, ctx) }
            box.addView(TextView(ctx).apply { text = "${orderId.takeLast(8)} · ${statusLabel(status)}"; textSize = 13.5f; setTypeface(typeface, Typeface.BOLD); setTextColor(tText) })
            box.addView(TextView(ctx).apply { text = UiKit.rupiah(order.optLong("total")); textSize = 13f; setTextColor(tSub); setPadding(0, ctx.dp(3), 0, ctx.dp(4)) })
            val actions = LinearLayout(ctx).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.END }
            fun orderAction(label: String, next: String, danger: Boolean = false) {
                actions.addView(TextView(ctx).apply {
                    text = label; textSize = 12.5f; setTypeface(typeface, Typeface.BOLD); gravity = Gravity.CENTER; setPadding(ctx.dp(10), ctx.dp(8), ctx.dp(10), ctx.dp(8)); setTextColor(if (danger) 0xFFE5484D.toInt() else acc)
                    setOnClickListener { if (!selecting) act(m.id, JSONObject().put("act", "order_status").put("orderId", orderId).put("status", next)) }
                }, LinearLayout.LayoutParams(-2, -2).apply { marginStart = ctx.dp(5) })
            }
            if (seller) when (status) { "baru" -> { orderAction("Tolak", "ditolak", true); orderAction("Terima", "diterima") }; "diterima" -> orderAction("Kirim", "dikirim"); "dikirim" -> orderAction("Selesai", "selesai") }
            else if (status == "baru") orderAction("Batalkan", "batal", true)
            if (actions.childCount > 0) box.addView(actions)
            b.iBtns.addView(box, LinearLayout.LayoutParams(-1, -2).apply { topMargin = ctx.dp(6) })
        }
        b.iFooter.text = "Katalog · harga dan pesanan dicatat dalam chat"
    }

    private fun bindMediaBundle(ctx: Context, b: ItemMsgBinding, m: Msg, j: JSONObject, acc: Int, tText: Int, tSub: Int) {
        val kind = j.optString("_rkaType", j.optString("k", "media"))
        if (kind == "audio_transcript") {
            b.body.text = j.optString("title").ifEmpty { "Transkrip audio" }
            b.iBtns.addView(TextView(ctx).apply { text = j.optString("transcript").ifEmpty { j.optString("text") }; textSize = 13.5f; setTextColor(tText); setTextIsSelectable(true); setPadding(ctx.dp(10), ctx.dp(8), ctx.dp(8), ctx.dp(8)) })
        } else {
            val items = j.optJSONArray("items") ?: j.optJSONArray("stickers") ?: JSONArray()
            b.body.text = j.optString("title").ifEmpty { if (kind == "album" || kind == "media_gallery") "Galeri media" else if (kind == "file_bundle") "Paket file" else "Paket stiker" }
            for (i in 0 until minOf(items.length(), 20)) {
                val item = items.opt(i)
                val obj = item as? JSONObject
                val mediaId = if (item is String) item else obj?.optString("mediaId").orEmpty().ifEmpty { obj?.optString("media_id").orEmpty() }
                val name = obj?.optString("name").orEmpty().ifEmpty { obj?.optString("title").orEmpty().ifEmpty { "Lampiran ${i + 1}" } }
                if (mediaId.isBlank()) continue
                if (kind == "album" || kind == "media_gallery" || kind == "sticker_pack" || kind == "sticker_pack_message") {
                    val image = ImageView(ctx).apply {
                        scaleType = ImageView.ScaleType.CENTER_CROP
                        background = UiKit.round(track(false, tSub), 12, ctx)
                        contentDescription = name
                        layoutParams = LinearLayout.LayoutParams(-1, ctx.dp(184)).apply { topMargin = ctx.dp(7) }
                    }
                    b.iBtns.addView(image)
                    val ext = when {
                        name.endsWith(".png", true) -> ".png"
                        name.endsWith(".webp", true) -> ".webp"
                        name.endsWith(".gif", true) -> ".gif"
                        else -> ".jpg"
                    }
                    Thread {
                        val path = Net.fetchMedia(mediaId, ext)
                        if (path != null) {
                            val bitmap = Bitmaps.load(path, 900)
                            image.post {
                                if (bitmap != null) image.setImageBitmap(bitmap)
                                image.setOnClickListener { try { ctx.startActivity(Intent(ctx, ViewerActivity::class.java).putExtra("path", path).putExtra("type", Msg.IMAGE).putExtra("mid", mediaId)) } catch (_: Exception) { ctx.toast("Media tidak dapat dibuka") } }
                            }
                        } else image.post { image.contentDescription = "$name · gagal dimuat" }
                    }.start()
                } else {
                    val row = TextView(ctx).apply {
                        text = "↓  $name"
                        textSize = 13.5f
                        setTextColor(if (kind == "sticker_pack" || kind == "sticker_pack_message") acc else tText)
                        setPadding(ctx.dp(10), ctx.dp(10), ctx.dp(8), ctx.dp(10))
                        background = UiKit.round(track(false, tSub), 10, ctx)
                    }
                    b.iBtns.addView(row, LinearLayout.LayoutParams(-1, -2).apply { topMargin = ctx.dp(5) })
                    val ext = name.substringAfterLast('.', "bin").lowercase().let { if (it.matches(Regex("[a-z0-9]{1,8}"))) ".$it" else ".bin" }
                    row.setOnClickListener {
                        row.isEnabled = false; row.alpha = .65f
                        Thread {
                            val path = Net.fetchMedia(mediaId, ext)
                            row.post {
                                row.isEnabled = true; row.alpha = 1f
                                if (path != null) openFile(ctx, path, name) else ctx.toast("File tidak dapat diunduh")
                            }
                        }.start()
                    }
                }
            }
        }
        b.iFooter.text = "Media terstruktur RKA"
    }

    private fun statusLabel(s: String) = when (s) { "baru" -> "Menunggu konfirmasi"; "diterima" -> "Diterima penjual"; "dikirim" -> "Sedang dikirim"; "selesai" -> "Selesai"; "ditolak" -> "Ditolak penjual"; "batal" -> "Dibatalkan pembeli"; else -> s }

    private fun bindOrder(ctx: Context, b: ItemMsgBinding, m: Msg, j: JSONObject, st: JSONObject?, acc: Int, tText: Int, tSub: Int, out: Boolean, selecting: Boolean) {
        val shop = j.optString("shop"); val buyer = j.optString("buyer")
        b.body.text = if (m.outgoing) "Pesanan ke $shop" else "Pesanan dari ${buyer.ifEmpty { "pembeli" }}"
        val items = j.optJSONArray("items") ?: JSONArray(); var total = 0L
        for (i in 0 until items.length()) {
            val item = items.getJSONObject(i); val q = item.optInt("q", 1); val p = item.optLong("p"); total += q * p
            val line = LinearLayout(ctx).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL; setPadding(ctx.dp(10), ctx.dp(8), ctx.dp(10), ctx.dp(8)); background = UiKit.round(track(out, acc), 12, ctx) }
            line.addView(TextView(ctx).apply { text = "${q}x"; textSize = 13.5f; setTypeface(typeface, Typeface.BOLD); setTextColor(if (out) Color.WHITE else acc) }, LinearLayout.LayoutParams(ctx.dp(30), -2))
            line.addView(TextView(ctx).apply { text = item.optString("n"); textSize = 14f; setTextColor(tText) }, LinearLayout.LayoutParams(0, -2, 1f))
            line.addView(TextView(ctx).apply { text = UiKit.rupiah(q * p); textSize = 13.5f; setTextColor(tSub) })
            b.iBtns.addView(line, LinearLayout.LayoutParams(-1, -2).apply { topMargin = ctx.dp(5) })
        }
        b.iBtns.addView(TextView(ctx).apply { text = "Total  " + UiKit.rupiah(j.optLong("total", total)); textSize = 15f; setTypeface(typeface, Typeface.BOLD); setTextColor(tText); gravity = Gravity.END; setPadding(0, ctx.dp(9), ctx.dp(4), ctx.dp(2)) }, LinearLayout.LayoutParams(-1, -2))
        val note = j.optString("note"); if (note.isNotEmpty()) b.iBtns.addView(TextView(ctx).apply { text = "Catatan: $note"; textSize = 13f; setTextColor(tSub); setPadding(ctx.dp(4), ctx.dp(2), 0, ctx.dp(2)) })
        val s = st?.optString("status") ?: "baru"
        b.iFooter.text = "Status: " + statusLabel(s)
        val seller = !m.outgoing
        fun btn(t: String, status: String, danger: Boolean = false) = TextView(ctx).apply {
            text = t; textSize = 14f; setTypeface(typeface, Typeface.BOLD); gravity = Gravity.CENTER
            setTextColor(if (danger) (if (out) 0xFFFFD6D6.toInt() else 0xFFE5484D.toInt()) else if (out) Color.WHITE else acc); setPadding(ctx.dp(8), ctx.dp(11), ctx.dp(8), ctx.dp(11))
            background = UiKit.round(if (out) 0x33FFFFFF else ColorUtils.setAlphaComponent(if (danger) 0xFFE5484D.toInt() else acc, 28), 14, ctx)
            setOnClickListener { if (!selecting) act(m.id, JSONObject().put("act", "status").put("s", status)) }
        }
        val acts = LinearLayout(ctx).apply { orientation = LinearLayout.HORIZONTAL }
        if (seller) when (s) {
            "baru" -> { acts.addView(btn("Tolak", "ditolak", true), LinearLayout.LayoutParams(0, -2, 1f).apply { marginEnd = ctx.dp(6) }); acts.addView(btn("Terima", "diterima"), LinearLayout.LayoutParams(0, -2, 1f)) }
            "diterima" -> acts.addView(btn("Tandai dikirim", "dikirim"), LinearLayout.LayoutParams(-1, -2))
            "dikirim" -> acts.addView(btn("Tandai selesai", "selesai"), LinearLayout.LayoutParams(-1, -2))
        } else if (s == "baru") acts.addView(btn("Batalkan pesanan", "batal", true), LinearLayout.LayoutParams(-1, -2))
        if (acts.childCount > 0) b.iBtns.addView(acts, LinearLayout.LayoutParams(-1, -2).apply { topMargin = ctx.dp(8) })
    }

    // ---------------------------------------------------------------- dialog pembuat
    fun createPoll(ctx: Context, chat: String) = createPoll(ctx) { body -> Chat.sendRich(chat, body) }

    fun createPoll(ctx: Context, send: (String) -> Unit) {
        UiKit.sheet(ctx, "Buat poling", "Anggota bisa memilih dan hasilnya tampil langsung.") { box, dlg ->
            val q = UiKit.field(ctx, "Pertanyaan", max = 200); box.addView(q)
            val list = LinearLayout(ctx).apply { orientation = LinearLayout.VERTICAL }
            val fields = ArrayList<android.widget.EditText>()
            fun add() { if (fields.size >= 10) return; val f = UiKit.field(ctx, "Opsi ${fields.size + 1}", max = 100); fields.add(f); list.addView(f) }
            add(); add(); box.addView(list)
            val more = UiKit.soft(ctx, "+  Tambah opsi") { add(); if (fields.size >= 10) (list.parent as? View)?.let { } }
            box.addView(more, LinearLayout.LayoutParams(-1, ctx.dp(46)).apply { bottomMargin = ctx.dp(8) })
            val multi = com.google.android.material.materialswitch.MaterialSwitch(ctx).apply { text = "Boleh pilih lebih dari satu"; setTextColor(ctx.getColor(R.color.ck_text)); textSize = 14.5f }
            box.addView(multi, LinearLayout.LayoutParams(-1, -2).apply { bottomMargin = ctx.dp(14) })
            box.addView(UiKit.primary(ctx, "Kirim poling") {
                val opts = fields.map { it.text.toString().trim() }.filter { it.isNotEmpty() }
                if (q.text.toString().isBlank()) { ctx.toast("Tulis pertanyaannya"); return@primary }
                if (opts.size < 2) { ctx.toast("Isi minimal dua opsi"); return@primary }
                send(JSONObject().put("k", "poll").put("q", q.text.toString().trim()).put("opts", JSONArray(opts)).put("multi", multi.isChecked).toString())
                dlg.dismiss()
            })
        }
    }


    fun createEvent(ctx: Context, chat: String) {
        UiKit.sheet(ctx, "Buat event", "Bagikan jadwal dan minta konfirmasi kehadiran.") { box, dlg ->
            val title=UiKit.field(ctx,"Nama acara",max=120);box.addView(title)
            val description=UiKit.field(ctx,"Deskripsi (opsional)",max=500);box.addView(description)
            val starts=UiKit.field(ctx,"Waktu mulai (contoh: 2026-12-01T19:00:00+07:00)",max=80);box.addView(starts)
            val location=UiKit.field(ctx,"Lokasi (opsional)",max=160);box.addView(location)
            box.addView(UiKit.primary(ctx,"Kirim event"){
                if(title.text.isNullOrBlank()){ctx.toast("Isi nama acara");return@primary}
                Chat.sendRich(chat,JSONObject().put("k","event").put("title",title.text.toString().trim()).put("description",description.text.toString().trim()).put("startsAt",starts.text.toString().trim()).put("location",location.text.toString().trim()).toString())
                dlg.dismiss()
            })
        }
    }

    fun createForm(ctx: Context, chat: String) {
        UiKit.sheet(ctx, "Buat formulir", "Kirim pertanyaan sederhana yang bisa diisi anggota chat.") { box, dlg ->
            val title=UiKit.field(ctx,"Judul formulir",max=120);box.addView(title)
            val description=UiKit.field(ctx,"Petunjuk (opsional)",max=300);box.addView(description)
            val questions=UiKit.field(ctx,"Pertanyaan (satu per baris)",multi=true,max=1000);questions.minLines=3;box.addView(questions)
            box.addView(UiKit.primary(ctx,"Kirim formulir"){
                val labels=questions.text.toString().lines().map{it.trim().take(100)}.filter{it.isNotEmpty()}.take(20)
                if(title.text.isNullOrBlank()||labels.isEmpty()){ctx.toast("Isi judul dan minimal satu pertanyaan");return@primary}
                val fields=JSONArray();labels.forEachIndexed{i,label->fields.put(JSONObject().put("id","field_${i+1}").put("label",label).put("type","text").put("required",false))}
                Chat.sendRich(chat,JSONObject().put("k","form").put("title",title.text.toString().trim()).put("description",description.text.toString().trim()).put("fields",fields).toString())
                dlg.dismiss()
            })
        }
    }

    fun createTasks(ctx: Context, chat: String, prefill: List<String> = emptyList()) {
        UiKit.sheet(ctx, "Daftar tugas bersama", "Semua anggota bisa mencentang, menambah, dan menghapus tugas.") { box, dlg ->
            val title = UiKit.field(ctx, "Judul (mis. Belanja bulanan)", max = 100); box.addView(title)
            val items = UiKit.field(ctx, "Satu tugas per baris", text = prefill.joinToString("\n"), multi = true); items.minLines = 5; box.addView(items)
            box.addView(UiKit.primary(ctx, "Kirim daftar") {
                val list = items.text.toString().lines().map { it.trim().take(120) }.filter { it.isNotEmpty() }.take(50)
                if (list.isEmpty() && title.text.isNullOrBlank()) { ctx.toast("Isi judul atau tugasnya"); return@primary }
                Chat.sendRich(chat, JSONObject().put("k", "tasks").put("title", title.text.toString().trim()).put("items", JSONArray(list)).toString())
                dlg.dismiss()
            })
        }
    }

    fun createSurvey(ctx: Context, chat: String) {
        UiKit.sheet(ctx, "Buat survei", "Pertanyaan jawaban singkat yang disimpan privat per peserta.") { box, dlg ->
            val title=UiKit.field(ctx,"Judul survei",max=120);box.addView(title)
            val prompts=UiKit.field(ctx,"Satu pertanyaan per baris",multi=true,max=1000);prompts.minLines=4;box.addView(prompts)
            box.addView(UiKit.primary(ctx,"Kirim survei") {
                val rows=prompts.text.toString().lines().map { it.trim().take(180) }.filter { it.isNotEmpty() }.take(20)
                if(title.text.isNullOrBlank()||rows.isEmpty()){ctx.toast("Isi judul dan minimal satu pertanyaan");return@primary}
                val questions=JSONArray();rows.forEachIndexed{i,q->questions.put(JSONObject().put("id","q_${i+1}").put("prompt",q).put("type","text").put("required",false))}
                Chat.sendRich(chat,JSONObject().put("k","survey").put("title",title.text.toString().trim()).put("questions",questions).toString());dlg.dismiss()
            })
        }
    }

    fun createFeedback(ctx: Context, chat: String) {
        UiKit.sheet(ctx, "Minta penilaian", "Penerima memberi nilai 1–5; komentar tidak dibagikan ke peserta lain.") { box, dlg ->
            val title=UiKit.field(ctx,"Pertanyaan",text="Seberapa membantu pesan ini?",max=160);box.addView(title)
            box.addView(UiKit.primary(ctx,"Kirim permintaan penilaian") { if(title.text.isNullOrBlank()){ctx.toast("Isi pertanyaan");return@primary};Chat.sendRich(chat,JSONObject().put("k","bot_feedback").put("title",title.text.toString().trim()).toString());dlg.dismiss() })
        }
    }

    fun createReminder(ctx: Context, chat: String) {
        UiKit.sheet(ctx, "Buat pengingat", "Penerima bisa menandai selesai atau menunda pengingat.") { box, dlg ->
            val title=UiKit.field(ctx,"Isi pengingat",max=180);box.addView(title)
            val due=UiKit.field(ctx,"Waktu (opsional, ISO 8601)",max=80);box.addView(due)
            box.addView(UiKit.primary(ctx,"Kirim pengingat") { if(title.text.isNullOrBlank()){ctx.toast("Isi pengingat");return@primary};val payload=JSONObject().put("k","reminder").put("title",title.text.toString().trim());if(due.text.isNotBlank())payload.put("dueAt",due.text.toString().trim());Chat.sendRich(chat,payload.toString());dlg.dismiss() })
        }
    }

    fun createRichCard(ctx: Context, chat: String) {
        UiKit.sheet(ctx, "Buat kartu interaktif", "Kartu berisi informasi dan tombol yang menjalankan aksi terdaftar.") { box, dlg ->
            val title=UiKit.field(ctx,"Judul kartu",max=120);box.addView(title)
            val body=UiKit.field(ctx,"Deskripsi",multi=true,max=600);box.addView(body)
            val reply=UiKit.field(ctx,"Teks balasan tombol",text="Saya tertarik",max=200);box.addView(reply)
            box.addView(UiKit.primary(ctx,"Kirim kartu") { if(title.text.isNullOrBlank()||reply.text.isNullOrBlank()){ctx.toast("Judul dan teks aksi wajib");return@primary};val actions=JSONArray().put(JSONObject().put("id","reply").put("type","reply").put("label","Balas").put("text",reply.text.toString().trim()));Chat.sendRich(chat,JSONObject().put("k","rich_card").put("title",title.text.toString().trim()).put("body",body.text.toString().trim()).put("actions",actions).toString());dlg.dismiss() })
        }
    }

    fun createQuiz(ctx: Context, chat: String) {
        UiKit.sheet(ctx, "Buat kuis", "Kuis satu pertanyaan dengan skor yang dihitung server.") { box, dlg ->
            val title=UiKit.field(ctx,"Judul kuis",max=120);box.addView(title)
            val prompt=UiKit.field(ctx,"Pertanyaan",max=240);box.addView(prompt)
            val options=UiKit.field(ctx,"Pilihan (satu per baris)",multi=true,max=500);options.minLines=3;box.addView(options)
            val correct=UiKit.field(ctx,"Nomor jawaban benar (mulai dari 1)",text="1",max=2);box.addView(correct)
            box.addView(UiKit.primary(ctx,"Kirim kuis") { val opts=options.text.toString().lines().map{it.trim().take(120)}.filter{it.isNotEmpty()}.take(8);val index=(correct.text.toString().toIntOrNull()?:0)-1;if(title.text.isNullOrBlank()||prompt.text.isNullOrBlank()||opts.size<2||index !in opts.indices){ctx.toast("Isi judul, pertanyaan, minimal dua pilihan, dan nomor jawaban yang valid");return@primary};val q=JSONObject().put("prompt",prompt.text.toString().trim()).put("options",JSONArray(opts)).put("correctIndex",index);Chat.sendRich(chat,JSONObject().put("k","quiz").put("title",title.text.toString().trim()).put("questions",JSONArray().put(q)).toString());dlg.dismiss() })
        }
    }

    fun createRichUtility(ctx: Context, chat: String, kind: String) {
        val label = when (kind) { "code_block" -> "Blok kode"; "table" -> "Tabel"; "map" -> "Peta/lokasi"; "rich_text" -> "Teks kaya"; "link_preview" -> "Pratinjau tautan"; else -> "Pesan terstruktur" }
        UiKit.sheet(ctx, "Buat $label", "Konten akan divalidasi dan dirender sebagai pesan RKA.") { box, dlg ->
            val title = UiKit.field(ctx, "Judul", max = 160); box.addView(title)
            val primary = when (kind) {
                "code_block" -> UiKit.field(ctx, "Kode", multi = true, max = 24000)
                "table" -> UiKit.field(ctx, "Baris tabel · gunakan | untuk memisahkan sel", multi = true, max = 5000)
                "map" -> UiKit.field(ctx, "Alamat atau nama lokasi", max = 240)
                "rich_text" -> UiKit.field(ctx, "Isi teks", multi = true, max = 4000)
                else -> UiKit.field(ctx, "URL HTTPS", max = 1000)
            }
            box.addView(primary)
            val secondary = when (kind) {
                "code_block" -> UiKit.field(ctx, "Bahasa (opsional)", text = "text", max = 32)
                "table" -> UiKit.field(ctx, "Header kolom · pisahkan dengan |", max = 500)
                "map" -> UiKit.field(ctx, "Koordinat · latitude,longitude (opsional)", max = 80)
                "rich_text" -> null
                else -> UiKit.field(ctx, "Deskripsi (opsional)", multi = true, max = 1000)
            }
            if (secondary != null) box.addView(secondary)
            box.addView(UiKit.primary(ctx, "Kirim $label") {
                if (title.text.isNullOrBlank()) { ctx.toast("Judul wajib diisi"); return@primary }
                val payload = JSONObject().put("k", kind).put("title", title.text.toString().trim())
                when (kind) {
                    "code_block" -> {
                        if (primary.text.isNullOrBlank()) { ctx.toast("Kode tidak boleh kosong"); return@primary }
                        payload.put("code", primary.text.toString()).put("language", secondary?.text?.toString()?.trim().orEmpty().ifBlank { "text" })
                    }
                    "table" -> {
                        val cols = secondary?.text?.toString().orEmpty().split('|').map { it.trim().take(100) }.filter { it.isNotEmpty() }.take(12)
                        val rows = primary.text.toString().lines().map { line -> line.split('|').map { it.trim().take(300) } }.filter { it.any(String::isNotBlank) }.take(30)
                        if (cols.isEmpty() || rows.isEmpty() || rows.any { it.size > 12 }) { ctx.toast("Isi header dan baris tabel menggunakan pemisah |"); return@primary }
                        payload.put("columns", JSONArray(cols))
                        payload.put("rows", JSONArray().also { arr -> rows.forEach { arr.put(JSONArray(it)) } })
                    }
                    "map" -> {
                        val address = primary.text.toString().trim()
                        if (address.isBlank()) { ctx.toast("Isi alamat atau nama lokasi"); return@primary }
                        payload.put("address", address)
                        val coords = secondary?.text?.toString().orEmpty().trim()
                        if (coords.isNotBlank()) {
                            val pair = coords.split(',').map { it.trim().toDoubleOrNull() }
                            val latitude = pair.getOrNull(0)
                            val longitude = pair.getOrNull(1)
                            if (pair.size != 2 || latitude == null || longitude == null || latitude !in -90.0..90.0 || longitude !in -180.0..180.0) { ctx.toast("Koordinat harus latitude,longitude yang valid"); return@primary }
                            payload.put("latitude", latitude).put("longitude", longitude)
                        }
                    }
                    "rich_text" -> {
                        if (primary.text.isNullOrBlank()) { ctx.toast("Isi teks tidak boleh kosong"); return@primary }
                        payload.put("body", primary.text.toString().trim())
                    }
                    "link_preview" -> {
                        val url = try { Uri.parse(primary.text.toString().trim()) } catch (_: Exception) { null }
                        if (url?.scheme != "https" || url.host.isNullOrBlank() || url.encodedAuthority?.contains("@") == true) { ctx.toast("Gunakan URL HTTPS yang valid"); return@primary }
                        payload.put("url", url.toString()).put("description", secondary?.text?.toString().orEmpty().trim())
                    }
                }
                Chat.sendRich(chat, payload.toString())
                dlg.dismiss()
            })
        }
    }

    fun createHtmlApp(ctx: Context, chat: String) {
        UiKit.sheet(ctx, "Buat mini app HTML", "Buat game atau pengalaman interaktif offline. JavaScript inline didukung; jaringan, iframe, form, file, dan resource eksternal diblokir.") { box, dlg ->
            val title = UiKit.field(ctx, "Judul mini app", max = 100); box.addView(title)
            val description = UiKit.field(ctx, "Deskripsi (opsional)", max = 180); box.addView(description)
            val html = UiKit.field(ctx, "HTML + CSS + JavaScript", multi = true, max = 28 * 1024).apply {
                minLines = 9; textSize = 13f
                hint = "<!doctype html>\n<html>\n<body>\n  <button onclick=\"this.textContent='Mantap!'\">Mulai</button>\n</body>\n</html>"
            }
            box.addView(html)
            box.addView(UiKit.body(ctx, "Batas 28 KB. Buat permainan sederhana berbasis canvas/DOM; jangan masukkan tautan eksternal atau kode yang meminta data pribadi.", 12f))
            box.addView(UiKit.primary(ctx, "Kirim mini app") {
                val name = title.text.toString().trim(); val source = html.text.toString().trim()
                if (name.isBlank() || source.isBlank()) { ctx.toast("Judul dan HTML wajib diisi"); return@primary }
                if (source.toByteArray(Charsets.UTF_8).size > 28 * 1024) { ctx.toast("HTML melebihi 28 KB"); return@primary }
                val payload = JSONObject().put("k", "html_app").put("version", 1).put("title", name)
                    .put("description", description.text.toString().trim()).put("html", source)
                if (payload.toString().toByteArray(Charsets.UTF_8).size > 48 * 1024) { ctx.toast("Ukuran mini app terlalu besar"); return@primary }
                Chat.sendRich(chat, payload.toString()); dlg.dismiss()
            })
        }
    }

    fun createCatalog(ctx: Context, chat: String) {
        UiKit.sheet(ctx, "Kirim katalog", "Buat kartu produk dengan harga yang tersimpan di pesan katalog.") { box, dlg ->
            val title=UiKit.field(ctx,"Judul katalog",max=120);box.addView(title)
            val product=UiKit.field(ctx,"Nama produk",max=140);box.addView(product)
            val price=UiKit.field(ctx,"Harga (angka, IDR)",max=16);box.addView(price)
            val description=UiKit.field(ctx,"Deskripsi (opsional)",multi=true,max=400);box.addView(description)
            box.addView(UiKit.primary(ctx,"Kirim katalog") { val amount=price.text.toString().toDoubleOrNull();if(title.text.isNullOrBlank()||product.text.isNullOrBlank()||amount==null||amount<0){ctx.toast("Nama dan harga produk harus valid");return@primary};val item=JSONObject().put("id","sku_"+System.currentTimeMillis()).put("title",product.text.toString().trim()).put("price",amount).put("description",description.text.toString().trim());Chat.sendRich(chat,JSONObject().put("k","product_catalog").put("title",title.text.toString().trim()).put("currency","IDR").put("products",JSONArray().put(item)).toString());dlg.dismiss() })
        }
    }

}
