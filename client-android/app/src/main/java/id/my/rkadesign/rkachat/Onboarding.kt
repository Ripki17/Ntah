package id.my.rkadesign.rkachat

import android.content.Intent
import android.os.Bundle
import android.os.CountDownTimer
import android.os.Handler
import android.os.Looper
import android.view.View
import android.view.animation.OvershootInterpolator
import id.my.rkadesign.rkachat.databinding.ActivityLinkNewBinding
import id.my.rkadesign.rkachat.databinding.ActivitySplashBinding
import id.my.rkadesign.rkachat.databinding.ActivityWelcomeBinding
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import androidx.lifecycle.lifecycleScope

fun goMain(a: android.app.Activity) {
    a.startActivity(Intent(a, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK))
    a.finish()
}

fun startNetwork(c: android.content.Context) { if (Prefs.bgService) ChatService.start(c) else Net.start(c); Push.init(c) }

class SplashActivity : BaseActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val b = ActivitySplashBinding.inflate(layoutInflater)
        setContentView(b.root)
        b.logo.scaleX = 0.6f; b.logo.scaleY = 0.6f; b.logo.alpha = 0f
        b.title.alpha = 0f; b.tagline.alpha = 0f; b.brand.alpha = 0f; b.title.translationY = dp(12).toFloat()
        b.logo.animate().scaleX(1f).scaleY(1f).alpha(1f).setDuration(650).setInterpolator(OvershootInterpolator(1.4f)).start()
        b.title.animate().alpha(1f).translationY(0f).setStartDelay(250).setDuration(500).start()
        b.tagline.animate().alpha(1f).setStartDelay(450).setDuration(500).start()
        b.brand.animate().alpha(1f).setStartDelay(600).setDuration(600).start()
        b.watermark.animate().rotation(-8f).setDuration(1600).start()
        Handler(Looper.getMainLooper()).postDelayed({
            if (isFinishing) return@postDelayed
            if (Prefs.onboarded) goMain(this) else { startActivity(Intent(this, WelcomeActivity::class.java)); finish() }
            @Suppress("DEPRECATION") overridePendingTransition(android.R.anim.fade_in, android.R.anim.fade_out)
        }, 1500)
    }
}

class WelcomeActivity : BaseActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val b = ActivityWelcomeBinding.inflate(layoutInflater)
        setContentView(b.root)
        b.root.insets(top = true, bottom = true)
        b.btnGuest.setOnClickListener { startActivity(Intent(this, EditProfileActivity::class.java).putExtra("setup", true)) }
        b.btnEmail.setOnClickListener { startActivity(Intent(this, AccountAuthActivity::class.java).putExtra("mode", "login")) }
        b.btnLink.setOnClickListener { startActivity(Intent(this, LinkNewActivity::class.java)) }
        b.btnRecover.setOnClickListener { startActivity(Intent(this, RecoverActivity::class.java)) }
    }
}

/** Perangkat baru: tampilkan QR + kode; perangkat utama memindai/menyetujui. */
class LinkNewActivity : BaseActivity(), LinkClient.Callback {
    private lateinit var b: ActivityLinkNewBinding
    private var client: LinkClient? = null
    private var timer: CountDownTimer? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        b = ActivityLinkNewBinding.inflate(layoutInflater)
        setContentView(b.root)
        b.root.insets(top = true, bottom = true)
        b.btnBack.setOnClickListener { finish() }
        b.btnRefresh.setOnClickListener { begin() }
        begin()
    }

    private fun begin() {
        client?.stop(); timer?.cancel()
        b.progress.visibility = View.VISIBLE; b.qr.setImageDrawable(null); b.code.text = ""; b.status.text = "Menyiapkan kode…"
        client = LinkClient(this).also { it.start() }
    }

    override fun onCode(sid: String, code: String, exp: Long) = runOnUiThread {
        b.progress.visibility = View.GONE
        b.qr.setImageBitmap(Qr.bitmap("rka-chat://link/$code", 512))
        b.code.text = code.substring(0, 4) + " " + code.substring(4)
        timer?.cancel()
        timer = object : CountDownTimer(120000, 1000) {
            override fun onTick(ms: Long) { b.status.text = "Berlaku ${ms / 1000} detik lagi" }
            override fun onFinish() { b.status.text = "Kode kedaluwarsa, membuat yang baru…"; begin() }
        }.start()
    }

    override fun onDone(uid: String, token: String, did: String) {
        runOnUiThread {
            b.status.text = "Tertaut! Menyinkronkan pesan…"
            lifecycleScope.launch {
                withContext(Dispatchers.IO) {
                    Repo.wipe()
                    Prefs.adoptAccount(uid, token, did)
                    // ★ WAJIB: buat DB baru untuk akun tertaut (file chatku_<uid>.db)
                    Repo.init(this@LinkNewActivity)
                }
                startNetwork(this@LinkNewActivity)
                goMain(this@LinkNewActivity)
            }
        }
    }

    override fun onFail(msg: String) = runOnUiThread { b.progress.visibility = View.GONE; b.status.text = msg }

    override fun onDestroy() { super.onDestroy(); client?.stop(); timer?.cancel() }
}