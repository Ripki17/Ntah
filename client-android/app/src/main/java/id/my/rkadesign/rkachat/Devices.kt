package id.my.rkadesign.rkachat

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Bundle
import androidx.activity.result.contract.ActivityResultContracts
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.ImageProxy
import androidx.camera.core.Preview
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.core.content.ContextCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.repeatOnLifecycle
import androidx.recyclerview.widget.LinearLayoutManager
import id.my.rkadesign.rkachat.databinding.ActivityDevicesBinding
import id.my.rkadesign.rkachat.databinding.ActivityScanBinding
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import com.google.zxing.BarcodeFormat
import com.google.zxing.BinaryBitmap
import com.google.zxing.DecodeHintType
import com.google.zxing.MultiFormatReader
import com.google.zxing.PlanarYUVLuminanceSource
import com.google.zxing.common.HybridBinarizer
import kotlinx.coroutines.launch
import java.util.concurrent.Executors

/** Perangkat utama: pindai QR (atau ketik kode) dari perangkat baru lalu setujui. */
class ScanActivity : BaseActivity() {
    private lateinit var b: ActivityScanBinding
    private val exec = Executors.newSingleThreadExecutor()
    private val reader = MultiFormatReader().apply { setHints(mapOf(DecodeHintType.POSSIBLE_FORMATS to listOf(BarcodeFormat.QR_CODE), DecodeHintType.TRY_HARDER to true)) }
    @Volatile private var busy = false
    private var pendingCode = ""

    private val askCam = registerForActivityResult(ActivityResultContracts.RequestPermission()) { ok ->
        if (ok) startCamera() else b.hint.text = "Izin kamera ditolak. Masukkan kode secara manual di bawah."
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        b = ActivityScanBinding.inflate(layoutInflater)
        setContentView(b.root)
        b.top.insets(top = true, bottom = false)
        b.bottom.insets(top = false, bottom = true, ime = true)
        b.btnBack.setOnClickListener { finish() }
        b.btnGo.setOnClickListener {
            val c = b.codeInput.text.toString().trim()
            if (c.length < 8) toast("Kode terdiri dari 8 karakter") else submit(c)
        }
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) startCamera() else askCam.launch(Manifest.permission.CAMERA)

        lifecycleScope.launch {
            repeatOnLifecycle(Lifecycle.State.STARTED) {
                Net.linkEvents.collect { o ->
                    when (o.optString("t")) {
                        "link_info" -> if (o.optBoolean("ok")) confirm(o.optString("name", "Perangkat baru")) else {
                            busy = false
                            toast(if (o.optString("reason") == "maxdevices") "Batas 4 perangkat tercapai. Keluarkan satu perangkat dulu." else "Kode tidak valid atau sudah kedaluwarsa")
                        }
                        "link_result" -> if (o.optBoolean("ok")) { toast("Perangkat berhasil ditautkan"); finish() } else {
                            busy = false
                            toast(if (o.optString("reason") == "maxdevices") "Batas 4 perangkat tercapai" else "Gagal menautkan, coba lagi")
                        }
                    }
                }
            }
        }
    }

    private fun submit(code: String) {
        if (busy) return
        busy = true; pendingCode = code.removePrefix("rka-chat://link/").removePrefix("chatku://link/").trim()
        Hide.keyboard(b.codeInput)
        Net.linkLookup(pendingCode)
    }

    private fun confirm(name: String) {
        MaterialAlertDialogBuilder(this).setTitle("Tautkan perangkat?")
            .setMessage("\"$name\" akan masuk ke akunmu dan dapat membaca serta mengirim pesan. Hanya tautkan perangkat milikmu sendiri.")
            .setPositiveButton("Tautkan") { _, _ -> Net.linkApprove(pendingCode) }
            .setNegativeButton("Batal") { _, _ -> busy = false }
            .setOnCancelListener { busy = false }.show()
    }

    private fun startCamera() {
        val f = ProcessCameraProvider.getInstance(this)
        f.addListener({
            val provider = f.get()
            val preview = Preview.Builder().build().also { it.setSurfaceProvider(b.preview.surfaceProvider) }
            val analysis = ImageAnalysis.Builder().setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST).build()
            analysis.setAnalyzer(exec) { img -> try { if (!busy) decode(img) } finally { img.close() } }
            try { provider.unbindAll(); provider.bindToLifecycle(this, CameraSelector.DEFAULT_BACK_CAMERA, preview, analysis) } catch (_: Exception) { b.hint.text = "Kamera tidak tersedia. Masukkan kode secara manual." }
        }, ContextCompat.getMainExecutor(this))
    }

    private fun decode(img: ImageProxy) {
        val plane = img.planes[0]; val w = img.width; val h = img.height
        val buf = plane.buffer; val row = plane.rowStride
        val data = ByteArray(w * h)
        for (y in 0 until h) { buf.position(y * row); buf.get(data, y * w, w) }
        try {
            val r = reader.decodeWithState(BinaryBitmap(HybridBinarizer(PlanarYUVLuminanceSource(data, w, h, 0, 0, w, h, false))))
            val t = r.text ?: return
            if (t.startsWith("rka-chat://link/") || t.startsWith("chatku://link/")) runOnUiThread { submit(t) }
        } catch (_: Exception) { } finally { reader.reset() }
    }

    override fun onDestroy() { super.onDestroy(); exec.shutdown() }
}

object Hide { fun keyboard(v: android.view.View) = hideKeyboard(v) }

class DevicesActivity : BaseActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val b = ActivityDevicesBinding.inflate(layoutInflater)
        setContentView(b.root)
        b.root.insets(top = true, bottom = true)
        b.btnBack.setOnClickListener { finish() }
        val adapter = RowAdapter()
        b.rv.layoutManager = LinearLayoutManager(this); b.rv.adapter = adapter
        Net.requestDevices()
        lifecycleScope.launch {
            repeatOnLifecycle(Lifecycle.State.STARTED) {
                Net.devices.collect { list ->
                    val rows = ArrayList<Row>()
                    rows.add(Row(1, "link", "Tautkan perangkat baru", if (list.size >= 4) "Batas 4 perangkat tercapai" else "Pindai QR dari perangkat baru", icon = R.drawable.ic_qr,
                        click = { if (list.size >= 4) toast("Batas 4 perangkat tercapai. Keluarkan satu perangkat dulu.") else startActivity(Intent(this@DevicesActivity, ScanActivity::class.java)) }))
                    rows.add(Row(0, "h", "Perangkat aktif (${list.size}/4)"))
                    list.forEach { d ->
                        rows.add(Row(1, d.did, d.name + if (d.current) "  •  perangkat ini" else "",
                            if (d.online) "Online sekarang" else "Terakhir aktif " + fmtListTime(d.seen).let { t -> if (d.seen == 0L) "-" else t },
                            icon = R.drawable.ic_devices, online = d.online,
                            click = if (d.current) null else ({ confirmRevoke(d) })))
                    }
                    rows.add(Row(0, "h2", "Tentang tautan perangkat"))
                    rows.add(Row(1, "info", "Satu akun, empat perangkat", "Pesan, status, dan pembacaan tersinkron realtime. Ketuk perangkat lain untuk mengeluarkannya.", icon = R.drawable.ic_info))
                    adapter.submitList(rows)
                }
            }
        }
    }

    private fun confirmRevoke(d: DeviceInfo) {
        MaterialAlertDialogBuilder(this).setTitle("Keluarkan perangkat?").setMessage("\"${d.name}\" akan keluar dari akunmu dan semua data lokalnya dihapus saat ia terhubung.")
            .setPositiveButton("Keluarkan") { _, _ -> Net.revokeDevice(d.did) }.setNegativeButton("Batal", null).show()
    }
}
