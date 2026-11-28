'use strict';

// Actions that can cause unsolicited outreach or mutate/execute server code.
const RESTRICTED_COMMANDS = new Set([
  'jpm', 'broadcast', 'push', 'jpmtag', 'jpmht', 'jpmh', 'jpmhidetag',
  'jpmstatus', 'jpmpilih', 'outpilih', 'autojpm', 'autojpmtag',
  'sendtesti', 'testi', 'sendtoall', 'statusall', 'pushkontak', 'pushkontak2',
  'sendkontak', 'swch', 'swgc', 'swmusik', 'swgcmusik', 'autoswgc',
  'stoppush', 'setdelaypushkontak', 'setdelayjpm', 'setdelayjpmtag', 'setdelaypushkontak',
  'backup', 'addowner', 'delowner', 'listowner', 'addcase', 'delcase', 'getcase', 'savecase',
  'autojpm', 'addjpm', 'listjpm', 'deljpm', 'runjpm', 'startjpm', 'stopjpm',
  'newsletterstatus', 'spamngl',
  // Arbitrary code execution and remote plugin installation.
  'exec', 'eval', 'shell', 'terminal', 'runjs', '>', '=>', '$',
  'addplugins', 'addplugin', 'addp', 'addplug', 'delplugins', 'delplugin', 'addcase', 'delcase', 'getcase', 'savecase',
  'getplugins', 'getplugin', 'getp', 'gp', 'installdeps', 'installytdlp',
  'installffmpeg', 'updatedeps', 'installscript', 'npm', 'saveplugins',
  'saveplugin', 'sp', 'svp', 'installplugin', 'updateplugin',
  // View-once bypass / recovery.
  'rvo', 'rvo2', 'rvolast', 'rvoa',
  // Gambling / wagering.
  'slot', 'slotmachine', 'gameslot', 'casino', 'bet', 'betting', 'togel', 'roulette'
]);

// Features whose underlying identifiers and permissions are WhatsApp-specific,
// or require RKA group/channel APIs that are not exposed to Bot API yet.
const NATIVE_UNSUPPORTED_COMMANDS = new Set([
  // Group administration, membership and group-only helpers.
  'group', 'groupsetting', 'groupfitur', 'groupadd', 'addmember', 'kick', 'listgrup', 'listgrub', 'autojoin', 'cekjoin', 'stopjoin',
  'promote', 'demote', 'tagall', 'hidetag', 'ht', 'h', 'linkgroup', 'linkgc',
  'revoke', 'setgrouppp', 'setnamegc', 'setdescgc', 'leavegc', 'join',
  'warn', 'addwarn', 'unwarn', 'cekwarn', 'mywarn', 'listwarn', 'resetwarn', 'setmaxwarn',
  'whisper', 'absen', 'topabsen', 'bisik', 'bisikreply', 'secretreply', 'hiddenreply',
  'joinreq', 'listreq', 'accreq', 'tolakreq', 'mutegc', 'unmutegc', 'bangc', 'unbangc', 'listbangc',
  // WhatsApp identity, contact and channel semantics.
  'jadibot', 'newsletter', 'newsletterstatus', 'rch', 'idch', 'playch', 'idch',
  'swch', 'swgc', 'swmusik', 'swgcmusik', 'status', 'setstatus',
  'block', 'blok', 'blokir', 'unblock', 'unblok', 'reseller', 'addreseller', 'delreseller',
  'addsaldoreseller', 'listreseller', 'cekreseller', 'cekwa', 'cekotp', 'gachanokos',
  'releasenokos', 'traffic', 'nokos', 'idgc',
  // WhatsApp companion/device and group invite mechanisms.
  'add', 'invite', 'groupinvite', 'subscribewa', 'linkwa', 'playch', 'idch', 'id', 'idgroup',
  'playchannel', 'idchannel', 'clearsession', 'clsesi', 'clearsesi', 'boost',
  'mafia', 'mafiajoin', 'mafiastart', 'mafiarole', 'mafiaaksi', 'mafiavote', 'mafiastatus', 'mafiaskip', 'mafiastop',
  'uno', 'unocreate', 'unobuat', 'unojoin', 'unostart', 'unoplay', 'unodraw', 'unopass', 'unohand', 'unoinfo', 'unoleave', 'unostop',
  'ludo', 'ludoking', 'game_ludo', 'catur', 'chess', 'gamecatur', 'gamechess',
  'othello', 'othelloterima', 'othellotolak', 'othellolangkah', 'undercover', 'undercoverjoin', 'undercoverstart', 'undercovervote',
  'tictactoe', 'ttt', 'tttplay', 'tttmove', 'tttresign', 'tttsurrender', 'tttclean', 'tttcleanup', 'ulartangga', 'ulartanggajoin', 'ulartanggastart', 'ulartanggaroll', 'ulartanggaboard', 'ulartanggastop',
  // Host/process controls are not available as chat commands.
  'restart', 'setrestart', 'shutdown', 'stopbot', 'startbot', 'delete', 'del'
]);

function isRestrictedCommand(command) {
  return RESTRICTED_COMMANDS.has(String(command || '').trim().toLowerCase());
}

function isRestrictedMessage(command, text) {
  if (isRestrictedCommand(command)) return true;
  const body = String(text || '').trim();
  return /^(?:=>|>|\$)\s*\S/.test(body);
}

function getUnsupportedReason(command) {
  const key = String(command || '').trim().toLowerCase();
  if (!NATIVE_UNSUPPORTED_COMMANDS.has(key)) return '';
  if (['group','groupsetting','groupfitur','groupadd','addmember','kick','promote','demote','tagall','hidetag','ht','h','linkgroup','linkgc','revoke','setgrouppp','setnamegc','setdescgc','leavegc','join','listgrup','listgrub','autojoin','cekjoin','stopjoin','warn','whisper','absen','bisik','joinreq','mutegc'].includes(key)) {
    return 'Fitur ini membutuhkan Bot API grup R,K,A CHAT. Runtime Bot API saat ini hanya menerima pesan pribadi.';
  }
  if (['block','unblock','reseller','cekwa','cekotp','gachanokos','releasenokos','traffic','nokos','idgc','add','invite','groupinvite','subscribewa','linkwa'].includes(key)) {
    return 'Fitur ini masih memakai nomor/JID atau mekanisme akun platform lama dan belum memiliki padanan native R,K,A CHAT.';
  }
  return 'Fitur ini belum mempunyai endpoint native R,K,A CHAT yang setara.';
}

module.exports = { RESTRICTED_COMMANDS, NATIVE_UNSUPPORTED_COMMANDS, isRestrictedCommand, isRestrictedMessage, getUnsupportedReason };
