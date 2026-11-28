/**
 * © Kureza MD — Hitoshi MD V1
 * Created by Kureza
 */

/**

 SC BOT : HITOSHI MD V1
 VERSION : 1.3

**/

const fs = require('fs');
const chalk = require('chalk');
const { version } = require("./package.json");

// Native R,K,A CHAT bot settings. No WhatsApp number, JID, or pairing state is used.
global.owner = String(process.env.RKA_OWNER_USER_ID || global.owner || '');
global.versi = version;
global.namaOwner = process.env.BOT_OWNER_NAME || 'Owner R,K,A CHAT';
global.packname = process.env.BOT_PACKNAME || 'R,K,A × HAWIYA';
global.botname = process.env.BOT_NAME || 'HAWIYA RKA';
global.botname2 = global.botname;
global.uiMode = 'rich';
global.linkOwner = process.env.RKA_OWNER_PROFILE_URL || ''; // optional RKA profile URL; never infer from a user ID
global.linkGrup = process.env.RKA_GROUP_URL || '';
global.linkSaluran = process.env.RKA_CHANNEL_URL || '';
global.idSaluran = '';
global.namaSaluran = '';
global.idgc = '';
global.custompairing = '';
global.pairing_code = false;
global.tempatDB = 'runtime-state.json';

// Optional non-RKA integrations stay disabled unless explicitly configured.
global.telegramToken = process.env.TELEGRAM_BOT_TOKEN || '';
global.telegramChatId = process.env.TELEGRAM_CHAT_ID || '';

// Settings API
global.swchConfig = { enabled: false }; // WhatsApp channel status has no native RKA equivalent.
global.apiClutch = process.env.API_CLUTCH_URL || "";
global.Apikeyclutch = process.env.API_CLUTCH_KEY || "";
global.apidiezy = process.env.API_DIEZY_URL || "";
global.apikeydiezy = process.env.API_DIEZY_KEY || "";
global.jakyKey = process.env.API_JAKY_KEY || "";

// API Kureza Tools (fitur .rch) — ambil key di https://kurezatools.my.id
global.kurezaKey = ""; // tidak dipakai lagi oleh .rch (sekarang pakai scraper, tanpa key)

// API Termai — dipakai fitur AI gambar/filter/suara/chat (.gpt3 .deepseek .bard .elevenlabs .songai .autoai dll)
// Ambil key di https://termai.cc (atau env TERMAI_KEY). Fitur AI lain (claude, gpt4, blackbox, googleans, qwerty, hitoshi) tidak butuh key ini.
global.termai = { url: process.env.TERMAI_URL || "https://api.termai.cc", key: process.env.TERMAI_KEY || "" };

// Fitur .play2 — sumber audio cadangan (opsional). Urutan: savetube -> yt-dlp (otomatis) -> API ini
// Contoh: global.playFallbackApi = "https://host/api/ytmp3?apikey=KEY&url={url}"
global.playFallbackApi = "";
// global.play2PayloadMB = 1.2; // batas ukuran audio di kartu .play2 (MB). Besar = kualitas naik, tapi kartu bisa gagal terkirim
// global.ytdlpPath = "/path/ke/yt-dlp"; // opsional, kalau yt-dlp sudah terpasang di tempat lain

// Settings Image Url
global.image = {
	menu: "https://files.catbox.moe/jsb28n.jpg",
	menuv3: "https://files.catbox.moe/jsb28n.jpg",
	reply: "https://files.catbox.moe/uhhobg.png",
	qris: process.env.PAYMENT_QRIS_URL || ""
};

// Settings Payment
global.payment = {
	qris: process.env.PAYMENT_QRIS_URL || "",
	dana: process.env.PAYMENT_DANA_NUMBER || "",
	gopay: process.env.PAYMENT_GOPAY_NUMBER || "",
	an: process.env.PAYMENT_ACCOUNT_NAME || ""
};

// Message Command
global.mess = {
	owner: `\`⌜ Access Denied ⌟\`\n> ◦ Status : *Gagal*\n> ◦ Info : *Fitur khusus Owner Bot*`,
	admin: `\`⌜ Access Denied ⌟\`\n> ◦ Status : *Gagal*\n> ◦ Info : *Fitur khusus Admin Grup*`,
	botAdmin: `\`⌜ Access Denied ⌟\`\n> ◦ Status : *Gagal*\n> ◦ Info : *Bot harus menjadi Admin Grup*`,
	group: `\`⌜ Access Denied ⌟\`\n> ◦ Status : *Gagal*\n> ◦ Info : *Fitur khusus di dalam Grup*`,
	wait: `\`⌜ Processing ⌟\`\n> ◦ Status : *Mohon tunggu...*\n> ◦ Info : *Permintaan sedang diproses*`,
	error: `\`⌜ Error ⌟\`\n> ◦ Status : *Gagal*\n> ◦ Info : *Terjadi kesalahan sistem*`,
	done: `\`⌜ Success ⌟\`\n> ◦ Status : *Berhasil*\n> ◦ Info : *Proses selesai dengan sukses*`,
	prem: `\`⌜ Access Denied ⌟\`\n> ◦ Status : *Gagal*\n> ◦ Info : *Fitur ini khusus Pengguna Premium (VIP)*`,
	limit: `\`⌜ Limit Habis ⌟\`\n> ◦ Status : *Limit Harian Habis*\n> ◦ Info : *Kamu telah mencapai batas penggunaan hari ini. Limit di-reset jam 00:00 WIB.*\n> ◦ Tips : *Ketik claim untuk klaim +5 bonus limit harian gratis.*`
};

let file = require.resolve(__filename);
fs.watchFile(file, () => {
	fs.unwatchFile(file);
	console.log(chalk.redBright(`Update ${__filename}`));
	delete require.cache[file];
	require(file);
});
