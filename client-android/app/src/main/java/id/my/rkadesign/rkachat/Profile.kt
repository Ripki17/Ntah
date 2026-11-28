package id.my.rkadesign.rkachat

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.graphics.drawable.GradientDrawable
import android.os.Bundle
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.LinearLayout
import android.widget.TextView
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import androidx.fragment.app.Fragment
import androidx.lifecycle.lifecycleScope
import id.my.rkadesign.rkachat.databinding.ActivityEditProfileBinding
import id.my.rkadesign.rkachat.databinding.FragmentSettingsBinding
import id.my.rkadesign.rkachat.databinding.ItemSettingBinding
import org.json.JSONObject
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File

fun Context.accentGradient(radius: Float, corners: FloatArray? = null) = GradientDrawable(GradientDrawable.Orientation.TL_BR, intArrayOf(accent(), Palette.accent2(accent()))).apply {
    if (corners != null) cornerRadii = corners else cornerRadius = radius
}

class EditProfileActivity : BaseActivity() {
    private lateinit var b: ActivityEditProfileBinding
    private var photo: String? = null
    private var color = 0

    private val picker = registerForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri ->
        if (uri != null) lifecycleScope.launch(Dispatchers.IO) {
            val f = File(Repo.avatarDir(), "me_${System.currentTimeMillis()}.jpg")
            if (Bitmaps.saveScaled(this@EditProfileActivity, uri, f, 384)) { photo = f.absolutePath; withContext(Dispatchers.Main) { refreshAvatar() } }
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        b = ActivityEditProfileBinding.inflate(layoutInflater)
        setContentView(b.root)
        b.topRow.insets(top = true, bottom = false)
        b.btnSave.insets(top = false, bottom = true, ime = true)
        val r = dp(34).toFloat()
        b.hero.background = accentGradient(0f, floatArrayOf(0f, 0f, 0f, 0f, r, r, r, r))
        photo = Prefs.photo; color = Prefs.color
        b.inName.setText(Prefs.name); b.inAbout.setText(Prefs.about)
        b.colorHolder.addView(colorRow(Palette.avatar, color) { color = it; refreshAvatar() })
        refreshAvatar()
        val setup = intent.getBooleanExtra("setup", false)
        if (setup) b.btnSave.text = "Mulai memakai R,K,A CHAT"
        b.btnBack.setOnClickListener { finish() }
        b.avatar.setOnClickListener { if (photo != null) PhotoPreview.open(this, "me") else pick() }; b.btnPhoto.setOnClickListener { pick() }
        b.btnRemovePhoto.setOnClickListener { photo = null; refreshAvatar() }
        b.inName.addTextChangedListener(object : android.text.TextWatcher {
            override fun afterTextChanged(s: android.text.Editable?) { refreshAvatar() }
            override fun beforeTextChanged(s: CharSequence?, st: Int, c: Int, a: Int) {}
            override fun onTextChanged(s: CharSequence?, st: Int, b4: Int, c: Int) {}
        })
        b.btnSave.setOnClickListener {
            val n = b.inName.text.toString().trim()
            if (n.isEmpty()) { b.inName.error = "Nama tidak boleh kosong"; return@setOnClickListener }
            Prefs.name = n; Prefs.about = b.inAbout.text.toString().trim(); Prefs.color = color; Prefs.photo = photo
            if (setup) { Prefs.onboarded = true; startNetwork(this); goMain(this); return@setOnClickListener }
            Net.broadcastProfile(); toast("Profil disimpan"); finish()
        }
    }

    private fun pick() = picker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly))
    private fun refreshAvatar() { b.avatar.bind(b.inName.text.toString().ifBlank { Prefs.name }, color, photo); b.btnRemovePhoto.visibility = if (photo != null) View.VISIBLE else View.GONE }
}

class SettingsFragment : Fragment() {
    private val wallpaperPicker = registerForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri ->
        val ctx = context ?: return@registerForActivityResult
        if (uri != null) lifecycleScope.launch {
            val saved = WallpaperStore.save(ctx, uri)
            if (saved && isAdded) requireActivity().recreate()
            else if (isAdded) android.widget.Toast.makeText(ctx, "Gambar gagal dibaca. Maksimal 20 MB.", android.widget.Toast.LENGTH_LONG).show()
        }
    }
    private val ringtonePicker = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        val data = result.data
        if (result.resultCode == android.app.Activity.RESULT_OK && data != null) {
            @Suppress("DEPRECATION")
            val uri: android.net.Uri? = data.getParcelableExtra(android.media.RingtoneManager.EXTRA_RINGTONE_PICKED_URI)
            Prefs.ringtoneUri = uri?.toString()
            context?.let { Notif.init(it); if (isAdded && _b != null) build() }
        }
    }
    private val callRingtonePicker = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        val data = result.data
        if (result.resultCode == android.app.Activity.RESULT_OK && data != null) {
            @Suppress("DEPRECATION")
            val uri: android.net.Uri? = data.getParcelableExtra(android.media.RingtoneManager.EXTRA_RINGTONE_PICKED_URI)
            Prefs.callRingtoneUri = uri?.toString()
            context?.let { Notif.init(it); if (isAdded && _b != null) build() }
        }
    }
    private var _b: FragmentSettingsBinding? = null
    private val b get() = _b!!
    private var card: LinearLayout? = null

    override fun onCreateView(i: LayoutInflater, c: ViewGroup?, s: Bundle?): View { _b = FragmentSettingsBinding.inflate(i, c, false); return b.root }
    override fun onViewCreated(v: View, s: Bundle?) { viewLifecycleOwner.lifecycleScope.launch { Net.pinState.collect { if (_b != null) build() } }; b.hero.setOnClickListener { startActivity(Intent(requireContext(), EditProfileActivity::class.java)) }; build() }
    override fun onResume() { super.onResume(); if (_b != null) build() }

    private fun section(title: String) {
        val ctx = requireContext()
        b.list.addView(TextView(ctx).apply {
            text = title.uppercase(); textSize = 11.5f; letterSpacing = 0.12f; setTypeface(typeface, android.graphics.Typeface.BOLD)
            setTextColor(ctx.getColor(R.color.ck_text2)); setPadding(ctx.dp(26), ctx.dp(20), ctx.dp(20), ctx.dp(8))
        })
        card = LinearLayout(ctx).apply {
            orientation = LinearLayout.VERTICAL; background = ContextCompat.getDrawable(ctx, R.drawable.bg_card)
            layoutParams = LinearLayout.LayoutParams(-1, -2).apply { marginStart = ctx.dp(14); marginEnd = ctx.dp(14) }
        }
        b.list.addView(card)
    }

    private fun row(icon: Int, title: String, sub: String, sw: Boolean? = null, danger: Boolean = false, onClick: (Boolean?) -> Unit) {
        val ctx = requireContext()
        val c = card!!
        if (c.childCount > 0) c.addView(View(ctx).apply { setBackgroundColor(ctx.getColor(R.color.ck_divider)); layoutParams = LinearLayout.LayoutParams(-1, 1).apply { marginStart = ctx.dp(70) } })
        val r = ItemSettingBinding.inflate(layoutInflater, c, false)
        val tint = if (danger) 0xFFE5484D.toInt() else ctx.accent()
        r.tile.backgroundTintList = android.content.res.ColorStateList.valueOf(androidx.core.graphics.ColorUtils.setAlphaComponent(tint, 38))
        r.icon.setImageResource(icon); r.icon.imageTintList = android.content.res.ColorStateList.valueOf(tint)
        r.title.text = title; r.sub.text = sub; r.sub.visibility = if (sub.isEmpty()) View.GONE else View.VISIBLE
        if (danger) r.title.setTextColor(tint)
        if (sw != null) {
            r.chev.visibility = View.GONE; r.sw.visibility = View.VISIBLE; r.sw.isChecked = sw
            r.sw.setOnCheckedChangeListener { _, ch -> onClick(ch) }
            r.root.setOnClickListener { r.sw.toggle() }
        } else r.root.setOnClickListener { onClick(null) }
        c.addView(r.root)
    }

    private fun build() {
        val ctx = requireContext()
        b.hero.background = ctx.accentGradient(ctx.dp(28).toFloat())
        b.avatar.bind(Prefs.name, Prefs.color, Prefs.photo, 0, 0xFFFFFFFF.toInt())
        b.name.text = Prefs.name; if (Prefs.ver) b.name.verified(true, glow = true); b.about.text = Prefs.about; b.myid.text = "ID  " + Prefs.myId
        b.footLogo.outlineProvider = object : android.view.ViewOutlineProvider() { override fun getOutline(v: View, o: android.graphics.Outline) { o.setRoundRect(0, 0, v.width, v.height, v.width * 0.26f) } }
        b.footLogo.clipToOutline = true
        b.list.removeAllViews()

        section("Tampilan")
        val themes = arrayOf("Ikuti sistem", "Terang", "Gelap")
        row(R.drawable.ic_theme, "Tema", themes[Prefs.theme.coerceIn(0, 2)]) {
            MaterialAlertDialogBuilder(ctx).setTitle("Tema").setSingleChoiceItems(themes, Prefs.theme) { d, i -> Prefs.theme = i; applyNightMode(); d.dismiss() }.show()
        }
        row(R.drawable.ic_palette, "Warna aksen", Palette.accentNames[Prefs.accent.coerceIn(0, 5)]) {
            val view = ctx.colorRow(Palette.accents, Palette.accents[Prefs.accent]) { c -> Prefs.accent = Palette.accents.indexOf(c) }
            val box = android.widget.FrameLayout(ctx).apply { setPadding(ctx.dp(24), ctx.dp(12), ctx.dp(24), 0); addView(view) }
            MaterialAlertDialogBuilder(ctx).setTitle("Warna aksen").setView(box).setPositiveButton("Terapkan") { _, _ -> requireActivity().recreate() }.setNegativeButton("Batal", null).show()
        }
        row(R.drawable.ic_image, "Wallpaper obrolan", if (WallpaperStore.hasCustom()) "Gambar kustom" else Palette.wallNames[Prefs.wallpaper.coerceIn(0, 5)]) {
            val entries = ArrayList<String>(); entries.add("Pilih gambar dari galeri…")
            if (WallpaperStore.hasCustom()) entries.add("Hapus gambar kustom")
            entries.addAll(Palette.wallNames.toList())
            MaterialAlertDialogBuilder(ctx).setTitle("Wallpaper obrolan").setItems(entries.toTypedArray()) { d, i ->
                val label = entries[i]
                when {
                    label.startsWith("Pilih gambar") -> wallpaperPicker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly))
                    label == "Hapus gambar kustom" -> { WallpaperStore.clear(); d.dismiss(); build(); requireActivity().recreate() }
                    else -> { Prefs.wallpaper = Palette.wallNames.indexOf(label).coerceAtLeast(0); WallpaperStore.clear(); d.dismiss(); build(); requireActivity().recreate() }
                }
            }.show()
        }
        val wallpaperModes = arrayOf("Isi layar • potong bagian berlebih", "Tampilkan gambar utuh", "Regangkan gambar")
        row(R.drawable.ic_image, "Penyesuaian wallpaper", wallpaperModes[Prefs.wallpaperScaleMode.coerceIn(0, 2)]) {
            MaterialAlertDialogBuilder(ctx).setTitle("Ukuran wallpaper").setSingleChoiceItems(wallpaperModes, Prefs.wallpaperScaleMode) { d, i ->
                Prefs.wallpaperScaleMode = i; d.dismiss(); build(); requireActivity().recreate()
            }.setNegativeButton("Batal", null).show()
        }
        val sizes = arrayOf("Kecil", "Sedang", "Besar")
        row(R.drawable.ic_text, "Ukuran teks", sizes[Prefs.textSize.coerceIn(0, 2)]) {
            MaterialAlertDialogBuilder(ctx).setTitle("Ukuran teks").setSingleChoiceItems(sizes, Prefs.textSize) { d, i -> Prefs.textSize = i; d.dismiss(); build() }.show()
        }

        section("Obrolan")
        row(R.drawable.ic_download, "Unduh otomatis via Wi-Fi", "Unduh foto, video, audio, dan berkas saat memakai Wi-Fi", sw = Prefs.autoDownloadWifi) { v -> Prefs.autoDownloadWifi = v == true; toast(if (v == true) "Unduh otomatis Wi-Fi aktif" else "Unduh otomatis Wi-Fi nonaktif") }
        row(R.drawable.ic_download, "Unduh otomatis via data seluler", "Hemat kuota: nonaktif secara default", sw = Prefs.autoDownloadMobile) { v -> Prefs.autoDownloadMobile = v == true; toast(if (v == true) "Unduh otomatis seluler aktif" else "Unduh otomatis seluler nonaktif") }
        row(R.drawable.ic_link, "Pratinjau tautan", "Tampilkan tautan yang dapat diketuk di pesan teks", sw = Prefs.linkPreviewsEnabled) { v -> Prefs.linkPreviewsEnabled = v == true; toast("Preferensi pratinjau tautan disimpan") }
        row(R.drawable.ic_send, "Enter = kirim", "Tombol Enter pada keyboard mengirim pesan", Prefs.enterSend) { Prefs.enterSend = it == true }
        row(R.drawable.ic_star, "Pesan berbintang", "Pesan yang kamu tandai") { startActivity(Intent(ctx, StarredActivity::class.java)) }
        val ringtoneTitle = Prefs.ringtoneUri?.let { raw -> runCatching { android.media.RingtoneManager.getRingtone(ctx, android.net.Uri.parse(raw))?.getTitle(ctx) }.getOrNull() } ?: "Nada bawaan perangkat"
        row(R.drawable.ic_bell, "Nada notifikasi pesan", ringtoneTitle) {
            val current = Prefs.ringtoneUri?.let { runCatching { android.net.Uri.parse(it) }.getOrNull() }
                ?: android.media.RingtoneManager.getDefaultUri(android.media.RingtoneManager.TYPE_NOTIFICATION)
            val i = Intent(android.media.RingtoneManager.ACTION_RINGTONE_PICKER)
                .putExtra(android.media.RingtoneManager.EXTRA_RINGTONE_TYPE, android.media.RingtoneManager.TYPE_NOTIFICATION)
                .putExtra(android.media.RingtoneManager.EXTRA_RINGTONE_TITLE, "Pilih nada pesan R,K,A CHAT")
                .putExtra(android.media.RingtoneManager.EXTRA_RINGTONE_EXISTING_URI, current)
                .putExtra(android.media.RingtoneManager.EXTRA_RINGTONE_SHOW_DEFAULT, true)
                .putExtra(android.media.RingtoneManager.EXTRA_RINGTONE_SHOW_SILENT, false)
            ringtonePicker.launch(i)
        }
        val callRingtoneTitle = Prefs.callRingtoneUri?.let { raw -> runCatching { android.media.RingtoneManager.getRingtone(ctx, android.net.Uri.parse(raw))?.getTitle(ctx) }.getOrNull() } ?: "Nada dering bawaan perangkat"
        row(R.drawable.ic_call, "Nada panggilan", callRingtoneTitle) {
            val current = Prefs.callRingtoneUri?.let { runCatching { android.net.Uri.parse(it) }.getOrNull() }
                ?: android.media.RingtoneManager.getDefaultUri(android.media.RingtoneManager.TYPE_RINGTONE)
            val i = Intent(android.media.RingtoneManager.ACTION_RINGTONE_PICKER)
                .putExtra(android.media.RingtoneManager.EXTRA_RINGTONE_TYPE, android.media.RingtoneManager.TYPE_RINGTONE)
                .putExtra(android.media.RingtoneManager.EXTRA_RINGTONE_TITLE, "Pilih nada panggilan R,K,A CHAT")
                .putExtra(android.media.RingtoneManager.EXTRA_RINGTONE_EXISTING_URI, current)
                .putExtra(android.media.RingtoneManager.EXTRA_RINGTONE_SHOW_DEFAULT, true)
                .putExtra(android.media.RingtoneManager.EXTRA_RINGTONE_SHOW_SILENT, false)
            callRingtonePicker.launch(i)
        }
        row(R.drawable.ic_event, "Terjadwal dan pengingat", "Pesan terjadwal dan pengingat milikmu") { (activity as? androidx.appcompat.app.AppCompatActivity)?.let { Ext.showScheduled(it) } }
        row(R.drawable.ic_bell, "Jaga koneksi terus-menerus", "Cadangan bila notifikasi dorong tak tersedia • memunculkan ikon senyap", Prefs.bgService) {
            Prefs.bgService = it == true
            if (it == true) ChatService.start(ctx) else ChatService.stop(ctx)
        }

        val ign = Push.ignoringBatteryOptimizations(ctx)
        row(R.drawable.ic_lock, "Aktif terus di latar belakang", if (ign) "Aktif • pesan & panggilan tetap masuk" else "Belum aktif • ketuk untuk mengizinkan") {
            if (ign) Push.openAppSettings(ctx) else Push.requestIgnoreBattery(ctx)
        }

        section("Akun & keamanan")
        row(R.drawable.ic_lock, "PIN pemulihan akun", if (Prefs.hasPin) "Aktif  •  ketuk untuk ubah atau hapus" else "Belum diatur  •  untuk memulihkan akun jika HP hilang") { pinDialog() }
        row(R.drawable.ic_verified, if (Prefs.isPermanent) "Email akun terverifikasi" else "Amankan akun dengan email", Prefs.email ?: "Tambahkan email dan password agar akun bisa dipulihkan setelah aplikasi dihapus") {
            startActivity(Intent(ctx, AccountAuthActivity::class.java).putExtra("mode", if (Prefs.isPermanent) "login" else "upgrade"))
        }
        row(R.drawable.ic_link, "Profil publik & @ID", "Atur handle publik dan privasi kontak bersama") {
            lifecycleScope.launch {
                try {
                    val current = Net.apiRequest("me/public-profile").optJSONObject("profile") ?: JSONObject()
                    val handle = com.google.android.material.textfield.TextInputEditText(ctx).apply { hint = "username"; setText(current.optString("handle")) }
                    val visible = android.widget.CheckBox(ctx).apply { text = "Tampilkan profil secara publik"; isChecked = current.optBoolean("visible", true) }
                    val mutual = android.widget.CheckBox(ctx).apply { text = "Tampilkan jumlah dan daftar kontak bersama"; isChecked = current.optBoolean("showMutualContacts", true) }
                    val box = LinearLayout(ctx).apply { orientation = LinearLayout.VERTICAL; setPadding(ctx.dp(24), ctx.dp(8), ctx.dp(24), 0); addView(handle); addView(visible); addView(mutual) }
                    MaterialAlertDialogBuilder(ctx).setTitle("Profil publik").setView(box).setNegativeButton("Batal", null).setPositiveButton("Simpan") { _, _ ->
                        lifecycleScope.launch { try { Net.apiRequest("me/public-profile", "PATCH", JSONObject().put("handle", handle.text?.toString().orEmpty()).put("visible", visible.isChecked).put("showMutualContacts", mutual.isChecked)); toast("Profil publik diperbarui") } catch (e: Exception) { toast(e.message ?: "Gagal menyimpan profil") } }
                    }.show()
                } catch (e: Exception) { toast(e.message ?: "Profil publik tidak tersedia") }
            }
        }
        row(R.drawable.ic_devices, "Ganti / tambah akun", "Sesi di perangkat ini dipisahkan untuk setiap ID akun") {
            val ids = Prefs.localAccountIds.toList().sorted()
            val labels = ids.map { id -> if (id == Prefs.myId) "$id  (aktif)" else id }.toMutableList()
            labels.add("＋ Masuk atau daftar akun lain")
            MaterialAlertDialogBuilder(ctx).setTitle("Akun pada perangkat ini").setItems(labels.toTypedArray()) { _, which ->
                if (which == ids.size) {
                    startActivity(Intent(ctx, AccountAuthActivity::class.java).putExtra("mode", "login"))
                } else {
                    val selected = ids[which]
                    if (selected != Prefs.myId) lifecycleScope.launch(Dispatchers.IO) {
                        try {
                            Prefs.switchAccount(selected)
                            Repo.init(ctx)
                            withContext(Dispatchers.Main) {
                                Net.reconnect()
                                requireActivity().recreate()
                            }
                        } catch (e: Exception) {
                            withContext(Dispatchers.Main) { toast("Gagal mengganti akun: ${e.message}") }
                        }
                    }
                }
            }.show()
        }
        row(R.drawable.ic_store, "Toko saya", "Pasang katalog produk dan terima pesanan lewat obrolan") { startActivity(Intent(ctx, ShopActivity::class.java)) }
        row(R.drawable.ic_bot, "Bot saya", "Buat dan kelola bot sendiri dengan paket npm rka-chat-bot") { startActivity(Intent(ctx, BotsActivity::class.java)) }
        row(R.drawable.ic_group, "Komunitas / Server", "Server, role, channel teks, forum, thread, polling, dan invite link") { startActivity(Intent(ctx, WorkspaceActivity::class.java)) }
        row(R.drawable.ic_search, "Temukan sosial", "Cari channel publik, @handle, mutual contacts, dan kalender acara") { startActivity(Intent(ctx, SocialDiscoveryActivity::class.java)) }
        row(R.drawable.ic_image, "Studio media & stiker", "Album, paket stiker, GIF, trimming audio/video dan dokumen") { startActivity(Intent(ctx, MediaToolsActivity::class.java)) }
        row(R.drawable.ic_shield, "Privasi dan keamanan", "Kunci aplikasi, obrolan terkunci, sembunyikan notifikasi") { startActivity(Intent(ctx, PrivacyActivity::class.java)) }
        row(R.drawable.ic_devices, "Perangkat tertaut", "Pakai satu akun di maksimal 4 perangkat") { startActivity(Intent(ctx, DevicesActivity::class.java)) }
        row(R.drawable.ic_link, if (Prefs.isPermanent) "ID akun saya" else "ID tamu saya", Prefs.myId + "  •  ketuk untuk menyalin") {
            (ctx.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager).setPrimaryClip(ClipData.newPlainText("id", Prefs.myId)); toast("ID disalin")
        }
        row(R.drawable.ic_share, "Bagikan ID saya", "Agar temanmu bisa menambahkanmu") {
            startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, "Chat dengan saya di R,K,A CHAT! ID akun saya: ${Prefs.myId}"), "Bagikan ID"))
        }

        section("Lainnya")
        row(R.drawable.ic_wifi, "Info koneksi", "Status dan pengguna online") { connInfo() }
        row(R.drawable.ic_info, "Panduan dan cara pakai", "Cara memakai semua fitur, tutorial bot, dan bantuan") { startActivity(Intent(ctx, GuideActivity::class.java)) }
        row(R.drawable.ic_info, "Tentang R,K,A CHAT", "Versi 3.3.0  •  R,K,A COMPANY") {
            MaterialAlertDialogBuilder(ctx).setTitle("R,K,A CHAT").setMessage("R,K,A CHAT mendukung akun tamu dan akun permanen berbasis email. Data lokal setiap akun dipisahkan berdasarkan ID akun.\n\nDibuat oleh R,K,A COMPANY.").setPositiveButton("OK", null).show()
        }
        row(R.drawable.ic_logout, "Keluar akun", "Keluar dari akun di perangkat ini; data lokal dihapus", danger = true) {
            MaterialAlertDialogBuilder(ctx).setTitle("Keluar akun?").setMessage("Perangkat ini akan keluar dari akunmu dan semua obrolan lokal dihapus. Akun dan pesanmu tetap tersimpan di server; kamu bisa masuk lagi dengan menautkan dari perangkat lain.")
                .setPositiveButton("Keluar") { _, _ -> Net.logout() }.setNegativeButton("Batal", null).show()
        }
        row(R.drawable.ic_delete, "Hapus akun permanen", "Menghapus akun dan seluruh datamu dari server", danger = true) {
            MaterialAlertDialogBuilder(ctx).setTitle("Hapus akun permanen?").setMessage("Akun, pesan yang kamu kirim, status, dan data bot akan dihapus dari server dan tidak dapat dikembalikan. Kamu juga dikeluarkan dari semua grup.")
                .setPositiveButton("Lanjutkan") { _, _ ->
                    MaterialAlertDialogBuilder(ctx).setTitle("Yakin menghapus akun?").setMessage("Tindakan ini tidak dapat dibatalkan.")
                        .setPositiveButton("Hapus akun") { _, _ -> Net.deleteAccount() }.setNegativeButton("Batal", null).show()
                }.setNegativeButton("Batal", null).show()
        }
        row(R.drawable.ic_delete, "Hapus semua data", "Menghapus obrolan, kontak, dan status di perangkat ini", danger = true) {
            MaterialAlertDialogBuilder(ctx).setTitle("Hapus semua data?").setMessage("Semua obrolan, media, kontak, dan status di perangkat ini akan dihapus. Profilmu tetap ada.")
                .setPositiveButton("Hapus") { _, _ -> lifecycleScope.launch(Dispatchers.IO) { Repo.wipe(); Prefs.lastSync = 0; withContext(Dispatchers.Main) { toast("Semua data dihapus") } } }
                .setNegativeButton("Batal", null).show()
        }
    }

    private fun pinDialog() {
        val ctx = requireContext(); val has = Prefs.hasPin
        fun field(hint: String) = com.google.android.material.textfield.TextInputLayout(ctx).apply {
            this.hint = hint
            addView(com.google.android.material.textfield.TextInputEditText(context).apply { inputType = android.text.InputType.TYPE_CLASS_NUMBER or android.text.InputType.TYPE_NUMBER_VARIATION_PASSWORD; filters = arrayOf(android.text.InputFilter.LengthFilter(6)) })
        }
        val box = LinearLayout(ctx).apply { orientation = LinearLayout.VERTICAL; setPadding(ctx.dp(24), ctx.dp(8), ctx.dp(24), 0) }
        val old = field("PIN lama"); val n1 = field("PIN baru (6 angka)"); val n2 = field("Ulangi PIN baru")
        if (has) box.addView(old); box.addView(n1); box.addView(n2)
        box.addView(TextView(ctx).apply { text = "Simpan PIN ini. Jika HP hilang, kamu bisa masuk lagi dengan ID akun dan PIN lewat Pulihkan akun. Semua perangkat lama akan dikeluarkan saat pemulihan."; textSize = 12.5f; setTextColor(ctx.getColor(R.color.ck_text2)); setPadding(ctx.dp(4), ctx.dp(12), ctx.dp(4), 0) })
        fun txt(t: com.google.android.material.textfield.TextInputLayout) = t.editText?.text?.toString().orEmpty()
        val b = MaterialAlertDialogBuilder(ctx).setTitle(if (has) "Ubah PIN pemulihan" else "Atur PIN pemulihan").setView(box).setNegativeButton("Batal", null)
            .setPositiveButton("Simpan", null)
        if (has) b.setNeutralButton("Hapus PIN", null)
        val dlg = b.create(); dlg.show()
        dlg.getButton(android.app.AlertDialog.BUTTON_POSITIVE).setOnClickListener {
            val p1 = txt(n1); val p2 = txt(n2)
            when {
                has && txt(old).length != 6 -> old.error = "6 angka"
                p1.length != 6 -> n1.error = "PIN harus 6 angka"
                p1 != p2 -> n2.error = "PIN tidak sama"
                else -> { Net.pinSet(p1, if (has) txt(old) else null); dlg.dismiss() }
            }
        }
        if (has) dlg.getButton(android.app.AlertDialog.BUTTON_NEUTRAL).setOnClickListener {
            if (txt(old).length != 6) old.error = "Isi PIN lama" else { Net.pinRemove(txt(old)); dlg.dismiss() }
        }
    }

    private fun connInfo() {
        val onl = Repo.online.value.mapNotNull { Repo.contact(it)?.name }.joinToString(", ").ifEmpty { "(belum ada)" }
        MaterialAlertDialogBuilder(requireContext()).setTitle("Info koneksi")
            .setMessage("Status: ${Net.statusText.value}\nID tamu: ${Prefs.myId}\nPengguna online: $onl\n\nPesan disimpan di database server dan di perangkat ini. Pesan ke kontak offline dikirim otomatis saat tersambung.")
            .setPositiveButton("OK", null).show()
    }

    override fun onDestroyView() { super.onDestroyView(); _b = null }
}
