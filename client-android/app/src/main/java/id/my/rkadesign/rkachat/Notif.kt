package id.my.rkadesign.rkachat

import android.app.*
import android.media.AudioAttributes
import android.media.RingtoneManager
import android.net.Uri
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.app.Person
import androidx.core.app.RemoteInput
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import kotlinx.coroutines.launch

object Notif {
    const val CH_MSG = "messages"
    const val CH_SVC = "service_quiet"
    const val CH_CALL = "calls_default_v2"
    const val ACT_CALL_REJECT = "id.my.rkadesign.rkachat.CALL_REJECT"
    const val CALL_ID = 3
    const val ACT_REPLY = "id.my.rkadesign.rkachat.REPLY"
    const val ACT_READ = "id.my.rkadesign.rkachat.READ"
    const val KEY_REPLY = "reply_text"

    fun init(c: Context) {
        val nm = c.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        ensureMessageChannel(c, nm)
        ensureCallChannel(c, nm)
        try { nm.deleteNotificationChannel("service") } catch (_: Exception) {}
        nm.createNotificationChannel(NotificationChannel(CH_SVC, "Koneksi latar belakang (opsional)", NotificationManager.IMPORTANCE_MIN).apply {
            description = "Hanya muncul bila \"Jaga koneksi terus-menerus\" diaktifkan. Senyap dan tidak tampil di layar kunci."
            setShowBadge(false); lockscreenVisibility = Notification.VISIBILITY_SECRET; setSound(null, null); enableVibration(false)
        })
    }

    private fun messageChannelId(): String {
        val raw = Prefs.ringtoneUri ?: return CH_MSG
        val digest = java.security.MessageDigest.getInstance("SHA-256").digest(raw.toByteArray()).take(6).joinToString("") { "%02x".format(it) }
        return "messages_$digest"
    }

    private fun ensureMessageChannel(c: Context, nm: NotificationManager) {
        val uri = Prefs.ringtoneUri?.let { runCatching { Uri.parse(it) }.getOrNull() }
            ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)
        val channelId = messageChannelId()
        if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(channelId) == null) {
            val attrs = AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build()
            nm.createNotificationChannel(NotificationChannel(channelId, "Pesan", NotificationManager.IMPORTANCE_HIGH).apply {
                description = "Notifikasi pesan R,K,A CHAT"; enableVibration(true); setSound(uri, attrs)
            })
        }
    }

    private fun callChannelId(): String {
        val raw = Prefs.callRingtoneUri ?: return CH_CALL
        val digest = java.security.MessageDigest.getInstance("SHA-256").digest(raw.toByteArray()).take(6).joinToString("") { "%02x".format(it) }
        return "calls_$digest"
    }

    private fun ensureCallChannel(c: Context, nm: NotificationManager) {
        val uri = Prefs.callRingtoneUri?.let { runCatching { Uri.parse(it) }.getOrNull() }
            ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE)
        val channelId = callChannelId()
        if (nm.getNotificationChannel(channelId) == null) {
            val attrs = AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build()
            nm.createNotificationChannel(NotificationChannel(channelId, "Panggilan masuk", NotificationManager.IMPORTANCE_HIGH).apply {
                description = "Nada panggilan suara dan video R,K,A CHAT"; enableVibration(true)
                if (uri != null) setSound(uri, attrs) else setSound(null, null)
            })
        }
    }

    fun canNotify(c: Context) = Build.VERSION.SDK_INT < 33 || ContextCompat.checkSelfPermission(c, android.Manifest.permission.POST_NOTIFICATIONS) == android.content.pm.PackageManager.PERMISSION_GRANTED

    fun cancelCall(c: Context) { try { NotificationManagerCompat.from(c).cancel(CALL_ID) } catch (_: Exception) {} }

    fun showCall(c: Context, peer: String, video: Boolean, nameHint: String? = null) {
        if (!canNotify(c)) return
        val name = nameHint?.takeIf { it.isNotBlank() } ?: Repo.contact(peer)?.name ?: "Panggilan masuk"
        val act = PendingIntent.getActivity(c, 20, Intent(c, CallActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val accept = PendingIntent.getActivity(c, 21, Intent(c, CallActivity::class.java).putExtra("accept", true).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val decline = PendingIntent.getBroadcast(c, 22, Intent(c, NotifReceiver::class.java).setAction(ACT_CALL_REJECT), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val person = Person.Builder().setName(name).setImportant(true).build()
        val n = NotificationCompat.Builder(c, callChannelId()).setSmallIcon(R.drawable.ic_call)
            .setContentTitle(name).setContentText(if (video) "Panggilan video masuk" else "Panggilan suara masuk")
            .setStyle(NotificationCompat.CallStyle.forIncomingCall(person, decline, accept))
            .setCategory(NotificationCompat.CATEGORY_CALL).setPriority(NotificationCompat.PRIORITY_HIGH).setOngoing(true)
            .setFullScreenIntent(act, true).setContentIntent(act).build()
        try { NotificationManagerCompat.from(c).notify(CALL_ID, n) } catch (_: SecurityException) {}
    }

    fun cancel(c: Context, chat: String) { try { NotificationManagerCompat.from(c).cancel(chat.hashCode()) } catch (_: Exception) {} }

    fun showMessage(c: Context, chat: String) {
        if (Repo.openChat == chat || !canNotify(c)) return
        val contact = Repo.contact(chat) ?: return
        if (contact.muted) return
        val unread = Repo.messages(chat).filter { !it.outgoing && it.status < 3 && !it.deleted }.takeLast(8)
        if (unread.isEmpty()) return
        val hide = Prefs.hideNotif || !Prefs.pushPreviewEnabled || Lock.isChatLocked(chat)
        val me = Person.Builder().setName("Anda").build()
        val icon = try { androidx.core.graphics.drawable.IconCompat.createWithBitmap(AvatarRender.bitmap(c, contact, 192)) } catch (_: Exception) { null }
        val style = NotificationCompat.MessagingStyle(me)
        if (contact.isGroup && !hide) { style.setConversationTitle(contact.name); style.setGroupConversation(true) }
        for (m in unread) {
            val who = Repo.contact(m.sender)?.name ?: contact.name
            val sender = Repo.contact(m.sender) ?: contact
            val pi = try { androidx.core.graphics.drawable.IconCompat.createWithBitmap(AvatarRender.bitmap(c, sender, 96)) } catch (_: Exception) { null }
            style.addMessage(if (hide) "Pesan baru" else msgPreview(m), m.ts, Person.Builder().setName(if (hide) "R,K,A CHAT" else who).also { pb -> pi?.let { pb.setIcon(it) } }.build())
        }
        val open = PendingIntent.getActivity(c, chat.hashCode(), Intent(c, ChatActivity::class.java).putExtra("id", chat).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val ri = RemoteInput.Builder(KEY_REPLY).setLabel("Balas").build()
        val replyPi = PendingIntent.getBroadcast(c, chat.hashCode() + 1, Intent(c, NotifReceiver::class.java).setAction(ACT_REPLY).putExtra("chat", chat),
            PendingIntent.FLAG_MUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val readPi = PendingIntent.getBroadcast(c, chat.hashCode() + 2, Intent(c, NotifReceiver::class.java).setAction(ACT_READ).putExtra("chat", chat),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val n = NotificationCompat.Builder(c, messageChannelId())
            .also { if (Build.VERSION.SDK_INT < 26) { val sound = Prefs.ringtoneUri?.let { Uri.parse(it) } ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION); it.setSound(sound) } }
            .setSmallIcon(R.drawable.ic_chat).setColor(0xFF128C7E.toInt()).setStyle(style).also { nb -> try { nb.setLargeIcon(AvatarRender.bitmap(c, contact, 192)) } catch (_: Exception) {} }
            .setContentTitle(if (hide) "R,K,A CHAT" else contact.name).setContentText(if (hide) "Pesan baru" else msgPreview(unread.last()))
            .setContentIntent(open).setAutoCancel(true).setCategory(NotificationCompat.CATEGORY_MESSAGE)
            .setPriority(NotificationCompat.PRIORITY_HIGH).setDefaults(NotificationCompat.DEFAULT_ALL).setOnlyAlertOnce(false)
            .setNumber(unread.size)
            .also { nb -> if (!hide) { nb.addAction(NotificationCompat.Action.Builder(R.drawable.ic_reply, "Balas", replyPi).addRemoteInput(ri).setAllowGeneratedReplies(true).build()); nb.addAction(NotificationCompat.Action.Builder(R.drawable.ic_check, "Tandai dibaca", readPi).build()) } }
            .build()
        try { NotificationManagerCompat.from(c).notify(chat.hashCode(), n) } catch (_: SecurityException) {}
    }
}

class NotifReceiver : BroadcastReceiver() {
    override fun onReceive(c: Context, i: Intent) {
        if (i.action == Notif.ACT_CALL_REJECT) { CallManager.reject(); Notif.cancelCall(c); return }
        val chat = i.getStringExtra("chat") ?: return
        when (i.action) {
            Notif.ACT_REPLY -> {
                val t = RemoteInput.getResultsFromIntent(i)?.getCharSequence(Notif.KEY_REPLY)?.toString()?.trim()
                if (!t.isNullOrEmpty()) { Chat.sendText(chat, t, null); Chat.markRead(chat) }
                Notif.cancel(c, chat)
            }
            Notif.ACT_READ -> { Chat.markRead(chat); Notif.cancel(c, chat) }
        }
    }
}

class BootReceiver : BroadcastReceiver() {
    override fun onReceive(c: Context, i: Intent) {
        if (i.action == Intent.ACTION_BOOT_COMPLETED || i.action == Intent.ACTION_MY_PACKAGE_REPLACED) {
            Prefs.init(c); Repo.init(c)
            if (Prefs.bgService) try { ChatService.start(c) } catch (_: Exception) {}
        }
    }
}

class ChatService : Service() {
    companion object {
        fun start(c: Context) = ContextCompat.startForegroundService(c, Intent(c, ChatService::class.java))
        fun stop(c: Context) { c.stopService(Intent(c, ChatService::class.java)) }
    }

    private val scope = kotlinx.coroutines.CoroutineScope(kotlinx.coroutines.SupervisorJob() + kotlinx.coroutines.Dispatchers.Main)

    private fun build(text: String): Notification {
        val open = PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)
        return NotificationCompat.Builder(this, Notif.CH_SVC).setSmallIcon(R.drawable.ic_chat).setContentTitle("R,K,A CHAT")
            .setContentIntent(open).setOngoing(true).setShowWhen(false).setVisibility(NotificationCompat.VISIBILITY_SECRET)
            .setPriority(NotificationCompat.PRIORITY_MIN).setSilent(true).build()
    }

    override fun onCreate() {
        super.onCreate()
        Notif.init(this)
        ServiceCompat.startForeground(this, 1, build(""), if (Build.VERSION.SDK_INT >= 34) android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE else 0)
        Net.start(this)   // notifikasi tetap statis: tidak menampilkan status tersambung/terputus
    }

    override fun onStartCommand(i: Intent?, f: Int, id: Int) = START_STICKY
    override fun onBind(i: Intent?) = null
    override fun onDestroy() { scope.coroutineContext[kotlinx.coroutines.Job]?.cancel(); super.onDestroy() }
}
