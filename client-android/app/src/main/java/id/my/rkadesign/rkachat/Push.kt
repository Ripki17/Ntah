package id.my.rkadesign.rkachat

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.PowerManager
import android.provider.Settings
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.Worker
import androidx.work.WorkerParameters
import androidx.work.WorkManager
import com.google.firebase.messaging.FirebaseMessaging
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import java.util.concurrent.TimeUnit

/**
 * Agar pesan & panggilan tetap masuk saat aplikasi ditutup:
 * 1) layanan latar depan menjaga soket tetap hidup,
 * 2) FCM (bila google-services.json dipasang) membangunkan aplikasi saat ada pesan/panggilan,
 * 3) WorkManager memeriksa tiap 15 menit sebagai jaring pengaman,
 * 4) pengguna diminta mengabaikan optimasi baterai.
 */
object Push {
    fun init(c: Context) {
        schedule(c)
        register(c)
    }

    fun schedule(c: Context) {
        try {
            WorkManager.getInstance(c).enqueueUniquePeriodicWork("keepalive", ExistingPeriodicWorkPolicy.UPDATE,
                PeriodicWorkRequestBuilder<KeepAliveWorker>(15, TimeUnit.MINUTES).build())
        } catch (_: Exception) {}
    }

    /** Ambil token FCM (diam-diam gagal bila Firebase belum dikonfigurasi). */
    fun register(c: Context) {
        try {
            FirebaseMessaging.getInstance().token.addOnSuccessListener { t -> Prefs.pushToken = t; Net.sendPushToken() }
        } catch (_: Throwable) {}
    }

    fun ignoringBatteryOptimizations(c: Context) =
        (c.getSystemService(Context.POWER_SERVICE) as PowerManager).isIgnoringBatteryOptimizations(c.packageName)

    fun requestIgnoreBattery(c: Context) {
        try {
            c.startActivity(Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + c.packageName)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        } catch (_: Exception) {
            try { c.startActivity(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) } catch (_: Exception) {}
        }
    }

    fun openAppSettings(c: Context) {
        c.startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + c.packageName)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }
}

class KeepAliveWorker(c: Context, p: WorkerParameters) : Worker(c, p) {
    override fun doWork(): Result {
        try {
            Prefs.init(applicationContext); Repo.init(applicationContext)
            if (!Prefs.onboarded) return Result.success()
            Net.start(applicationContext)
            if (Prefs.bgService) try { ChatService.start(applicationContext) } catch (_: Exception) {}
            Net.reconnectIfNeeded()
        } catch (_: Exception) {}
        return Result.success()
    }
}

class PushService : FirebaseMessagingService() {
    override fun onNewToken(token: String) {
        Prefs.init(this); Prefs.pushToken = token
        if (Prefs.onboarded) { Repo.init(this); Net.start(this); Net.sendPushToken() }
    }

    override fun onMessageReceived(m: RemoteMessage) {
        Prefs.init(this); Repo.init(this)
        if (!Prefs.onboarded) return
        // Bangunkan koneksi: pesan biasa akan disinkronkan lewat WebSocket dan
        // menghasilkan notifikasi MessagingStyle setelah state lokal diperbarui.
        Net.start(this)
        Net.reconnectIfNeeded()
        val d = m.data
        if (!Prefs.notificationsEnabled) return
        when (d["t"]) {
            "call" -> {
                if (!Prefs.callNotifications) return
                val from = d["peer"].orEmpty()
                if (from.isNotEmpty()) { Repo.ensurePlaceholder(from); Notif.showCall(this, from, d["video"] == "1", d["name"]) }
            }
        }
    }
}
