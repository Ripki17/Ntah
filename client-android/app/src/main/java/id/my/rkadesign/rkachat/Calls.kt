package id.my.rkadesign.rkachat

import android.app.Notification
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.media.AudioManager
import android.media.Ringtone
import android.media.RingtoneManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import kotlinx.coroutines.*
import kotlinx.coroutines.flow.MutableStateFlow
import org.json.JSONArray
import org.json.JSONObject
import org.webrtc.*

enum class Phase { IDLE, OUTGOING, INCOMING, CONNECTING, CONNECTED, ENDED }

data class CallState(
    val phase: Phase = Phase.IDLE, val peer: String = "", val video: Boolean = false, val incoming: Boolean = false,
    val since: Long = 0, val muted: Boolean = false, val speaker: Boolean = false, val camOn: Boolean = true, val note: String = "", val ringing: Boolean = false
)

private open class SdpAdapter(val tag: String, val onOk: (SessionDescription?) -> Unit = {}) : SdpObserver {
    override fun onCreateSuccess(d: SessionDescription?) { onOk(d) }
    override fun onSetSuccess() { onOk(null) }
    override fun onCreateFailure(e: String?) { android.util.Log.w("Call", "$tag create fail $e"); CallManager.fail("Gagal membuat sesi ($tag)") }
    override fun onSetFailure(e: String?) { android.util.Log.w("Call", "$tag set fail $e"); CallManager.fail("Gagal menyetel sesi ($tag)") }
}

/** Panggilan suara/video 1:1 lewat WebRTC; signaling lewat server R,K,A CHAT. */
object CallManager {
    val state = MutableStateFlow(CallState())
    val remoteVideo = MutableStateFlow<VideoTrack?>(null)
    val localVideo = MutableStateFlow<VideoTrack?>(null)
    val stats = MutableStateFlow("")

    private lateinit var app: Context
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
    val egl: EglBase by lazy { EglBase.create() }
    private var factory: PeerConnectionFactory? = null
    private var pc: PeerConnection? = null
    private var audioSource: AudioSource? = null
    private var audioTrack: AudioTrack? = null
    private var videoSource: VideoSource? = null
    private var capturer: VideoCapturer? = null
    private var surface: SurfaceTextureHelper? = null
    private var cid = ""
    private var ringtone: Ringtone? = null
    private var timeout: Job? = null
    private var statsJob: Job? = null
    private var iceRestartJob: Job? = null
    private var iceRestartAttempts = 0
    private var localIsCaller = false
    private val pendingIce = ArrayList<IceCandidate>()
    private var remoteSet = false
    private var started = 0L
    @Volatile private var configuredIceServers: List<PeerConnection.IceServer> = defaultIceServers()

    private fun defaultIceServers(): List<PeerConnection.IceServer> = listOf(
        PeerConnection.IceServer.builder("stun:stun.l.google.com:19302").createIceServer(),
        PeerConnection.IceServer.builder("stun:stun1.l.google.com:19302").createIceServer()
    )

    /** Accepts the server's `ice_servers` response, including TURN username/password. */
    fun configureIceServers(array: JSONArray?) {
        if (array == null) return
        val parsed = ArrayList<PeerConnection.IceServer>()
        for (i in 0 until array.length()) {
            val item = array.optJSONObject(i) ?: continue
            val rawUrls = item.opt("urls")
            val urls = when (rawUrls) {
                is JSONArray -> (0 until rawUrls.length()).mapNotNull { j -> rawUrls.optString(j).takeIf { it.isNotBlank() && it != "null" } }
                is String -> listOf(rawUrls).filter { it.isNotBlank() }
                else -> emptyList()
            }
            if (urls.isEmpty()) continue
            try {
                val builder = PeerConnection.IceServer.builder(urls)
                item.optString("username").takeIf { it.isNotBlank() }?.let { builder.setUsername(it) }
                item.optString("credential").takeIf { it.isNotBlank() }?.let { builder.setPassword(it) }
                parsed.add(builder.createIceServer())
            } catch (e: Exception) {
                android.util.Log.w("Call", "ICE server config ignored: ${e.message}")
            }
        }
        if (parsed.isNotEmpty()) configuredIceServers = parsed
    }

    fun init(c: Context) { app = c.applicationContext }
    val busy get() = state.value.phase != Phase.IDLE && state.value.phase != Phase.ENDED
    private val s get() = state.value

    private fun upd(f: (CallState) -> CallState) { state.value = f(state.value) }

    // ---------- memulai / menerima ----------
    fun startCall(ctx: Context, peer: String, video: Boolean): Boolean {
        if (busy) return false
        if (!Net.authed) { ctx.toast("Belum tersambung ke server"); return false }
        cid = Repo.newId()
        started = 0
        localIsCaller = true; iceRestartAttempts = 0; iceRestartJob?.cancel()
        state.value = CallState(Phase.OUTGOING, peer, video, false, camOn = video, speaker = video)
        Net.raw(JSONObject().put("t", "call_invite").put("to", peer).put("cid", cid).put("video", video))
        timeout?.cancel(); timeout = scope.launch { delay(45000); if (s.phase == Phase.OUTGOING) hangup("Tidak dijawab") }
        ctx.startActivity(Intent(ctx, CallActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        return true
    }

    fun onSignal(o: JSONObject) {
        val from = o.optString("from"); val id = o.optString("cid")
        when (o.getString("t")) {
            "call_invite" -> {
                if (busy) { Net.raw(JSONObject().put("t", "call_reject").put("to", from).put("cid", id).put("reason", "busy")); return }
                Repo.ensurePlaceholder(from)
                if (Repo.contact(from)?.name.orEmpty().startsWith("Pengguna ")) Repo.contact(from)?.let { it.name = o.optString("name", it.name); Repo.saveContact(it) }
                Net.raw(JSONObject().put("t", "call_ringing").put("to", from).put("cid", id))
                cid = id; started = 0
                localIsCaller = false; iceRestartAttempts = 0; iceRestartJob?.cancel()
                state.value = CallState(Phase.INCOMING, from, o.optBoolean("video"), true, camOn = o.optBoolean("video"), speaker = o.optBoolean("video"))
                startRinging()
                timeout?.cancel(); timeout = scope.launch { delay(45000); if (s.phase == Phase.INCOMING) finish("Tak terjawab", missed = true) }
                if (AppState.foreground) app.startActivity(Intent(app, CallActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                else Notif.showCall(app, from, s.video)
            }
            "call_ringing" -> if (id == cid && s.phase == Phase.OUTGOING) upd { it.copy(ringing = true) }
            "call_accept" -> if (id == cid && s.phase == Phase.OUTGOING) {
                timeout?.cancel(); upd { it.copy(phase = Phase.CONNECTING) }
                scope.launch { prepare(); makeOffer() }
            }
            "call_sdp" -> if (id == cid) scope.launch {
                val d = SessionDescription(if (o.getString("type") == "offer") SessionDescription.Type.OFFER else SessionDescription.Type.ANSWER, o.getString("sdp"))
                val p = pc ?: return@launch
                p.setRemoteDescription(SdpAdapter("remote") { remoteSet = true; flushIce(); if (d.type == SessionDescription.Type.OFFER) makeAnswer() }, d)
            }
            "call_ice" -> if (id == cid) {
                val c = o.getJSONObject("cand")
                val ic = IceCandidate(c.optString("sdpMid"), c.optInt("sdpMLineIndex"), c.getString("candidate"))
                if (remoteSet && pc != null) pc?.addIceCandidate(ic) else synchronized(pendingIce) { pendingIce.add(ic) }
            }
            "call_reject" -> if (id == cid && busy) finish(if (o.optString("reason") == "busy") "Sedang sibuk" else "Ditolak")
            "call_end" -> if (busy && (id == cid)) {
                val r = o.optString("reason")
                finish(when (r) { "offline" -> "Pengguna sedang offline"; "unavailable" -> "Tidak dapat dihubungi"; "ratelimit" -> "Terlalu banyak panggilan"; else -> "Panggilan berakhir" },
                    missed = s.phase == Phase.INCOMING)
            }
        }
    }

    fun accept(ctx: Context) {
        if (s.phase != Phase.INCOMING) return
        stopRinging(); timeout?.cancel(); Notif.cancelCall(app)
        upd { it.copy(phase = Phase.CONNECTING) }
        Net.raw(JSONObject().put("t", "call_accept").put("to", s.peer).put("cid", cid))
        scope.launch { prepare() }
    }

    fun reject() {
        if (s.phase != Phase.INCOMING) return
        Net.raw(JSONObject().put("t", "call_reject").put("to", s.peer).put("cid", cid))
        finish("Ditolak", missed = false, silent = true)
    }

    fun hangup(note: String = "Panggilan berakhir") {
        if (!busy) return
        Net.raw(JSONObject().put("t", "call_end").put("to", s.peer).put("cid", cid))
        finish(note)
    }

    fun fail(msg: String) { if (busy) { Net.raw(JSONObject().put("t", "call_end").put("to", s.peer).put("cid", cid)); finish(msg) } }

    // ---------- WebRTC ----------
    private fun factory(): PeerConnectionFactory {
        factory?.let { return it }
        PeerConnectionFactory.initialize(PeerConnectionFactory.InitializationOptions.builder(app).createInitializationOptions())
        return PeerConnectionFactory.builder()
            .setVideoEncoderFactory(DefaultVideoEncoderFactory(egl.eglBaseContext, true, true))
            .setVideoDecoderFactory(DefaultVideoDecoderFactory(egl.eglBaseContext))
            .createPeerConnectionFactory().also { factory = it }
    }

    @Synchronized private fun prepare() {
        if (pc != null) return
        val f = factory()
        val am = app.getSystemService(Context.AUDIO_SERVICE) as AudioManager
        am.mode = AudioManager.MODE_IN_COMMUNICATION
        @Suppress("DEPRECATION") run { am.isSpeakerphoneOn = s.speaker }
        CallService.start(app, s.video)
        val cfg = PeerConnection.RTCConfiguration(configuredIceServers).apply {
            sdpSemantics = PeerConnection.SdpSemantics.UNIFIED_PLAN
            continualGatheringPolicy = PeerConnection.ContinualGatheringPolicy.GATHER_CONTINUALLY
        }
        val p = f.createPeerConnection(cfg, object : PeerConnection.Observer {
            override fun onSignalingChange(st: PeerConnection.SignalingState?) {}
            override fun onIceConnectionChange(st: PeerConnection.IceConnectionState?) {
                when (st) {
                    PeerConnection.IceConnectionState.CONNECTED, PeerConnection.IceConnectionState.COMPLETED -> {
                        iceRestartAttempts = 0; iceRestartJob?.cancel(); iceRestartJob = null; connected()
                    }
                    PeerConnection.IceConnectionState.FAILED -> {
                        if (localIsCaller) requestIceRestart() else waitForRemoteIceRestart()
                    }
                    PeerConnection.IceConnectionState.DISCONNECTED -> {
                        iceRestartJob?.cancel()
                        iceRestartJob = scope.launch {
                            delay(2500)
                            if (pc?.iceConnectionState() == PeerConnection.IceConnectionState.DISCONNECTED) {
                                if (localIsCaller) requestIceRestart() else waitForRemoteIceRestart()
                            }
                        }
                    }
                    else -> {}
                }
            }
            override fun onIceConnectionReceivingChange(r: Boolean) {}
            override fun onIceGatheringChange(st: PeerConnection.IceGatheringState?) {}
            override fun onIceCandidate(c: IceCandidate) {
                Net.raw(JSONObject().put("t", "call_ice").put("to", s.peer).put("cid", cid)
                    .put("cand", JSONObject().put("sdpMid", c.sdpMid).put("sdpMLineIndex", c.sdpMLineIndex).put("candidate", c.sdp)))
            }
            override fun onIceCandidatesRemoved(c: Array<out IceCandidate>?) {}
            override fun onAddStream(st: MediaStream?) {}
            override fun onRemoveStream(st: MediaStream?) {}
            override fun onDataChannel(d: DataChannel?) {}
            override fun onRenegotiationNeeded() {}
            override fun onAddTrack(r: RtpReceiver?, st: Array<out MediaStream>?) { (r?.track() as? VideoTrack)?.let { remoteVideo.value = it } }
        }) ?: run { fail("Tidak bisa membuat koneksi"); return }
        pc = p
        remoteSet = false; synchronized(pendingIce) { pendingIce.clear() }
        audioSource = f.createAudioSource(MediaConstraints())
        audioTrack = f.createAudioTrack("ck_a", audioSource)
        p.addTrack(audioTrack, listOf("ck"))
        if (s.video) {
            try {
                val en = Camera2Enumerator(app)
                val name = en.deviceNames.firstOrNull { en.isFrontFacing(it) } ?: en.deviceNames.first()
                capturer = en.createCapturer(name, null)
                surface = SurfaceTextureHelper.create("ck_cap", egl.eglBaseContext)
                videoSource = f.createVideoSource(false)
                capturer!!.initialize(surface, app, videoSource!!.capturerObserver)
                capturer!!.startCapture(720, 480, 24)
                val vt = f.createVideoTrack("ck_v", videoSource)
                p.addTrack(vt, listOf("ck"))
                localVideo.value = vt
            } catch (e: Exception) { android.util.Log.w("Call", "camera fail", e); upd { it.copy(camOn = false) } }
        }
    }

    private fun makeOffer(iceRestart: Boolean = false) {
        val p = pc ?: return
        val c = MediaConstraints().apply {
            mandatory.add(MediaConstraints.KeyValuePair("OfferToReceiveAudio", "true"))
            mandatory.add(MediaConstraints.KeyValuePair("OfferToReceiveVideo", if (s.video) "true" else "false"))
            if (iceRestart) mandatory.add(MediaConstraints.KeyValuePair("IceRestart", "true"))
        }
        p.createOffer(SdpAdapter(if (iceRestart) "ice-restart" else "offer") { d ->
            if (d != null) p.setLocalDescription(SdpAdapter("local") { sendSdp(d) }, d)
        }, c)
    }

    private fun requestIceRestart() {
        if (!localIsCaller || !busy || pc == null) return
        if (iceRestartAttempts >= 2) { fail("Koneksi gagal dipulihkan. Periksa jaringan atau TURN."); return }
        iceRestartAttempts++
        iceRestartJob?.cancel()
        android.util.Log.i("Call", "ICE restart attempt $iceRestartAttempts for $cid")
        makeOffer(iceRestart = true)
        val expectedCall = cid
        iceRestartJob = scope.launch {
            delay(12000)
            if (busy && cid == expectedCall) {
                val iceState = pc?.iceConnectionState()
                if (iceState != PeerConnection.IceConnectionState.CONNECTED && iceState != PeerConnection.IceConnectionState.COMPLETED) {
                    if (iceRestartAttempts < 2) requestIceRestart() else fail("Koneksi gagal dipulihkan. Periksa jaringan atau TURN.")
                }
            }
        }
    }

    private fun waitForRemoteIceRestart() {
        if (!busy || pc == null) return
        iceRestartJob?.cancel()
        val expectedCall = cid
        iceRestartJob = scope.launch {
            delay(18000)
            if (busy && cid == expectedCall) {
                val iceState = pc?.iceConnectionState()
                if (iceState == PeerConnection.IceConnectionState.DISCONNECTED || iceState == PeerConnection.IceConnectionState.FAILED) {
                    fail("Koneksi terputus. Panggilan tidak dapat dipulihkan.")
                }
            }
        }
    }

    private fun makeAnswer() {
        val p = pc ?: return
        p.createAnswer(SdpAdapter("answer") { d ->
            if (d != null) p.setLocalDescription(SdpAdapter("local") { sendSdp(d) }, d)
        }, MediaConstraints())
    }

    private fun sendSdp(d: SessionDescription) {
        Net.raw(JSONObject().put("t", "call_sdp").put("to", s.peer).put("cid", cid)
            .put("type", if (d.type == SessionDescription.Type.OFFER) "offer" else "answer").put("sdp", d.description))
    }

    private fun flushIce() {
        val list = synchronized(pendingIce) { val l = ArrayList(pendingIce); pendingIce.clear(); l }
        for (c in list) pc?.addIceCandidate(c)
    }

    private fun connected() {
        if (s.phase == Phase.CONNECTED || !busy) return
        started = System.currentTimeMillis()
        upd { it.copy(phase = Phase.CONNECTED, since = started) }
        statsJob?.cancel()
        statsJob = scope.launch {
            while (isActive && busy) {
                delay(2000)
                pc?.getStats { r ->
                    var inA = 0L; var inV = 0L; var outA = 0L; var outV = 0L
                    for (st in r.statsMap.values) {
                        val kind = st.members["kind"] ?: st.members["mediaType"]
                        if (st.type == "inbound-rtp") { val b = (st.members["bytesReceived"] as? Number)?.toLong() ?: 0; if (kind == "audio") inA += b else inV += b }
                        if (st.type == "outbound-rtp") { val bs = (st.members["bytesSent"] as? Number)?.toLong() ?: 0; if (kind == "audio") outA += bs else outV += bs }
                    }
                    stats.value = "diterima audio ${inA / 1024} KB, video ${inV / 1024} KB • terkirim audio ${outA / 1024} KB, video ${outV / 1024} KB"
                }
            }
        }
    }

    // ---------- kontrol ----------
    fun toggleMute() { val m = !s.muted; audioTrack?.setEnabled(!m); upd { it.copy(muted = m) } }
    fun toggleSpeaker() {
        val v = !s.speaker; upd { it.copy(speaker = v) }
        @Suppress("DEPRECATION") run { (app.getSystemService(Context.AUDIO_SERVICE) as AudioManager).isSpeakerphoneOn = v }
    }
    fun toggleCamera() { val v = !s.camOn; localVideo.value?.setEnabled(v); upd { it.copy(camOn = v) } }
    fun switchCamera() { (capturer as? CameraVideoCapturer)?.switchCamera(null) }

    // ---------- ringtone ----------
    private fun startRinging() {
        try {
            ringtone = RingtoneManager.getRingtone(app, RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE))?.apply { if (Build.VERSION.SDK_INT >= 28) isLooping = true; play() }
        } catch (_: Exception) {}
    }
    private fun stopRinging() { try { ringtone?.stop() } catch (_: Exception) {}; ringtone = null }

    // ---------- selesai ----------
    @Synchronized fun finish(note: String, missed: Boolean = false, silent: Boolean = false) {
        if (!busy) return
        val st = s
        stopRinging(); timeout?.cancel(); statsJob?.cancel(); iceRestartJob?.cancel(); iceRestartJob = null; iceRestartAttempts = 0; localIsCaller = false; Notif.cancelCall(app)
        try { capturer?.stopCapture() } catch (_: Exception) {}
        try { capturer?.dispose() } catch (_: Exception) {}
        try { surface?.dispose() } catch (_: Exception) {}
        try { videoSource?.dispose() } catch (_: Exception) {}
        try { audioSource?.dispose() } catch (_: Exception) {}
        try { pc?.close(); pc?.dispose() } catch (_: Exception) {}
        capturer = null; surface = null; videoSource = null; audioSource = null; audioTrack = null; pc = null
        remoteVideo.value = null; localVideo.value = null
        (app.getSystemService(Context.AUDIO_SERVICE) as AudioManager).mode = AudioManager.MODE_NORMAL
        CallService.stop(app)
        val dur = if (started > 0) System.currentTimeMillis() - started else 0
        val kind = if (st.video) "video" else "suara"
        val body = when {
            dur > 0 -> "${CallTag.DONE}Panggilan $kind • ${fmtDur(dur)}"
            missed -> "${CallTag.MISSED}Panggilan $kind tak terjawab"
            st.incoming -> "${CallTag.MISSED}Panggilan $kind ditolak"
            else -> "${CallTag.DONE}Panggilan $kind keluar • $note"
        }
        val sender = if (st.incoming) st.peer else Prefs.myId
        scope.launch(Dispatchers.IO) {
            if (st.peer.isNotEmpty()) Repo.insertMsg(Msg(Repo.newId(), st.peer, sender, 0, body, null, 0, Repo.now(), if (missed) 2 else 3, null, false, false, false, "{}", false, Repo.now(), 0))
            if (missed) Notif.showMessage(app, st.peer)
        }
        state.value = st.copy(phase = Phase.ENDED, note = note)
        scope.launch { delay(1500); if (s.phase == Phase.ENDED) state.value = CallState() }
    }
}

class CallService : Service() {
    companion object {
        fun start(c: Context, video: Boolean) {
            try { ContextCompat.startForegroundService(c, Intent(c, CallService::class.java).putExtra("video", video)) } catch (_: Exception) {}
        }
        fun stop(c: Context) { c.stopService(Intent(c, CallService::class.java)) }
    }

    override fun onStartCommand(i: Intent?, f: Int, id: Int): Int {
        val video = i?.getBooleanExtra("video", false) == true
        val n: Notification = NotificationCompat.Builder(this, Notif.CH_SVC).setSmallIcon(R.drawable.ic_call).setContentTitle("R,K,A CHAT").setContentText("Panggilan sedang berlangsung")
            .setOngoing(true).setSilent(true).setCategory(NotificationCompat.CATEGORY_CALL)
            .setContentIntent(android.app.PendingIntent.getActivity(this, 5, Intent(this, CallActivity::class.java), android.app.PendingIntent.FLAG_IMMUTABLE)).build()
        try {
            val type = if (Build.VERSION.SDK_INT >= 30) ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE or (if (video) ServiceInfo.FOREGROUND_SERVICE_TYPE_CAMERA else 0) else 0
            ServiceCompat.startForeground(this, 2, n, type)
        } catch (e: Exception) { android.util.Log.w("Call", "fgs fail", e) }
        return START_NOT_STICKY
    }
    override fun onBind(i: Intent?) = null
}
