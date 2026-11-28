package id.my.rkadesign.rkachat

import android.os.Bundle
import android.view.Gravity
import android.view.View
import android.widget.*
import androidx.lifecycle.lifecycleScope
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import com.google.android.material.textfield.TextInputEditText
import com.google.android.material.textfield.TextInputLayout
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject

/** Native community workspace surface: servers, channels, messages, threads, polls and invites. */
class WorkspaceActivity : BaseActivity() {
    private lateinit var root: LinearLayout
    private lateinit var serverList: LinearLayout
    private lateinit var channelList: LinearLayout
    private lateinit var messageList: LinearLayout
    private lateinit var title: TextView
    private lateinit var subtitle: TextView
    private lateinit var input: EditText
    private var activeWorkspace: JSONObject? = null
    private var activeChannel: JSONObject? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        root = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; background = getDrawable(R.drawable.bg_app_canvas) }
        val top = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL; background = getDrawable(R.drawable.bg_glass_surface); elevation = dp(8).toFloat(); setPadding(dp(18), dp(12), dp(12), dp(12)) }
        val back = TextView(this).apply { text = "‹"; textSize = 30f; setTextColor(getColor(R.color.ck_text)); setPadding(0,0,dp(14),0); setOnClickListener { finish() } }
        val heading = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; layoutParams = LinearLayout.LayoutParams(0, -2, 1f) }
        title = TextView(this).apply { text = "Komunitas"; textSize = 20f; setTypeface(null, android.graphics.Typeface.BOLD); setTextColor(getColor(R.color.ck_text)) }
        subtitle = TextView(this).apply { text = "Server, channel, dan forum"; textSize = 12f; setTextColor(getColor(R.color.ck_text2)) }
        heading.addView(title); heading.addView(subtitle); top.addView(back); top.addView(heading)
        val create = TextView(this).apply { text = "+ Server"; textSize = 13f; setTypeface(null,1); setTextColor(getColor(android.R.color.white)); setPadding(dp(14),dp(10),dp(14),dp(10)); background = accentGradient(dp(18).toFloat()); setOnClickListener { createWorkspace() } }
        top.addView(create); root.addView(top)
        serverList = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(12),dp(4),dp(12),dp(4)) }
        val serverScroll = HorizontalScrollView(this).apply { isHorizontalScrollBarEnabled = false; addView(serverList) }; root.addView(serverScroll)
        val body = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; layoutParams = LinearLayout.LayoutParams(-1,0,1f); setPadding(dp(14),dp(10),dp(14),0) }
        channelList = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        body.addView(channelList)
        val msgTitle = TextView(this).apply { text = "Pilih server dan channel"; textSize = 15f; setTypeface(null,1); setTextColor(getColor(R.color.ck_text)); setPadding(0,dp(10),0,dp(8)) }; body.addView(msgTitle)
        val scroll = ScrollView(this).apply { isFillViewport = true; layoutParams = LinearLayout.LayoutParams(-1,0,1f) }
        messageList = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(0,0,0,dp(12)) }; scroll.addView(messageList); body.addView(scroll)
        root.addView(body)
        val composer = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL; setPadding(dp(10),dp(8),dp(10),dp(10)) }
        input = EditText(this).apply { hint = "Pesan ke channel…"; maxLines = 3; textSize = 14f; setTextColor(getColor(R.color.ck_text)); setHintTextColor(getColor(R.color.ck_text2)); background = getDrawable(R.drawable.bg_input_pill); setPadding(dp(14),dp(10),dp(14),dp(10)); layoutParams = LinearLayout.LayoutParams(0,-2,1f) }
        val send = actionButton("Kirim") { sendMessage() }; val poll = actionButton("Poll") { createPoll() }; val thread = actionButton("Thread") { createThread() }
        composer.addView(input); composer.addView(send); composer.addView(poll); composer.addView(thread); root.addView(composer)
        setContentView(root)
        root.insets(top = true, bottom = true)
        refreshWorkspaces()
    }

    private fun actionButton(label: String, click: () -> Unit) = TextView(this).apply {
        text = label; textSize = 12f; setTextColor(accentColor()); setPadding(dp(9),dp(12),dp(7),dp(12)); setOnClickListener { click() }
    }
    private fun accentColor() = androidx.core.graphics.ColorUtils.setAlphaComponent(accent(), 255)
    private fun addText(parent: LinearLayout, value: String, bold: Boolean = false) {
        parent.addView(TextView(this).apply { text = value; textSize = 13f; setTextColor(getColor(R.color.ck_text)); if(bold)setTypeface(null,1); setPadding(dp(12),dp(8),dp(12),dp(8)) })
    }
    private fun refreshWorkspaces(): Unit {
        lifecycleScope.launch {
        try {
            val r=Net.apiRequest("workspaces"); val rows=r.optJSONArray("workspaces")?:JSONArray(); serverList.removeAllViews()
            for(i in 0 until rows.length()) { val w=rows.optJSONObject(i)?:continue; val b=actionButton((if(w.optBoolean("joined")) "" else "＋ ")+w.optString("name")) { if(w.optBoolean("joined")) openWorkspace(w.optString("id")) else joinPublicWorkspace(w.optString("id")) }; serverList.addView(b) }
            if(rows.length()==0) addText(serverList,"Belum ada server. Tekan + Server untuk membuat komunitas.")
        } catch(e:Exception) { toast("Gagal memuat server: ${e.message}") }
        }
    }
    private fun joinPublicWorkspace(id: String): Unit {
        lifecycleScope.launch {
        try { Net.apiRequest("workspaces/${id}/join", "POST", JSONObject()); openWorkspace(id); refreshWorkspaces(); toast("Berhasil bergabung ke server") }
        catch(e:Exception) { toast(e.message ?: "Tidak bisa bergabung ke server") }
        }
    }
    private fun createWorkspace() {
        val name=TextInputEditText(this).apply { hint="Nama server" }
        MaterialAlertDialogBuilder(this).setTitle("Buat server komunitas").setView(name).setPositiveButton("Buat") { _,_ ->
            lifecycleScope.launch { try { val r=Net.apiRequest("workspaces","POST",JSONObject().put("name",name.text?.toString().orEmpty()).put("visibility","invite"));val w=r.optJSONObject("workspace");refreshWorkspaces();w?.optString("id")?.let { openWorkspace(it) };toast("Server dibuat") } catch(e:Exception){toast(e.message?:"Gagal membuat server")} }
        }.setNegativeButton("Batal",null).show()
    }
    private fun openWorkspace(id: String): Unit {
        lifecycleScope.launch {
        try {
            val w=Net.apiRequest("workspaces/${id}").optJSONObject("workspace")?:throw IllegalStateException("Data server kosong")
            activeWorkspace=w;activeChannel=null;title.text=w.optString("name","Komunitas");subtitle.text="${w.optInt("memberCount")} anggota"
            renderChannels();messageList.removeAllViews();addText(messageList,"Pilih channel untuk mulai berdiskusi.")
        } catch(e:Exception){toast(e.message?:"Gagal membuka server")}
        }
    }
    private fun renderChannels() {
        channelList.removeAllViews();val w=activeWorkspace?:return;val channels=w.optJSONArray("channels")?:JSONArray()
        for(i in 0 until channels.length()) { val c=channels.optJSONObject(i)?:continue;val type=c.optString("type");val label=when(type){"voice"->"◖ ";"stage"->"🎙 ";"forum"->"▤ ";"announcement"->"▣ ";else->"# "}+c.optString("name")
            val b=TextView(this).apply { text=label; textSize=13f; setTextColor(getColor(R.color.ck_text)); setPadding(dp(13),dp(10),dp(13),dp(10)); background=getDrawable(R.drawable.bg_card); setOnClickListener { openChannel(c) } };channelList.addView(b,LinearLayout.LayoutParams(-1,-2).apply{bottomMargin=dp(5)})
        }
        val actions=LinearLayout(this).apply{orientation=LinearLayout.HORIZONTAL}
        actions.addView(actionButton("＋ Channel"){createChannel()});actions.addView(actionButton("Undang"){createInvite()});actions.addView(actionButton("＋ Role"){createRole()});actions.addView(actionButton("Anggota / role"){manageMemberRole()});actions.addView(actionButton("Event"){manageEvents()});actions.addView(actionButton("AutoMod"){manageAutoMod()});channelList.addView(actions)
    }
    private fun openChannel(c: JSONObject): Unit {
        lifecycleScope.launch {
        activeChannel = c
        messageList.removeAllViews()
        val workspace = activeWorkspace ?: return@launch
        val workspaceId = workspace.optString("id")
        val channelId = c.optString("id")
        when (c.optString("type")) {
            "voice", "stage" -> {
                val stageMode = c.optString("type") == "stage"
                addText(messageList, (if (stageMode) "Panggung komunitas" else "Ruang suara") + " · ${c.optString("name")}\n" + (if (stageMode) "Pendengar dapat masuk tanpa mikrofon. Pembicara perlu izin atau persetujuan moderator." else "Panggilan memakai SFU LiveKit yang dikonfigurasi server."), true)
                val actions = LinearLayout(this@WorkspaceActivity).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER }
                actions.addView(actionButton(if (stageMode) "Dengar panggung" else "Gabung suara") { GroupCallActivity.open(this@WorkspaceActivity, voiceTargetId(workspaceId, channelId), false) })
                if (!stageMode) actions.addView(actionButton("Gabung video") { GroupCallActivity.open(this@WorkspaceActivity, voiceTargetId(workspaceId, channelId), true) })
                if (stageMode) {
                    actions.addView(actionButton("Minta bicara") { lifecycleScope.launch { try { val r=Net.apiRequest("workspaces/$workspaceId/channels/$channelId/stage/request", "POST", JSONObject()); toast("Status pembicara: ${r.optJSONObject("request")?.optString("status") ?: "pending"}") } catch(e:Exception) { toast(e.message ?: "Permintaan gagal") } } })
                    actions.addView(actionButton("Keluar stage") { lifecycleScope.launch { try { Net.apiRequest("workspaces/$workspaceId/channels/$channelId/stage/speaker", "DELETE", JSONObject()); toast("Status pembicara dilepas") } catch(e:Exception) { toast(e.message ?: "Tidak ada permintaan aktif") } } })
                    actions.addView(actionButton("Permintaan") { showStageRequests(workspaceId, channelId) })
                }
                messageList.addView(actions)
                return@launch
            }
            "category" -> { addText(messageList, "Kategori channel · ${c.optString("name")}"); return@launch }
        }
        try {
            val r = Net.apiRequest("workspaces/$workspaceId/channels/$channelId/messages?limit=100")
            val rows = r.optJSONArray("messages") ?: JSONArray()
            for (i in 0 until rows.length()) {
                val m = rows.optJSONObject(i) ?: continue
                val card = LinearLayout(this@WorkspaceActivity).apply {
                    orientation = LinearLayout.VERTICAL
                    background = getDrawable(R.drawable.bg_card)
                    setPadding(dp(12), dp(9), dp(12), dp(9))
                }
                val author = TextView(this@WorkspaceActivity).apply {
                    text = m.optString("senderName"); textSize = 11f; setTypeface(null, 1); setTextColor(accent())
                }
                card.addView(author)
                if (m.optString("title").isNotBlank()) addText(card, m.optString("title"), true)
                if (m.optString("text").isNotBlank()) addText(card, m.optString("text"))
                val pollData = m.optJSONObject("poll")
                if (pollData != null) {
                    addText(card, "Polling: ${pollData.optString("question")} · ${pollData.optInt("totalVotes")} suara")
                    val options = pollData.optJSONArray("options") ?: JSONArray()
                    val counts = pollData.optJSONArray("counts") ?: JSONArray()
                    for (oi in 0 until options.length()) {
                        val optionIndex = oi
                        val label = "${options.optString(oi)}  (${counts.optInt(oi)})"
                        card.addView(actionButton(label) {
                            lifecycleScope.launch {
                                try {
                                    Net.apiRequest("workspaces/$workspaceId/channels/$channelId/messages/${m.optString("id")}/vote", "POST", JSONObject().put("option", optionIndex))
                                    openChannel(c)
                                } catch (e: Exception) { toast(e.message ?: "Vote gagal") }
                            }
                        })
                    }
                }
                val actions = LinearLayout(this@WorkspaceActivity).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL }
                actions.addView(actionButton("👍 Reaksi") {
                    lifecycleScope.launch {
                        try {
                            Net.apiRequest("workspaces/$workspaceId/channels/$channelId/messages/${m.optString("id")}/reactions", "POST", JSONObject().put("emoji", "👍"))
                            openChannel(c)
                        } catch (e: Exception) { toast(e.message ?: "Reaksi gagal") }
                    }
                })
                if (m.optString("type") == "thread" || m.optString("type") == "forum_post") {
                    actions.addView(actionButton("↪ Thread (${m.optInt("replyCount")})") { openThread(c, m) })
                }
                if (m.optString("senderId") == Prefs.myId || m.optBoolean("mine")) {
                    actions.addView(actionButton("⋯ Kelola") { manageWorkspaceMessage(c, m) })
                }
                card.addView(actions)
                messageList.addView(card, LinearLayout.LayoutParams(-1, -2).apply { bottomMargin = dp(7) })
            }
            if (rows.length() == 0) addText(messageList, "Belum ada pesan di channel ini.")
        } catch (e: Exception) { toast(e.message ?: "Gagal memuat channel") }
        }
    }

    private fun showStageRequests(workspaceId: String, channelId: String) {
        lifecycleScope.launch {
            try {
                val stage = Net.apiRequest("workspaces/$workspaceId/channels/$channelId/stage").optJSONObject("stage") ?: JSONObject()
                val requests = stage.optJSONArray("requests") ?: JSONArray()
                if (!stage.optBoolean("canModerate")) {
                    toast("Status kamu: ${stage.optString("myStatus", "audience")}")
                    return@launch
                }
                if (requests.length() == 0) {
                    toast("Tidak ada permintaan pembicara.")
                    return@launch
                }
                val rows = (0 until requests.length()).mapNotNull { requests.optJSONObject(it) }
                MaterialAlertDialogBuilder(this@WorkspaceActivity)
                    .setTitle("Permintaan pembicara")
                    .setItems(rows.map { it.optJSONObject("user")?.optString("displayName")?.ifBlank { it.optString("userId") } ?: it.optString("userId") }.toTypedArray()) { _, which ->
                        val row = rows[which]
                        MaterialAlertDialogBuilder(this@WorkspaceActivity).setTitle("Kelola permintaan")
                            .setItems(arrayOf("Izinkan bicara", "Tolak")) { _, decision ->
                                lifecycleScope.launch {
                                    try {
                                        val action = if (decision == 0) "approve" else "deny"
                                        Net.apiRequest("workspaces/$workspaceId/channels/$channelId/stage/requests/${row.optString("id")}/$action", "POST", JSONObject())
                                        toast(if (decision == 0) "Pembicara disetujui" else "Permintaan ditolak")
                                        showStageRequests(workspaceId, channelId)
                                    } catch (e: Exception) { toast(e.message ?: "Gagal memproses permintaan") }
                                }
                            }.setNegativeButton("Batal", null).show()
                    }.setPositiveButton("Tutup", null).show()
            } catch (e: Exception) { toast(e.message ?: "Gagal memuat permintaan stage") }
        }
    }

    private fun voiceTargetId(workspaceId: String, channelId: String): String {
        val payload = JSONObject().put("workspaceId", workspaceId).put("channelId", channelId).toString()
        val encoded = android.util.Base64.encodeToString(payload.toByteArray(Charsets.UTF_8), android.util.Base64.URL_SAFE or android.util.Base64.NO_WRAP or android.util.Base64.NO_PADDING)
        return "wsvoice_$encoded"
    }

    private fun openThread(channel: JSONObject, rootMessage: JSONObject) {
        val workspace = activeWorkspace ?: return
        val workspaceId = workspace.optString("id")
        val channelId = channel.optString("id")
        val threadId = rootMessage.optString("id")
        val panel = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(12), dp(8), dp(12), dp(8)) }
        val messages = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        val scroll = ScrollView(this).apply { isFillViewport = true; addView(messages) }
        val composer = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL }
        val reply = EditText(this).apply { hint = "Balas thread…"; maxLines = 3; layoutParams = LinearLayout.LayoutParams(0, -2, 1f) }
        val send = Button(this).apply { text = "Kirim" }
        composer.addView(reply); composer.addView(send)
        panel.addView(scroll, LinearLayout.LayoutParams(-1, 0, 1f)); panel.addView(composer)
        val dialog = MaterialAlertDialogBuilder(this).setTitle(rootMessage.optString("title").ifBlank { "Thread" })
            .setView(panel).setPositiveButton("Tutup", null).create()
        fun refresh() {
            lifecycleScope.launch {
                try {
                    val result = Net.apiRequest("workspaces/$workspaceId/channels/$channelId/threads/$threadId")
                    messages.removeAllViews()
                    val root = result.optJSONObject("thread")
                    root?.let { addText(messages, "${it.optString("senderName")}: ${it.optString("text")}", true) }
                    val replies = result.optJSONArray("replies") ?: JSONArray()
                    for (i in 0 until replies.length()) {
                        val item = replies.optJSONObject(i) ?: continue
                        addText(messages, "${item.optString("senderName")}: ${item.optString("text")}")
                    }
                    if (replies.length() == 0) addText(messages, "Belum ada balasan.")
                } catch (e: Exception) { toast(e.message ?: "Gagal memuat thread") }
            }
        }
        send.setOnClickListener {
            val text = reply.text.toString().trim()
            if (text.isNotEmpty()) lifecycleScope.launch {
                try {
                    Net.apiRequest("workspaces/$workspaceId/channels/$channelId/threads/$threadId/messages", "POST", JSONObject().put("text", text))
                    reply.text.clear(); refresh(); openChannel(channel)
                } catch (e: Exception) { toast(e.message ?: "Balasan gagal dikirim") }
            }
        }
        dialog.setOnShowListener { refresh() }
        dialog.show()
    }

    private fun manageWorkspaceMessage(channel: JSONObject, message: JSONObject) {
        val options = arrayOf("Edit pesan", "Hapus pesan")
        MaterialAlertDialogBuilder(this).setTitle("Kelola pesan").setItems(options) { _, which ->
            val workspace = activeWorkspace ?: return@setItems
            val path = "workspaces/${workspace.optString("id")}/channels/${channel.optString("id")}/messages/${message.optString("id")}"
            if (which == 0) {
                val editor = TextInputEditText(this).apply { setText(message.optString("text")); hint = "Isi pesan" }
                MaterialAlertDialogBuilder(this).setTitle("Edit pesan").setView(editor).setPositiveButton("Simpan") { _, _ ->
                    lifecycleScope.launch { try { Net.apiRequest(path, "PATCH", JSONObject().put("text", editor.text?.toString().orEmpty())); openChannel(channel) } catch (e: Exception) { toast(e.message ?: "Edit gagal") } }
                }.setNegativeButton("Batal", null).show()
            } else {
                MaterialAlertDialogBuilder(this).setMessage("Hapus pesan ini dari channel?").setPositiveButton("Hapus") { _, _ ->
                    lifecycleScope.launch { try { Net.apiRequest(path, "DELETE"); openChannel(channel) } catch (e: Exception) { toast(e.message ?: "Hapus gagal") } }
                }.setNegativeButton("Batal", null).show()
            }
        }.setNegativeButton("Batal", null).show()
    }
    private fun sendMessage() { val w=activeWorkspace?:return toast("Pilih server.");val c=activeChannel?:return toast("Pilih channel.");val text=input.text.toString().trim();if(text.isEmpty())return
        lifecycleScope.launch { try{Net.apiRequest("workspaces/${w.optString("id")}/channels/${c.optString("id")}/messages","POST",JSONObject().put("text",text));input.text.clear();openChannel(c)}catch(e:Exception){toast(e.message?:"Pesan gagal dikirim")} }
    }
    private fun manageEvents() {
        val w = activeWorkspace ?: return
        val wid = w.optString("id")
        lifecycleScope.launch {
            try {
                val rows = Net.apiRequest("workspaces/$wid/events").optJSONArray("events") ?: JSONArray()
                val events = (0 until rows.length()).mapNotNull { rows.optJSONObject(it) }
                val labels = events.map { "${it.optString("title")} · ${it.optString("startAt").replace("T", " ").take(16)} · ${it.optInt("goingCount")} hadir" }.toMutableList()
                labels.add("＋ Buat event baru")
                MaterialAlertDialogBuilder(this@WorkspaceActivity).setTitle("Event komunitas")
                    .setItems(labels.toTypedArray()) { _, index ->
                        if (index == events.size) createWorkspaceEvent(wid)
                        else {
                            val event = events[index]
                            val choices = arrayOf("Hadir", "Tertarik", "Tidak hadir")
                            MaterialAlertDialogBuilder(this@WorkspaceActivity).setTitle(event.optString("title")).setItems(choices) { _, choice ->
                                lifecycleScope.launch {
                                    try {
                                        val status = arrayOf("going", "interested", "not_going")[choice]
                                        Net.apiRequest("workspaces/$wid/events/${event.optString("id")}/rsvp", "POST", JSONObject().put("status", status))
                                        toast("RSVP diperbarui")
                                    } catch (e: Exception) { toast(e.message ?: "RSVP gagal") }
                                }
                            }.setNegativeButton("Tutup", null).show()
                        }
                    }.setNegativeButton("Tutup", null).show()
            } catch (e: Exception) { toast(e.message ?: "Gagal memuat event") }
        }
    }

    private fun createWorkspaceEvent(workspaceId: String) {
        val panel = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(18), dp(8), dp(18), 0) }
        val titleField = TextInputEditText(this).apply { hint = "Judul event" }
        val descField = TextInputEditText(this).apply { hint = "Deskripsi (opsional)" }
        val locationField = TextInputEditText(this).apply { hint = "Lokasi / tautan (opsional)" }
        val start = TextInputEditText(this).apply { hint = "Mulai: 2026-11-02T19:00:00+07:00"; setText(java.time.OffsetDateTime.now().plusHours(1).withSecond(0).withNano(0).toString()) }
        val end = TextInputEditText(this).apply { hint = "Selesai: 2026-11-02T20:00:00+07:00"; setText(java.time.OffsetDateTime.now().plusHours(2).withSecond(0).withNano(0).toString()) }
        panel.addView(titleField); panel.addView(descField); panel.addView(locationField); panel.addView(start); panel.addView(end)
        MaterialAlertDialogBuilder(this).setTitle("Buat event").setView(panel).setPositiveButton("Buat") { _, _ ->
            lifecycleScope.launch {
                try {
                    val body = JSONObject().put("title", titleField.text?.toString().orEmpty()).put("description", descField.text?.toString().orEmpty())
                        .put("location", locationField.text?.toString().orEmpty()).put("startAt", java.time.OffsetDateTime.parse(start.text?.toString().orEmpty()).toInstant().toString())
                        .put("endAt", java.time.OffsetDateTime.parse(end.text?.toString().orEmpty()).toInstant().toString()).put("timezone", java.time.ZoneId.systemDefault().id)
                    Net.apiRequest("workspaces/$workspaceId/events", "POST", body)
                    toast("Event berhasil dibuat")
                } catch (e: Exception) { toast(e.message ?: "Event gagal dibuat") }
            }
        }.setNegativeButton("Batal", null).show()
    }

    private fun manageAutoMod() {
        val w = activeWorkspace ?: return
        val wid = w.optString("id")
        lifecycleScope.launch {
            try {
                val rules = Net.apiRequest("workspaces/$wid/automod/rules").optJSONArray("rules") ?: JSONArray()
                val queue = Net.apiRequest("workspaces/$wid/automod/queue").optJSONArray("items") ?: JSONArray()
                val options = mutableListOf<String>()
                val ruleRows = (0 until rules.length()).mapNotNull { rules.optJSONObject(it) }
                ruleRows.forEach { options.add("${it.optString("name")} · ${it.optString("action")} · ${if (it.optBoolean("enabled")) "aktif" else "nonaktif"}") }
                options.add("Antrean peninjauan (${queue.length()})")
                options.add("＋ Tambah rule")
                MaterialAlertDialogBuilder(this@WorkspaceActivity).setTitle("AutoMod komunitas").setItems(options.toTypedArray()) { _, index ->
                    if (index < ruleRows.size) {
                        val rule = ruleRows[index]
                        val actions = arrayOf(if (rule.optBoolean("enabled")) "Nonaktifkan" else "Aktifkan", "Hapus")
                        MaterialAlertDialogBuilder(this@WorkspaceActivity).setTitle(rule.optString("name")).setItems(actions) { _, action ->
                            lifecycleScope.launch {
                                try {
                                    if (action == 0) Net.apiRequest("workspaces/$wid/automod/rules/${rule.optString("id")}", "PATCH", JSONObject().put("enabled", !rule.optBoolean("enabled")))
                                    else Net.apiRequest("workspaces/$wid/automod/rules/${rule.optString("id")}", "DELETE", JSONObject())
                                    manageAutoMod()
                                } catch (e: Exception) { toast(e.message ?: "Rule gagal diperbarui") }
                            }
                        }.setNegativeButton("Batal", null).show()
                    } else if (index == ruleRows.size) {
                        val items = (0 until queue.length()).mapNotNull { queue.optJSONObject(it) }
                        if (items.isEmpty()) { toast("Antrean kosong"); return@setItems }
                        val labels = items.map { "${it.optString("ruleName")}: ${it.optString("contentSnippet").take(60)}" }
                        MaterialAlertDialogBuilder(this@WorkspaceActivity).setTitle("Pilih laporan AutoMod").setItems(labels.toTypedArray()) { _, qIndex ->
                            val item = items[qIndex]
                            MaterialAlertDialogBuilder(this@WorkspaceActivity).setTitle("Tinjau pesan").setItems(arrayOf("Abaikan", "Hapus pesan")) { _, decision ->
                                lifecycleScope.launch {
                                    try { Net.apiRequest("workspaces/$wid/automod/queue/${item.optString("id")}", "PATCH", JSONObject().put("decision", if (decision == 0) "dismiss" else "remove")); manageAutoMod() }
                                    catch (e: Exception) { toast(e.message ?: "Gagal meninjau pesan") }
                                }
                            }.setNegativeButton("Batal", null).show()
                        }.setNegativeButton("Tutup", null).show()
                    } else createAutoModRule(wid)
                }.setNegativeButton("Tutup", null).show()
            } catch (e: Exception) { toast(e.message ?: "AutoMod hanya dapat dikelola moderator berizin") }
        }
    }

    private fun createAutoModRule(workspaceId: String) {
        val types = arrayOf("Kata/frasa", "Tautan", "Spam mention", "Huruf kapital", "Pesan berulang")
        MaterialAlertDialogBuilder(this).setTitle("Jenis AutoMod").setItems(types) { _, typeIndex ->
            val type = arrayOf("keyword", "links", "mention_spam", "caps_ratio", "repeated_message")[typeIndex]
            val keyword = if (type == "keyword") TextInputEditText(this).apply { hint = "Kata/frasa yang diblokir" } else null
            if (keyword != null) {
                MaterialAlertDialogBuilder(this).setTitle("Kata/frasa").setView(keyword).setPositiveButton("Lanjut") { _, _ -> confirmAutoModAction(workspaceId, type, keyword.text?.toString().orEmpty()) }.setNegativeButton("Batal", null).show()
            } else confirmAutoModAction(workspaceId, type, "")
        }.setNegativeButton("Batal", null).show()
    }

    private fun confirmAutoModAction(workspaceId: String, type: String, keyword: String) {
        MaterialAlertDialogBuilder(this).setTitle("Aksi AutoMod").setItems(arrayOf("Tahan pesan", "Tandai untuk ditinjau")) { _, action ->
            lifecycleScope.launch {
                try {
                    val body = JSONObject().put("type", type).put("action", if (action == 0) "block" else "flag").put("name", type)
                    if (type == "keyword") body.put("keyword", keyword)
                    Net.apiRequest("workspaces/$workspaceId/automod/rules", "POST", body)
                    toast("Rule AutoMod ditambahkan")
                    manageAutoMod()
                } catch (e: Exception) { toast(e.message ?: "Rule gagal dibuat") }
            }
        }.setNegativeButton("Batal", null).show()
    }

    private fun createChannel() { val w=activeWorkspace?:return;val name=TextInputEditText(this).apply{hint="Nama channel"};val types=arrayOf("text","announcement","forum","voice","stage");MaterialAlertDialogBuilder(this).setTitle("Buat channel").setView(name).setItems(types){_,which->lifecycleScope.launch{try{Net.apiRequest("workspaces/${w.optString("id")}/channels","POST",JSONObject().put("name",name.text?.toString().orEmpty()).put("type",types[which]));openWorkspace(w.optString("id"));toast("Channel dibuat")}catch(e:Exception){toast(e.message?:"Gagal membuat channel")}}}.setNegativeButton("Batal",null).show() }
    private fun createInvite() { val w=activeWorkspace?:return;lifecycleScope.launch{try{val invite=Net.apiRequest("workspaces/${w.optString("id")}/invites","POST",JSONObject().put("expiresHours",168).put("maxUses",0)).optJSONObject("invite");val url=invite?.optString("url").orEmpty();val clipboard=getSystemService(CLIPBOARD_SERVICE) as android.content.ClipboardManager;clipboard.setPrimaryClip(android.content.ClipData.newPlainText("Invite RKA",url));toast("Invite link disalin")}catch(e:Exception){toast(e.message?:"Gagal membuat invite")}} }
    private fun manageMemberRole() {
        val w=activeWorkspace?:return
        val members=w.optJSONArray("members")?:JSONArray();val roles=w.optJSONArray("roles")?:JSONArray()
        if(members.length()==0||roles.length()==0){toast("Belum ada anggota atau role");return}
        val memberLabels=(0 until members.length()).mapNotNull{members.optJSONObject(it)}
        val roleLabels=(0 until roles.length()).mapNotNull{roles.optJSONObject(it)}.filter{it.optString("name")!="@everyone"}
        if(roleLabels.isEmpty()){toast("Buat role terlebih dahulu");return}
        MaterialAlertDialogBuilder(this).setTitle("Pilih anggota").setItems(memberLabels.map{it.optJSONObject("user")?.optString("displayName")?.ifBlank{it.optString("userId")}?:it.optString("userId")}.toTypedArray()){_,mi->
            val member=memberLabels[mi];MaterialAlertDialogBuilder(this).setTitle("Pilih role untuk anggota").setItems(roleLabels.map{it.optString("name")}.toTypedArray()){_,ri->
                val selected=roleLabels[ri];val existing=member.optJSONArray("roleIds")?:JSONArray();val ids=JSONArray();for(i in 0 until existing.length()){val id=existing.optString(i);if(id!=selected.optString("id"))ids.put(id)};ids.put(selected.optString("id"))
                lifecycleScope.launch{try{val wid=w.optString("id");Net.apiRequest("workspaces/${wid}/members/${member.optString("userId")}/roles","PUT",JSONObject().put("roleIds",ids));openWorkspace(wid);toast("Role anggota diperbarui")}catch(e:Exception){toast(e.message?:"Gagal memperbarui role")}}
            }.setNegativeButton("Batal",null).show()
        }.setNegativeButton("Batal",null).show()
    }
    private fun createRole() { val w=activeWorkspace?:return;val name=TextInputEditText(this).apply{hint="Nama role"};MaterialAlertDialogBuilder(this).setTitle("Buat role").setView(name).setPositiveButton("Buat"){_,_->lifecycleScope.launch{try{val perms=JSONArray().put("viewChannel").put("readMessageHistory").put("sendMessages").put("addReactions").put("createThreads").put("sendInThreads");Net.apiRequest("workspaces/${w.optString("id")}/roles","POST",JSONObject().put("name",name.text?.toString().orEmpty()).put("permissions",perms));openWorkspace(w.optString("id"));toast("Role dibuat")}catch(e:Exception){toast(e.message?:"Gagal membuat role")}}}.setNegativeButton("Batal",null).show() }
    private fun createPoll() { val w=activeWorkspace?:return toast("Pilih server.");val c=activeChannel?:return toast("Pilih channel.");val question=TextInputEditText(this).apply{hint="Pertanyaan polling"};MaterialAlertDialogBuilder(this).setTitle("Buat polling").setView(question).setPositiveButton("Lanjut"){_,_->val options=TextInputEditText(this).apply{hint="Pilihan dipisahkan koma"};MaterialAlertDialogBuilder(this).setTitle("Pilihan polling").setView(options).setPositiveButton("Kirim"){_,_->lifecycleScope.launch{try{val arr=JSONArray();options.text?.toString().orEmpty().split(',').map{it.trim()}.filter{it.isNotEmpty()}.forEach{arr.put(it)};Net.apiRequest("workspaces/${w.optString("id")}/channels/${c.optString("id")}/messages","POST",JSONObject().put("poll",JSONObject().put("question",question.text?.toString().orEmpty()).put("options",arr)));openChannel(c)}catch(e:Exception){toast(e.message?:"Polling gagal")}}}.setNegativeButton("Batal",null).show()}.setNegativeButton("Batal",null).show() }
    private fun createThread() { val w=activeWorkspace?:return toast("Pilih server.");val c=activeChannel?:return toast("Pilih channel.");val title=TextInputEditText(this).apply{hint="Judul thread"};MaterialAlertDialogBuilder(this).setTitle("Buat thread").setView(title).setPositiveButton("Lanjut"){_,_->val text=TextInputEditText(this).apply{hint="Pesan pembuka"};MaterialAlertDialogBuilder(this).setTitle("Pesan pembuka").setView(text).setPositiveButton("Buat"){_,_->lifecycleScope.launch{try{Net.apiRequest("workspaces/${w.optString("id")}/channels/${c.optString("id")}/threads","POST",JSONObject().put("title",title.text?.toString().orEmpty()).put("text",text.text?.toString().orEmpty()));openChannel(c);toast("Thread dibuat")}catch(e:Exception){toast(e.message?:"Thread gagal dibuat")}}}.setNegativeButton("Batal",null).show()}.setNegativeButton("Batal",null).show() }
}
