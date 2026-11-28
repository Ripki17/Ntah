package id.my.rkadesign.rkachat

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Build
import android.os.IBinder
import android.os.Looper
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import org.json.JSONObject

/** Foreground, user-visible live-location sharing. It never starts without an explicit chat action. */
class LiveLocationService : Service() {
    companion object {
        private const val ACTION_START = "id.my.rkadesign.rkachat.action.LIVE_LOCATION_START"
        private const val ACTION_STOP = "id.my.rkadesign.rkachat.action.LIVE_LOCATION_STOP"
        private const val CHANNEL_ID = "rka_live_location"
        private const val NOTIFICATION_ID = 8021
        @Volatile private var activeConversationId: String? = null
        @Volatile private var activeLocationId: String? = null

        fun isActiveFor(conversationId: String): Boolean = activeConversationId == conversationId

        fun start(context: Context, conversationId: String, isGroup: Boolean, durationMinutes: Int) {
            require(conversationId.isNotBlank()) { "Percakapan tidak valid." }
            val intent = Intent(context, LiveLocationService::class.java)
                .setAction(ACTION_START)
                .putExtra("conversationId", conversationId)
                .putExtra("isGroup", isGroup)
                .putExtra("durationMinutes", durationMinutes.coerceIn(5, 480))
            ContextCompat.startForegroundService(context, intent)
        }

        fun stop(context: Context) {
            context.startService(Intent(context, LiveLocationService::class.java).setAction(ACTION_STOP))
        }
    }

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private var manager: LocationManager? = null
    private var listener: LocationListener? = null
    private var conversationId: String? = null
    private var locationId: String? = null
    private var isGroup = false
    private var durationMinutes = 60
    private var expiresAt = 0L
    private var lastUpdateAt = 0L
    private var starting = false

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        manager = getSystemService(Context.LOCATION_SERVICE) as LocationManager
        createChannel()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_STOP -> stopSharing(true)
            ACTION_START -> {
                conversationId = intent.getStringExtra("conversationId")
                isGroup = intent.getBooleanExtra("isGroup", false)
                durationMinutes = intent.getIntExtra("durationMinutes", 60).coerceIn(5, 480)
                activeConversationId = conversationId
                startForegroundVisible()
                beginUpdates()
            }
            else -> stopSelf()
        }
        return START_NOT_STICKY
    }

    private fun createChannel() {
        if (Build.VERSION.SDK_INT >= 26) {
            val channel = NotificationChannel(CHANNEL_ID, "Berbagi lokasi langsung", NotificationManager.IMPORTANCE_LOW)
            channel.description = "Pemberitahuan saat lokasi sedang dibagikan secara langsung."
            (getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager).createNotificationChannel(channel)
        }
    }

    private fun notification(text: String): Notification {
        val stopIntent = PendingIntent.getService(
            this, 8022, Intent(this, LiveLocationService::class.java).setAction(ACTION_STOP),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val openIntent = PendingIntent.getActivity(
            this, 8023, Intent(this, SplashActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_logo_mark)
            .setContentTitle("R,K,A CHAT · Lokasi langsung")
            .setContentText(text)
            .setContentIntent(openIntent)
            .setOngoing(true)
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .addAction(0, "Hentikan", stopIntent)
            .build()
    }

    private fun startForegroundVisible() {
        val text = "Lokasi dibagikan di percakapan yang kamu pilih."
        val n = notification(text)
        if (Build.VERSION.SDK_INT >= 29) {
            ServiceCompat.startForeground(this, NOTIFICATION_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION)
        } else startForeground(NOTIFICATION_ID, n)
    }

    @Suppress("MissingPermission")
    private fun beginUpdates() {
        val fine = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
        val coarse = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
        if (!fine && !coarse) { stopSharing(false); return }
        val lm = manager ?: run { stopSharing(false); return }
        val provider = listOf(LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER)
            .firstOrNull { try { lm.isProviderEnabled(it) } catch (_: Exception) { false } }
        if (provider == null) { stopSharing(false); return }
        val cb = object : LocationListener {
            override fun onLocationChanged(location: Location) { handleLocation(location) }
            @Deprecated("Deprecated by Android") override fun onStatusChanged(provider: String?, status: Int, extras: android.os.Bundle?) = Unit
            override fun onProviderEnabled(provider: String) = Unit
            override fun onProviderDisabled(provider: String) { stopSharing(true) }
        }
        listener = cb
        try {
            lm.getLastKnownLocation(provider)?.let { handleLocation(it) }
            lm.requestLocationUpdates(provider, 8000L, 0f, cb, Looper.getMainLooper())
        } catch (_: SecurityException) { stopSharing(false) }
        catch (_: Exception) { stopSharing(false) }
    }

    private fun handleLocation(location: Location) {
        val target = conversationId ?: return
        val now = System.currentTimeMillis()
        if (expiresAt > 0 && now >= expiresAt) { stopSharing(true); return }
        if (starting || (locationId != null && now - lastUpdateAt < 8000L)) return
        lastUpdateAt = now
        val frame = if (locationId == null) {
            starting = true
            JSONObject().put("t", "live_loc_start").put("to", target).put("g", isGroup)
                .put("latitude", location.latitude).put("longitude", location.longitude)
                .put("accuracy", location.accuracy.toDouble()).put("durationMinutes", durationMinutes)
        } else {
            JSONObject().put("t", "live_loc_update").put("id", locationId)
                .put("latitude", location.latitude).put("longitude", location.longitude)
                .put("accuracy", location.accuracy.toDouble())
        }
        scope.launch {
            val result = Net.rpc(frame, 15000)
            if (locationId == null) {
                val newId = result?.optString("id")?.takeIf { it.isNotBlank() }
                if (newId == null) { android.os.Handler(mainLooper).post { stopSharing(false) }; return@launch }
                locationId = newId
                activeLocationId = newId
                val exp = result.optString("expiresAt")
                expiresAt = try { java.time.Instant.parse(exp).toEpochMilli() } catch (_: Exception) { System.currentTimeMillis() + durationMinutes * 60_000L }
                starting = false
                updateNotification("Aktif sampai ${java.text.SimpleDateFormat("HH:mm", java.util.Locale("id", "ID")).format(java.util.Date(expiresAt))}. Ketuk Hentikan untuk berhenti lebih awal.")
            } else if (result == null || result.optString("t") == "err") {
                android.os.Handler(mainLooper).post { stopSharing(false) }
            }
        }
    }

    private fun updateNotification(text: String) {
        (getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager).notify(NOTIFICATION_ID, notification(text))
    }

    private fun stopSharing(notifyServer: Boolean) {
        val idToStop = locationId
        val lm = manager
        val cb = listener
        if (lm != null && cb != null) try { lm.removeUpdates(cb) } catch (_: Exception) {}
        listener = null
        if (notifyServer && idToStop != null) scope.launch { Net.rpc(JSONObject().put("t", "live_loc_stop").put("id", idToStop), 5000) }
        locationId = null; activeLocationId = null; activeConversationId = null; starting = false
        stopForeground(STOP_FOREGROUND_REMOVE)
        stopSelf()
    }

    override fun onDestroy() {
        val idToStop = locationId
        try { if (manager != null && listener != null) manager?.removeUpdates(listener!!) } catch (_: Exception) {}
        if (idToStop != null) scope.launch { Net.rpc(JSONObject().put("t", "live_loc_stop").put("id", idToStop), 4000) }
        listener = null; locationId = null; activeLocationId = null; activeConversationId = null
        scope.cancel()
        super.onDestroy()
    }
}
