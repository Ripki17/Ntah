package id.my.rkadesign.rkachat

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.os.Bundle
import android.view.Gravity
import android.view.View
import android.widget.FrameLayout
import android.widget.GridLayout
import android.widget.TextView
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import androidx.lifecycle.lifecycleScope
import com.google.android.material.button.MaterialButton
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import id.my.rkadesign.rkachat.databinding.ActivityGroupCallBinding
import io.livekit.android.LiveKit
import io.livekit.android.events.RoomEvent
import io.livekit.android.events.collect
import io.livekit.android.renderer.SurfaceViewRenderer
import io.livekit.android.room.Room
import io.livekit.android.room.track.VideoTrack
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import org.json.JSONObject
import java.net.ConnectException
import java.net.SocketTimeoutException
import java.net.UnknownHostException
import java.security.cert.CertificateException
import java.util.concurrent.ConcurrentHashMap
import javax.net.ssl.SSLHandshakeException
import javax.net.ssl.SSLPeerUnverifiedException

/** Native Android SFU group call. Tokens are short-lived and minted by the R,K,A backend. */
class GroupCallActivity : BaseActivity() {
    companion object {
        private const val EXTRA_CONVERSATION = "conversationId"
        private const val EXTRA_TYPE = "callType"
        fun open(context: Context, conversationId: String, video: Boolean) {
            context.startActivity(Intent(context, GroupCallActivity::class.java)
                .putExtra(EXTRA_CONVERSATION, conversationId)
                .putExtra(EXTRA_TYPE, if (video) "video" else "audio"))
        }
    }

    private lateinit var b: ActivityGroupCallBinding
    private lateinit var conversationId: String
    private lateinit var callType: String
    private var room: Room? = null
    private var callId: String? = null
    private var canPublish = false
    private var micOn = false
    private var cameraOn = false
    private var closing = false
    private var cameraAvailable = false
    private var lastIssue: CallIssue? = null
    private var eventJob: Job? = null
    private val renderers = ConcurrentHashMap<String, SurfaceViewRenderer>()

    private data class CallIssue(val title: String, val message: String)

    private val permissionRequest = registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { grants ->
        val mic = grants[Manifest.permission.RECORD_AUDIO] == true || hasPermission(Manifest.permission.RECORD_AUDIO)
        val camera = grants[Manifest.permission.CAMERA] == true || hasPermission(Manifest.permission.CAMERA)
        val activeRoom = room
        if (activeRoom != null) {
            if (mic && canPublish) lifecycleScope.launch {
                try {
                    activeRoom.localParticipant.setMicrophoneEnabled(true)
                    micOn = true
                    updateControlLabels()
                } catch (_: Exception) { toast("Mikrofon belum dapat diaktifkan") }
            }
            if (callType == "video" && cameraAvailable && camera && canPublish) lifecycleScope.launch {
                try {
                    activeRoom.localParticipant.setCameraEnabled(true)
                    cameraOn = true
                    updateControlLabels()
                } catch (_: Exception) { toast("Kamera belum dapat diaktifkan") }
            }
            return@registerForActivityResult
        }
        startGroupCall()
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        conversationId = intent.getStringExtra(EXTRA_CONVERSATION).orEmpty()
        callType = intent.getStringExtra(EXTRA_TYPE).orEmpty().ifBlank { "audio" }
        if (conversationId.isBlank() || callType !in setOf("audio", "video")) { finish(); return }
        cameraAvailable = packageManager.hasSystemFeature(PackageManager.FEATURE_CAMERA_ANY)
        buildUi()
        startGroupCall()
    }

    private fun hasPermission(permission: String) = ContextCompat.checkSelfPermission(this, permission) == PackageManager.PERMISSION_GRANTED

    private fun buildUi() {
        b = ActivityGroupCallBinding.inflate(layoutInflater)
        setContentView(b.root)
        b.root.insets(top = true, bottom = true)
        b.subtitle.text = if (callType == "video") "R,K,A CHAT · VIDEO ROOM" else "R,K,A CHAT · AUDIO ROOM"
        b.roomAvatar.bind("RKA", 0xFF0A84FF.toInt(), null, R.drawable.ic_group)
        b.cameraControl.visibility = if (callType == "video" && cameraAvailable) View.VISIBLE else View.GONE
        if (callType == "video" && !cameraAvailable) {
            b.status.text = "Perangkat ini tidak memiliki kamera yang tersedia"
        }
        b.btnClose.setOnClickListener { leaveCall(endForAll = false) }
        b.btnLeave.setOnClickListener { leaveCall(endForAll = false) }
        b.btnMic.setOnClickListener { toggleMic() }
        b.btnCam.setOnClickListener { toggleCamera() }
        b.btnRetry.setOnClickListener { retryGroupCall() }
        b.statusPanel.setOnClickListener { lastIssue?.let { showCallIssue(it) } }
        updateControlLabels()
    }

    private fun updateControlLabels() {
        if (!::b.isInitialized) return
        b.btnMic.text = if (micOn) "Mikrofon aktif" else "Mikrofon mati"
        b.btnMic.setIconResource(if (micOn) R.drawable.ic_mic else R.drawable.ic_mic_off)
        b.btnCam.text = if (cameraOn) "Kamera aktif" else "Kamera mati"
        b.btnCam.setIconResource(if (cameraOn) R.drawable.ic_videocam else R.drawable.ic_videocam_off)
        b.btnMic.isEnabled = canPublish
        b.btnCam.isEnabled = canPublish && callType == "video" && cameraAvailable
    }

    private suspend fun api(path: String, body: JSONObject): JSONObject = Net.apiRequest(path, "POST", body)

    private fun startGroupCall() {
        if (closing) return
        lastIssue = null
        b.btnRetry.visibility = View.GONE
        b.status.text = "Menghubungkan ke ruang panggilan…"
        b.status.setTextColor(0xFFE8F1FF.toInt())
        b.statusPanel.setOnClickListener(null)
        lifecycleScope.launch {
            try {
                val created = api("/api/conversations/${enc(conversationId)}/group-calls", JSONObject().put("type", callType))
                val call = created.getJSONObject("call")
                callId = call.getString("id")
                val creds = api("/api/group-calls/${enc(callId!!)}/token", JSONObject())
                canPublish = creds.optJSONObject("permissions")?.optBoolean("canPublish", true) != false
                connectLiveKit(creds.getString("url"), creds.getString("token"), canPublish)
            } catch (e: Exception) {
                presentCallIssue(classifyCallIssue(e))
            }
        }
    }

    private fun enc(value: String) = java.net.URLEncoder.encode(value, "UTF-8")

    private suspend fun connectLiveKit(serverUrl: String, accessToken: String, publishAllowed: Boolean) {
        val createdRoom = LiveKit.create(applicationContext)
        room = createdRoom
        eventJob = lifecycleScope.launch {
            createdRoom.events.collect { event ->
                when (event) {
                    is RoomEvent.TrackSubscribed -> (event.track as? VideoTrack)?.let { attachVideo(it) }
                    is RoomEvent.TrackUnsubscribed -> (event.track as? VideoTrack)?.let { detachVideo(it) }
                    is RoomEvent.ParticipantConnected -> runOnUiThread { b.status.text = "Peserta baru bergabung" }
                    is RoomEvent.ParticipantDisconnected -> runOnUiThread { b.status.text = "Peserta meninggalkan panggilan" }
                    else -> Unit
                }
            }
        }
        createdRoom.connect(serverUrl, accessToken)
        canPublish = publishAllowed
        val needs = mutableListOf<String>()
        if (publishAllowed && !hasPermission(Manifest.permission.RECORD_AUDIO)) needs += Manifest.permission.RECORD_AUDIO
        if (publishAllowed && callType == "video" && cameraAvailable && !hasPermission(Manifest.permission.CAMERA)) needs += Manifest.permission.CAMERA
        runOnUiThread {
            b.status.text = if (publishAllowed) "Terhubung · ${if (callType == "video") "Video" else "Audio"}" else "Terhubung sebagai pendengar"
            b.status.setTextColor(0xFF8FE5BC.toInt())
            b.statusDot.backgroundTintList = android.content.res.ColorStateList.valueOf(0xFF42D8A0.toInt())
            updateControlLabels()
        }
        if (publishAllowed && needs.isEmpty()) {
            createdRoom.localParticipant.setMicrophoneEnabled(true)
            micOn = true
            if (callType == "video" && cameraAvailable && hasPermission(Manifest.permission.CAMERA)) {
                try {
                    createdRoom.localParticipant.setCameraEnabled(true)
                    cameraOn = true
                } catch (_: Exception) { cameraOn = false }
            }
            runOnUiThread { updateControlLabels() }
        } else if (needs.isNotEmpty()) {
            runOnUiThread { permissionRequest.launch(needs.toTypedArray()) }
        }
    }

    private fun restoreCallControls() {
        if (!::b.isInitialized) return
        b.cameraControl.visibility = if (callType == "video" && cameraAvailable) View.VISIBLE else View.GONE
        updateControlLabels()
    }

    private fun classifyCallIssue(error: Throwable): CallIssue {
        val chain = generateSequence(error) { it.cause }.take(10).toList()
        val certProblem = chain.any {
            it is SSLHandshakeException || it is SSLPeerUnverifiedException || it is CertificateException
        }
        if (certProblem) return CallIssue(
            "Sertifikat server panggilan tidak cocok",
            "Alamat LiveKit yang dikirim server berbeda dari hostname pada sertifikat TLS. Admin perlu memasang sertifikat yang valid untuk hostname LiveKit, atau mengubah LIVEKIT_URL ke hostname yang tercakup dalam sertifikat. Verifikasi TLS tidak boleh dimatikan."
        )
        if (chain.any { it is UnknownHostException || it is ConnectException || it is SocketTimeoutException }) return CallIssue(
            "Server panggilan tidak dapat dijangkau",
            "Periksa DNS, koneksi internet, alamat LiveKit, dan apakah layanan SFU sedang aktif. Coba lagi setelah koneksi tersedia."
        )
        val detail = error.message.orEmpty().lowercase()
        if (detail.contains("sfu belum dikonfigurasi") || detail.contains("livekit_api_key") || detail.contains("livekit_api_secret")) return CallIssue(
            "Layanan panggilan belum dikonfigurasi",
            "Server belum memiliki URL dan kredensial LiveKit yang lengkap. Admin perlu mengatur LIVEKIT_URL, LIVEKIT_API_KEY, dan LIVEKIT_API_SECRET di environment backend."
        )
        return CallIssue(
            "Belum dapat bergabung ke panggilan",
            "Sambungan belum berhasil dibuat. Periksa koneksi internet dan konfigurasi server panggilan, lalu coba kembali."
        )
    }

    private fun presentCallIssue(issue: CallIssue) {
        lastIssue = issue
        b.status.text = issue.title
        b.status.setTextColor(0xFFFFAAB2.toInt())
        b.statusDot.backgroundTintList = android.content.res.ColorStateList.valueOf(0xFFFF6875.toInt())
        b.btnRetry.visibility = View.VISIBLE
        b.statusPanel.setOnClickListener { showCallIssue(issue) }
    }

    private fun showCallIssue(issue: CallIssue) {
        MaterialAlertDialogBuilder(this)
            .setTitle(issue.title)
            .setMessage(issue.message)
            .setPositiveButton("Coba lagi") { _, _ -> retryGroupCall() }
            .setNegativeButton("Kembali") { _, _ -> leaveCall(endForAll = false) }
            .show()
    }

    private fun retryGroupCall() {
        if (closing) closing = false
        b.btnRetry.visibility = View.GONE
        lifecycleScope.launch {
            try { room?.disconnect() } catch (_: Exception) { }
            room = null
            eventJob?.cancel()
            eventJob = null
            micOn = false
            cameraOn = false
            restoreCallControls()
            startGroupCall()
        }
    }

    private fun attachVideo(track: VideoTrack) {
        runOnUiThread {
            val sid = track.sid ?: return@runOnUiThread
            if (isFinishing || isDestroyed || renderers.containsKey(sid)) return@runOnUiThread
            val renderer = SurfaceViewRenderer(this)
            room?.initVideoRenderer(renderer)
            val item = FrameLayout(this).apply {
                background = getDrawable(R.drawable.bg_call_glass)
                clipToOutline = true
                addView(renderer, FrameLayout.LayoutParams(-1, -1))
                addView(TextView(this@GroupCallActivity).apply {
                    text = "Peserta"
                    setTextColor(Color.WHITE)
                    textSize = 11f
                    setPadding(dp(10), dp(6), dp(10), dp(6))
                    background = getDrawable(R.drawable.bg_call_glass)
                }, FrameLayout.LayoutParams(-2, -2, Gravity.BOTTOM or Gravity.START).apply {
                    setMargins(dp(8), 0, 0, dp(8))
                })
            }
            val params = GridLayout.LayoutParams().apply {
                width = 0
                height = dp(210)
                columnSpec = GridLayout.spec(GridLayout.UNDEFINED, 1f)
                rowSpec = GridLayout.spec(GridLayout.UNDEFINED, 1f)
                setMargins(dp(5), dp(5), dp(5), dp(5))
            }
            b.grid.addView(item, params)
            b.emptyState.visibility = View.GONE
            renderers[sid] = renderer
            track.addRenderer(renderer)
        }
    }

    private fun detachVideo(track: VideoTrack) {
        runOnUiThread {
            val sid = track.sid ?: return@runOnUiThread
            val renderer = renderers.remove(sid) ?: return@runOnUiThread
            try { track.removeRenderer(renderer) } catch (_: Exception) { }
            (renderer.parent as? FrameLayout)?.let { b.grid.removeView(it) }
            try { renderer.release() } catch (_: Exception) { }
            if (b.grid.childCount == 0) b.emptyState.visibility = View.VISIBLE
        }
    }

    private fun toggleMic() {
        if (!canPublish) { toast("Kamu sedang menjadi pendengar. Minta izin pembicara terlebih dahulu."); return }
        if (!hasPermission(Manifest.permission.RECORD_AUDIO)) { permissionRequest.launch(arrayOf(Manifest.permission.RECORD_AUDIO)); return }
        val activeRoom = room ?: return
        lifecycleScope.launch {
            val next = !micOn
            try {
                activeRoom.localParticipant.setMicrophoneEnabled(next)
                micOn = next
                updateControlLabels()
            } catch (_: Exception) { toast("Mikrofon belum dapat diubah") }
        }
    }

    private fun toggleCamera() {
        if (!canPublish) { toast("Kamu belum mendapat izin untuk mengirim video."); return }
        if (!cameraAvailable) { toast("Perangkat ini tidak memiliki kamera yang tersedia."); return }
        val activeRoom = room ?: return
        if (!hasPermission(Manifest.permission.CAMERA)) {
            permissionRequest.launch(arrayOf(Manifest.permission.CAMERA)); return
        }
        lifecycleScope.launch {
            val next = !cameraOn
            try {
                activeRoom.localParticipant.setCameraEnabled(next)
                cameraOn = next
                updateControlLabels()
            } catch (_: Exception) { toast("Kamera belum dapat diubah") }
        }
    }

    private fun leaveCall(endForAll: Boolean, closeActivity: Boolean = true) {
        if (closing) return
        closing = true
        lifecycleScope.launch {
            try { room?.disconnect() } catch (_: Exception) { }
            renderers.values.forEach { try { it.release() } catch (_: Exception) { } }
            renderers.clear()
            val id = callId
            if (id != null) {
                try { api("/api/group-calls/${enc(id)}/${if (endForAll) "end" else "leave"}", JSONObject()) } catch (_: Exception) { }
            }
            if (closeActivity) finish()
        }
    }

    override fun onBackPressed() { leaveCall(endForAll = false) }

    override fun onDestroy() {
        if (!closing) leaveCall(endForAll = false, closeActivity = false)
        eventJob?.cancel()
        super.onDestroy()
    }
}
