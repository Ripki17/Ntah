package id.my.rkadesign.rkachat

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.view.View
import android.widget.LinearLayout

/** Panduan cara pakai: setiap fitur membuka bagian yang sesuai di halaman web /panduan. */
object Guide {
    data class Topic(val anchor: String, val icon: Int, val title: String, val sub: String)

    val topics = listOf(
        Topic("mulai", R.drawable.ic_chat, "Mulai memakai R,K,A CHAT", "Akun tamu, tambah teman, PIN pemulihan"),
        Topic("obrolan", R.drawable.ic_send, "Obrolan dan media", "Kirim pesan, foto, suara, sekali lihat, kelola pesan"),
        Topic("grup", R.drawable.ic_group, "Grup", "Buat grup, peran, dan kelola anggota"),
        Topic("panggilan", R.drawable.ic_call, "Panggilan suara dan video", "Memanggil, berdering, dan kontrol panggilan"),
        Topic("status", R.drawable.ic_status, "Status", "Bagikan status, penonton, suka, dan balasan"),
        Topic("saluran", R.drawable.ic_bell, "Saluran", "Ikuti, buat, poling, sematan, statistik, jadwal"),
        Topic("ai", R.drawable.ic_sparkle, "Asisten AI", "Ringkas, terjemah, saran balasan, perbaiki tulisan"),
        Topic("terjadwal", R.drawable.ic_event, "Pesan terjadwal dan pengingat", "Kirim nanti dan diingatkan tepat waktu"),
        Topic("poling", R.drawable.ic_poll, "Poling dan daftar tugas", "Voting dan tugas bersama di grup"),
        Topic("privasi", R.drawable.ic_shield, "Privasi dan keamanan", "Kunci aplikasi, obrolan terkunci, pesan hilang"),
        Topic("toko", R.drawable.ic_store, "Toko", "Jualan lewat obrolan: katalog, pesanan, balasan cepat"),
        Topic("web", R.drawable.ic_devices, "R,K,A CHAT Web dan perangkat tertaut", "Pakai R,K,A CHAT di komputer lewat QR"),
        Topic("bot-pakai", R.drawable.ic_bot, "Memakai bot", "Cari bot, tombol, dan daftar menu"),
        Topic("bot-buat", R.drawable.ic_bot, "Membuat bot (tutorial lengkap)", "Dari token sampai bot menjawab"),
        Topic("bot-server", R.drawable.ic_bot, "Bot di server sendiri", "pm2, systemd, Docker: hidup 24 jam"),
        Topic("bot-fitur", R.drawable.ic_bot, "Tombol, daftar, dan poling di bot", "Contoh kode siap salin"),
        Topic("pembaruan", R.drawable.ic_download, "Pembaruan aplikasi", "Mengunduh dan memasang versi baru"),
        Topic("masalah", R.drawable.ic_info, "Masalah umum", "Notifikasi, koneksi, PIN, dan bot tidak membalas"),
    )

    fun url(anchor: String? = null) = Net.webUrl("/panduan" + (anchor?.let { "#$it" } ?: ""))

    fun open(ctx: Context, anchor: String? = null) {
        try { ctx.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url(anchor))).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) } catch (_: Exception) { ctx.toast("Tidak ada browser untuk membuka panduan") }
    }

    /** Baris "Cara pakai" kecil yang dipasang di layar fitur. */
    fun row(ctx: Context, anchor: String, title: String = "Cara pakai"): View =
        UiKit.row(ctx, R.drawable.ic_info, title, "Buka panduan lengkap di web", trailing = UiKit.chevron(ctx)) { open(ctx, anchor) }
}

/** Layar Panduan: daftar fitur; ketuk salah satu untuk membuka cara pakainya di web. */
class GuideActivity : PageActivity() {
    override fun pageTitle() = "Panduan"

    override fun build(box: LinearLayout) {
        box.addView(UiKit.row(this, R.drawable.ic_link, "Buka panduan lengkap", "Semua fitur dan tutorial di satu halaman web", trailing = UiKit.chevron(this)) { Guide.open(this) })
        box.addView(UiKit.section(this, "Pilih fitur"))
        for (t in Guide.topics) box.addView(UiKit.row(this, t.icon, t.title, t.sub, trailing = UiKit.chevron(this)) { Guide.open(this, t.anchor) })
        box.addView(UiKit.body(this, "Panduan dibuka di browser, jadi selalu yang terbaru. Butuh bantuan lain? kunjungi website resmi R,K,A CHAT", 13f).apply { setPadding(dp(4), dp(14), dp(4), 0) })
    }
}
