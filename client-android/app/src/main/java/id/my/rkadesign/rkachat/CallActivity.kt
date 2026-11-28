package id.my.rkadesign.rkachat

import android.Manifest
import android.content.pm.PackageManager
import android.content.res.ColorStateList
import android.os.Bundle
import android.view.View
import android.view.WindowManager
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.repeatOnLifecycle
import id.my.rkadesign.rkachat.databinding.ActivityCallBinding
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import org.webrtc.RendererCommon
import org.webrtc.VideoTrack

class CallActivity : BaseActivity() {
    private lateinit var b: ActivityCallBinding
    private var boundRemote: VideoTrack? = null
    private var boundLocal: VideoTrack? = null
    private var acceptPending = false

    private val askPerms = registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { res ->
        if (res.values.all { it }) { if (acceptPending) { acceptPending = false; CallManager.accept(this) } }
        else { toast("Izin mikrofon/kamera diperlukan untuk panggilan"); if (CallManager.state.value.phase == Phase.INCOMING) CallManager.reject() else CallManager.hangup("Izin ditolak") }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setShowWhenLocked(true); setTurnScreenOn(true)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        b = ActivityCallBinding.inflate(layoutInflater)
        setContentView(b.root)
        b.root.insets(top = true, bottom = true)
        b.remote.init(CallManager.egl.eglBaseContext, null); b.remote.setScalingType(RendererCommon.ScalingType.SCALE_ASPECT_FILL)
        b.local.init(CallManager.egl.eglBaseContext, null); b.local.setZOrderMediaOverlay(true); b.local.setMirror(true)

        b.btnEnd.setOnClickListener { CallManager.hangup() }
        b.btnDecline.setOnClickListener { CallManager.reject() }
        b.btnAccept.setOnClickListener { acceptWithPerms() }
        b.btnMute.setOnClickListener { CallManager.toggleMute() }
        b.btnSpeaker.setOnClickListener { CallManager.toggleSpeaker() }
        b.btnCam.setOnClickListener { CallManager.toggleCamera() }
        b.btnFlip.setOnClickListener { CallManager.switchCamera() }

        if (CallManager.state.value.phase == Phase.OUTGOING) ensurePerms { }
        if (intent.getBooleanExtra("accept", false)) acceptWithPerms()

        lifecycleScope.launch { repeatOnLifecycle(Lifecycle.State.STARTED) { CallManager.state.collect { render(it) } } }
        lifecycleScope.launch { repeatOnLifecycle(Lifecycle.State.STARTED) { CallManager.remoteVideo.collect { bindRemote(it) } } }
        lifecycleScope.launch { repeatOnLifecycle(Lifecycle.State.STARTED) { CallManager.localVideo.collect { bindLocal(it) } } }
        lifecycleScope.launch { repeatOnLifecycle(Lifecycle.State.STARTED) { CallManager.stats.collect { b.stats.text = it } } }
        lifecycleScope.launch { repeatOnLifecycle(Lifecycle.State.STARTED) { while (true) { tickTimer(); delay(1000) } } }
    }

    private fun needed(): List<String> = buildList {
        add(Manifest.permission.RECORD_AUDIO)
        if (CallManager.state.value.video) add(Manifest.permission.CAMERA)
    }

    private fun ensurePerms(then: () -> Unit) {
        val missing = needed().filter { ContextCompat.checkSelfPermission(this, it) != PackageManager.PERMISSION_GRANTED }
        if (missing.isEmpty()) then() else askPerms.launch(missing.toTypedArray())
    }

    private fun acceptWithPerms() {
        val missing = needed().filter { ContextCompat.checkSelfPermission(this, it) != PackageManager.PERMISSION_GRANTED }
        if (missing.isEmpty()) CallManager.accept(this) else { acceptPending = true; askPerms.launch(missing.toTypedArray()) }
    }

    private fun bindRemote(t: VideoTrack?) {
        if (boundRemote === t) return
        try { boundRemote?.removeSink(b.remote) } catch (_: Exception) {}
        boundRemote = t
        if (t != null) { t.addSink(b.remote); b.remote.visibility = View.VISIBLE } else b.remote.visibility = View.GONE
        updateCenter()
    }

    private fun bindLocal(t: VideoTrack?) {
        if (boundLocal === t) return
        try { boundLocal?.removeSink(b.local) } catch (_: Exception) {}
        boundLocal = t
        if (t != null) { t.addSink(b.local); b.local.visibility = View.VISIBLE } else b.local.visibility = View.GONE
    }

    private fun updateCenter() { b.center.visibility = if (boundRemote != null && CallManager.state.value.phase == Phase.CONNECTED) View.GONE else View.VISIBLE }

    private fun tickTimer() {
        val st = CallManager.state.value
        if (st.phase == Phase.CONNECTED) b.status.text = fmtDur(System.currentTimeMillis() - st.since)
    }

    private fun render(st: CallState) {
        if (st.phase == Phase.IDLE) { finish(); return }
        val c = Repo.contact(st.peer)
        if (c != null) { b.name.text = c.name; b.avatar.bindContact(c) }
        val kind = if (st.video) "video" else "suara"
        b.status.text = when (st.phase) {
            Phase.OUTGOING -> (if (st.ringing) "Berdering… " else "Memanggil… ") + "($kind)"
            Phase.INCOMING -> "Panggilan $kind masuk"
            Phase.CONNECTING -> "Menyambungkan…"
            Phase.CONNECTED -> fmtDur(System.currentTimeMillis() - st.since)
            Phase.ENDED -> st.note
            else -> ""
        }
        val incoming = st.phase == Phase.INCOMING
        b.incomingControls.visibility = if (incoming) View.VISIBLE else View.GONE
        b.controls.visibility = if (incoming || st.phase == Phase.ENDED) View.GONE else View.VISIBLE
        b.btnCam.visibility = if (st.video) View.VISIBLE else View.GONE
        b.btnFlip.visibility = if (st.video) View.VISIBLE else View.GONE
        b.btnMute.setImageResource(if (st.muted) R.drawable.ic_mic_off else R.drawable.ic_mic)
        b.btnCam.setImageResource(if (st.camOn) R.drawable.ic_videocam else R.drawable.ic_videocam_off)
        b.btnSpeaker.backgroundTintList = ColorStateList.valueOf(if (st.speaker) 0xCCFFFFFF.toInt() else 0x33FFFFFF)
        b.btnSpeaker.imageTintList = ColorStateList.valueOf(if (st.speaker) 0xFF0A84FF.toInt() else 0xFFFFFFFF.toInt())
        updateCenter()
        if (st.phase == Phase.ENDED) lifecycleScope.launch { delay(1200); finish() }
    }

    override fun onDestroy() {
        try { boundRemote?.removeSink(b.remote); boundLocal?.removeSink(b.local) } catch (_: Exception) {}
        b.remote.release(); b.local.release()
        super.onDestroy()
    }
}
