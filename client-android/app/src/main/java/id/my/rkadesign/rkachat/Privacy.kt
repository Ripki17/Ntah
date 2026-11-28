package id.my.rkadesign.rkachat

import android.app.KeyguardManager
import android.content.Context
import android.content.Intent
import android.content.res.ColorStateList
import android.graphics.Typeface
import android.os.Bundle
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.widget.FrameLayout
import android.widget.ImageButton
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import com.google.android.material.materialswitch.MaterialSwitch

/** Halaman pengaturan sederhana: judul + isi yang bisa digulir. Dipakai layar-layar baru agar tampilannya seragam. */
abstract class PageActivity : BaseActivity() {
    protected lateinit var content: LinearLayout
    private lateinit var titleView: TextView
    abstract fun pageTitle(): String
    abstract fun build(box: LinearLayout)
    open fun headerAction(): View? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val root = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; background = getDrawable(R.drawable.bg_app_canvas) }
        val head = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL; background = getDrawable(R.drawable.bg_glass_surface); elevation = dp(7).toFloat(); setPadding(dp(4), dp(8), dp(12), dp(8)) }
        head.addView(ImageButton(this).apply { setImageResource(R.drawable.ic_back); setBackgroundResource(0); imageTintList = ColorStateList.valueOf(getColor(R.color.ck_text)); setOnClickListener { finish() } }, LinearLayout.LayoutParams(dp(48), dp(48)))
        titleView = TextView(this).apply { textSize = 21f; setTypeface(typeface, Typeface.BOLD); setTextColor(getColor(R.color.ck_text)); text = pageTitle() }
        head.addView(titleView, LinearLayout.LayoutParams(0, -2, 1f))
        headerAction()?.let { head.addView(it) }
        root.addView(head)
        content = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(16), dp(4), dp(16), dp(28)) }
        root.addView(ScrollView(this).apply { addView(content); clipToPadding = false }, LinearLayout.LayoutParams(-1, 0, 1f))
        setContentView(root); root.insets(top = true, bottom = true)
        refresh()
    }

    fun refresh() { content.removeAllViews(); build(content) }

    fun switchView(on: Boolean, onChange: (Boolean) -> Unit) = MaterialSwitch(this).apply { isChecked = on; setOnCheckedChangeListener { _, c -> onChange(c) } }
}

/** Kunci aplikasi memakai kunci layar perangkat (PIN, pola, sandi, atau sidik jari) sehingga tidak ada kode rahasia baru yang perlu diingat. */
object Lock {
    @Volatile var unlocked = false
    @Volatile var inAuth = false
    @Volatile var bgAt = 0L
    @Volatile var chatOk = HashMap<String, Long>()   // obrolan terkunci yang baru dibuka -> waktu

    fun onBackground() { bgAt = System.currentTimeMillis() }
    fun onForeground() {
        if (!Prefs.appLock || inAuth) return
        if (bgAt == 0L || System.currentTimeMillis() - bgAt >= Prefs.lockAfter * 1000L) unlocked = false
    }
    fun need() = Prefs.appLock && !unlocked
    fun deviceSecure(c: Context) = (c.getSystemService(Context.KEYGUARD_SERVICE) as KeyguardManager).isDeviceSecure
    fun intent(c: Context, title: String, desc: String): Intent? = (c.getSystemService(Context.KEYGUARD_SERVICE) as KeyguardManager).createConfirmDeviceCredentialIntent(title, desc)
    fun isChatLocked(id: String) = id in Prefs.lockedChats
    fun chatUnlocked(id: String) = !isChatLocked(id) || (System.currentTimeMillis() - (chatOk[id] ?: 0L) < 120_000)

    /** Tirai penutup layar penuh bergradasi aksen sampai pengguna membuka kunci. */
    fun cover(a: BaseActivity, onUnlock: () -> Unit): View {
        val ctx: Context = a
        val v = FrameLayout(ctx).apply { isClickable = true; isFocusable = true; elevation = ctx.dp(100).toFloat(); background = ctx.accentGradient(0f) }
        val col = LinearLayout(ctx).apply { orientation = LinearLayout.VERTICAL; gravity = Gravity.CENTER }
        col.addView(ImageView(ctx).apply { setImageResource(R.drawable.ic_lock); imageTintList = ColorStateList.valueOf(android.graphics.Color.WHITE); background = UiKit.round(0x33FFFFFF, 40, ctx); setPadding(ctx.dp(22), ctx.dp(22), ctx.dp(22), ctx.dp(22)) }, LinearLayout.LayoutParams(ctx.dp(88), ctx.dp(88)))
        col.addView(TextView(ctx).apply { text = "R,K,A CHAT terkunci"; textSize = 22f; setTypeface(typeface, Typeface.BOLD); setTextColor(android.graphics.Color.WHITE); gravity = Gravity.CENTER; setPadding(0, ctx.dp(22), 0, ctx.dp(6)) })
        col.addView(TextView(ctx).apply { text = "Buka dengan kunci layar atau sidik jari perangkatmu."; textSize = 14.5f; setTextColor(0xCCFFFFFF.toInt()); gravity = Gravity.CENTER; setPadding(ctx.dp(40), 0, ctx.dp(40), ctx.dp(28)) })
        col.addView(TextView(ctx).apply {
            text = "Buka kunci"; textSize = 15.5f; setTypeface(typeface, Typeface.BOLD); setTextColor(ctx.accent()); gravity = Gravity.CENTER
            background = UiKit.round(android.graphics.Color.WHITE, 26, ctx); setOnClickListener { onUnlock() }
        }, LinearLayout.LayoutParams(ctx.dp(220), ctx.dp(52)))
        v.addView(col, FrameLayout.LayoutParams(-2, -2, Gravity.CENTER))
        return v
    }
}

class PrivacyActivity : PageActivity() {
    override fun pageTitle() = "Privasi dan keamanan"
    private fun lockAfterLabel(s: Int) = when (s) { 0, 15 -> "Setelah 15 detik"; 60 -> "Setelah 1 menit"; 300 -> "Setelah 5 menit"; 1800 -> "Setelah 30 menit"; else -> "Setelah $s detik" }

    override fun build(box: LinearLayout) {
        box.addView(UiKit.section(this, "Kunci"))
        box.addView(UiKit.row(this, R.drawable.ic_fingerprint, "Kunci aplikasi", if (Prefs.appLock) "Aktif • dibuka dengan kunci layar atau sidik jari" else "Minta kunci layar saat R,K,A CHAT dibuka",
            trailing = switchView(Prefs.appLock) { on ->
                if (on == Prefs.appLock) return@switchView
                if (on) {
                    if (!Lock.deviceSecure(this)) { toast("Atur dulu kunci layar (PIN, pola, atau sidik jari) di pengaturan perangkat"); refresh(); return@switchView }
                    requestAuth("Aktifkan kunci aplikasi") { Prefs.appLock = true; Lock.unlocked = true; refresh() }
                    refresh()
                } else requestAuth("Matikan kunci aplikasi") { Prefs.appLock = false; refresh() }
            }))
        if (Prefs.appLock) box.addView(UiKit.row(this, R.drawable.ic_timer, "Kunci otomatis", lockAfterLabel(Prefs.lockAfter), trailing = UiKit.chevron(this)) {
            val opts = listOf(15, 60, 300, 1800)
            UiKit.sheet(this, "Kunci otomatis", "Kapan R,K,A CHAT terkunci setelah kamu meninggalkannya.") { b, dlg ->
                for (s in opts) b.addView(UiKit.row(this, R.drawable.ic_timer, lockAfterLabel(s), if (s == Prefs.lockAfter) "Dipilih saat ini" else "") { Prefs.lockAfter = s; dlg.dismiss(); refresh() })
            }
        })
        box.addView(UiKit.row(this, R.drawable.ic_lock, "Obrolan terkunci", if (Prefs.lockedChats.isEmpty()) "Belum ada • kunci lewat menu ⋮ di dalam obrolan" else "${Prefs.lockedChats.size} obrolan tersembunyi dari daftar", trailing = UiKit.chevron(this)) { showLockedChats() })

        box.addView(UiKit.section(this, "Tampilan"))
        box.addView(UiKit.row(this, R.drawable.ic_bell, "Sembunyikan isi notifikasi", "Notifikasi hanya menulis \"Pesan baru\" tanpa nama dan isi", trailing = switchView(Prefs.hideNotif) { Prefs.hideNotif = it; Prefs.pushPreviewEnabled = !it; Net.updateNotificationSettings(showPreview = !it) }))
        box.addView(UiKit.section(this, "Notifikasi push"))
        box.addView(UiKit.row(this, R.drawable.ic_bell, "Notifikasi aktif", "Izinkan push dikirim ke perangkat ini", trailing = switchView(Prefs.notificationsEnabled) { Prefs.notificationsEnabled = it; Net.updateNotificationSettings(enabled = it) }))
        box.addView(UiKit.row(this, R.drawable.ic_bell, "Pesan masuk", "Notifikasi untuk pesan pribadi dan grup", trailing = switchView(Prefs.messageNotifications) { Prefs.messageNotifications = it; Net.updateNotificationSettings(messages = it) }))
        box.addView(UiKit.row(this, R.drawable.ic_bell, "Panggilan masuk", "Notifikasi panggilan suara dan video", trailing = switchView(Prefs.callNotifications) { Prefs.callNotifications = it; Net.updateNotificationSettings(calls = it) }))
        box.addView(UiKit.row(this, R.drawable.ic_bell, "Pengingat", "Notifikasi pengingat terjadwal", trailing = switchView(Prefs.reminderNotifications) { Prefs.reminderNotifications = it; Net.updateNotificationSettings(reminders = it) }))
        box.addView(UiKit.row(this, R.drawable.ic_shield, "Blokir tangkapan layar", "Layar R,K,A CHAT tidak bisa difoto atau direkam, dan pratinjau aplikasi disembunyikan", trailing = switchView(Prefs.secureScreen) { Prefs.secureScreen = it; recreate() }))

        box.addView(UiKit.section(this, "Kehadiran dan aktivitas"))
        box.addView(UiKit.row(this, R.drawable.ic_shield, "Siapa yang bisa melihat terakhir dilihat", visibilityLabel(Prefs.lastSeenVisibility), trailing = UiKit.chevron(this)) {
            chooseVisibility("Terakhir dilihat", Prefs.lastSeenVisibility) { value -> Prefs.lastSeenVisibility = value; Net.updatePrivacySettings(lastSeen = value); refresh() }
        })
        box.addView(UiKit.row(this, R.drawable.ic_shield, "Siapa yang bisa melihat status online", visibilityLabel(Prefs.onlineStatusVisibility), trailing = UiKit.chevron(this)) {
            chooseVisibility("Status online", Prefs.onlineStatusVisibility) { value -> Prefs.onlineStatusVisibility = value; Net.updatePrivacySettings(onlineStatus = value); refresh() }
        })
        box.addView(UiKit.row(this, R.drawable.ic_shield, "Indikator sedang mengetik", "Izinkan orang lain melihat saat kamu sedang mengetik", trailing = switchView(Prefs.typingIndicators) { enabled -> Prefs.typingIndicators = enabled; Net.updatePrivacySettings(typingIndicators = enabled) }))
        box.addView(UiKit.row(this, R.drawable.ic_shield, "Pemirsa status bawaan", storyAudienceLabel(Prefs.storyAudience), trailing = UiKit.chevron(this)) {
            UiKit.sheet(this, "Pemirsa status", "Pengaturan ini digunakan sebagai pemirsa bawaan saat kamu mengunggah status.") { options, dialog ->
                listOf("everyone" to "Semua orang", "contacts" to "Kontak saya", "only_me" to "Hanya saya").forEach { (value, label) ->
                    options.addView(UiKit.row(this, R.drawable.ic_shield, label, if (value == Prefs.storyAudience) "Dipilih saat ini" else "") {
                        Prefs.storyAudience = value; dialog.dismiss(); refresh()
                    })
                }
            }
        })

        box.addView(UiKit.section(this, "Pesan"))
        box.addView(UiKit.row(this, R.drawable.ic_timer, "Pesan hilang sendiri", "Atur per obrolan: buka obrolan, ketuk ⋮, lalu pilih Pesan hilang. Pesan baru terhapus dari semua perangkat setelah 1 jam, 24 jam, 7 hari, atau 90 hari."))
        box.addView(Guide.row(this, "privasi", "Cara pakai fitur privasi"))
        box.addView(UiKit.row(this, R.drawable.ic_once, "Sekali lihat", "Kirim foto, video, atau suara yang hanya bisa dibuka sekali lewat ikon 1 di kolom pesan."))
    }

    private fun visibilityLabel(value: String) = when (value) { "contacts" -> "Kontak saya"; "nobody" -> "Tidak seorang pun"; else -> "Semua orang" }
    private fun storyAudienceLabel(value: String) = when (value) { "contacts" -> "Kontak saya"; "only_me" -> "Hanya saya"; "selected" -> "Kontak terpilih"; else -> "Semua orang" }

    private fun chooseVisibility(title: String, current: String, onSelected: (String) -> Unit) {
        UiKit.sheet(this, title, "Pilih siapa yang dapat melihat informasi ini.") { box, dialog ->
            listOf("everyone" to "Semua orang", "contacts" to "Kontak saya", "nobody" to "Tidak seorang pun").forEach { (value, label) ->
                box.addView(UiKit.row(this, R.drawable.ic_shield, label, if (value == current) "Dipilih saat ini" else "") {
                    dialog.dismiss(); onSelected(value)
                })
            }
        }
    }

    private fun showLockedChats() {
        val ids = Prefs.lockedChats.toList()
        if (ids.isEmpty()) { toast("Belum ada obrolan terkunci"); return }
        requestAuth("Lihat obrolan terkunci") {
            UiKit.sheet(this, "Obrolan terkunci", "Ketuk untuk membuka obrolannya. Gunakan menu ⋮ di dalam obrolan untuk membuka kuncinya.") { b, dlg ->
                for (id in ids) { val c = Repo.contact(id) ?: continue
                    b.addView(UiKit.row(this, R.drawable.ic_lock, c.name, if (c.isGroup) "Grup" else "Obrolan pribadi", trailing = UiKit.chevron(this)) { dlg.dismiss(); Lock.chatOk[id] = System.currentTimeMillis(); ChatActivity.open(this, id) })
                }
            }
        }
    }
}
