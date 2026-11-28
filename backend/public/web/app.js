'use strict';
(() => {
  const $ = (s) => document.querySelector(s);
  const authView = $('#authView'), appView = $('#appView'), authMessage = $('#authMessage');
  const state = { token: localStorage.getItem('rka.web.token') || '', me: null, conversations: [], active: null, messages: [], socket: null, mediaUrls: new Map(), linkPreviewCache: new Map(), pendingFile: null, pendingFiles: [], draftTimer: null, draftConversationId: null, threadRoot: null, pairSocket: null, locationWatchId: null, liveLocationId: null, liveConversationId: null, lastLocationSentAt: 0, call: null, groupRoom: null, groupCallId: null, groupCallMeta: null, groupCallType: null, groupCallCanPublish: false, botMarketInline: false, workspaces: [], activeWorkspace: null, activeWorkspaceChannel: null, workspaceMessages: [], presence: new Map(), starredMessageIds: new Set(), chatFolders: [], activeFolder: 'all', chatFilter: 'all', messageQuery: '', replyTo: null, typingStopTimer: null, typingResetTimer: null };
  const API = '/api';
  const CLIENT_VERSION_CODE = 395;
  const escapeHtml = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const svgIcon = (name, size = 16) => {
    const paths = {
      phone:'<path d="M7 3H4a1 1 0 0 0-1 1c0 9.4 7.6 17 17 17a1 1 0 0 0 1-1v-3l-5-2-2 3a14 14 0 0 1-5-5l3-2-2-5Z"/>',
      video:'<rect x="3" y="6" width="13" height="12" rx="2"/><path d="m16 10 5-3v10l-5-3"/>',
      mic:'<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 17v5M8 22h8"/>',
      voice:'<path d="M4 10v4M8 6v12M12 3v18M16 7v10M20 10v4"/>',
      forum:'<path d="M4 4h16v12H9l-5 4zM8 8h8M8 12h5"/>',
      announcement:'<path d="M3 10v4h4l10 5V5L7 10H3Z"/><path d="m7 14 2 6h4l-2-5M20 9v6"/>',
      hash:'<path d="M5 9h14M4 15h14M10 4 8 20M16 4l-2 16"/>',
      group:'<circle cx="9" cy="8" r="3"/><path d="M3 20v-1a6 6 0 0 1 12 0v1M16 5a3 3 0 0 1 0 6M18 14a5 5 0 0 1 3 5v1"/>',
      search:'<circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 5 5"/>',
      palette:'<path d="M12 3a9 9 0 1 0 0 18h1.2a2.3 2.3 0 0 0 1.7-3.8 1.8 1.8 0 0 1 1.4-3h1.2A3.5 3.5 0 0 0 21 10.7C21 6.4 17 3 12 3Z"/><path d="M7.5 10h.01M10 7.5h.01M14 7.5h.01M16.5 10h.01"/>',
      flag:'<path d="M5 21V4m0 0c5-3 9 3 14 0v10c-5 3-9-3-14 0"/>',
      back:'<path d="m15 18-6-6 6-6M9 12h12"/>',
      reply:'<path d="m9 17-6-5 6-5v3h5a7 7 0 0 1 7 7v1a7 7 0 0 0-7-6H9z"/>',
      smile:'<circle cx="12" cy="12" r="9"/><path d="M8 14s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01"/>',
      sticker:'<path d="M4 4h16v10l-6 6H4z"/><path d="M14 20v-6h6"/>',
      star:'<path d="m12 3 2.7 5.5 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9Z"/>',
      heart:'<path d="M20.8 8.8c0 4.2-8.8 10.2-8.8 10.2S3.2 13 3.2 8.8A4.8 4.8 0 0 1 12 6.1a4.8 4.8 0 0 1 8.8 2.7Z"/>',
      contact:'<circle cx="9" cy="8" r="3"/><path d="M3 20v-1a6 6 0 0 1 12 0v1M17 8h4M19 6v4"/>',
      list:'<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 9h8M8 13h8M8 17h5"/>',
      pin:'<path d="m16 3 5 5-4 1-3 5-2-2-5 5-1-1 5-5-2-2 5-3zM5 19l-2 2"/>',
      forward:'<path d="m14 5 7 7-7 7v-4H4v-6h10z"/>',
      inbox:'<path d="M4 5h16v14H4z"/><path d="M4 13h4l2 3h4l2-3h4"/>',
      more:'<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
      info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7h.01"/>',
      album:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="m3 15 5-5 4 4 3-3 6 6M8 9h.01"/>',
      history:'<path d="M3 12a9 9 0 1 0 2.6-6.4L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>',
      edit:'<path d="m4 16.5-.8 4.3 4.3-.8L20 7.5 16.5 4zM14.5 6l3.5 3.5"/>',
      delete:'<path d="M4 7h16M10 11v6M14 11v6M6 7l1 14h10l1-14M9 7V4h6v3"/>',
      transcript:'<path d="M4 5h16M4 9h12M4 13h16M4 17h10"/>',
      close:'<path d="m6 6 12 12M18 6 6 18"/>',
      check:'<path d="m5 12 4 4L19 6"/>',
      calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4M17 3v4M3 10h18"/>',
      map:'<path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
      document:'<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h8"/>',
      thread:'<path d="M4 4h16v12H9l-5 4zM8 8h8M8 12h5"/>',
      text:'<path d="M4 6h16M12 6v13M8 19h8"/>',
      refresh:'<path d="M20 7v5h-5M4 17v-5h5"/><path d="M5.5 9A7 7 0 0 1 18 6l2 1M4 17l2 1a7 7 0 0 0 12.5-3"/>',
      thumbsup:'<path d="M7 10v11H3V10h4ZM7 10l5-7a2 2 0 0 1 2 2l-1 5h6a2 2 0 0 1 2 2l-2 7a2 2 0 0 1-2 2H7"/>'
    };
    return `<svg class="icon" width="${size}" height="${size}" style="width:${size}px;height:${size}px" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${paths[name] || paths.info}</svg>`;
  };

  const linkify = (value) => {
    const escaped = escapeHtml(value).replace(/(https?:\/\/[^\s<]+)/gi, (url) => { const trimmed = url.replace(/[),.!?;:]+$/, ''); let href = ''; try { const parsed = new URL(trimmed); if (['https:', 'http:'].includes(parsed.protocol) && !parsed.username && !parsed.password) href = parsed.toString(); } catch (_) {} return href ? `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(trimmed)}</a>${url.slice(trimmed.length)}` : url; });
    return escaped.split(/(<a\b[^>]*>.*?<\/a>)/gi).map((part) => {
      if (/^<a\b/i.test(part)) return part;
      return part
        .replace(/\b([A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,})\b/gi, (email) => `<a href="mailto:${email}" class="smart-action-email">${email}</a>`)
        .replace(/(?<![\w@])((?:\+\d{1,3}[\s().-]?)?(?:\d[\s().-]?){7,14}\d)(?!\w)/g, (raw) => { const digits = raw.replace(/\D/g, ''); return digits.length >= 8 && digits.length <= 15 ? `<a href="tel:${digits}" class="smart-action-phone">${raw}</a>` : raw; });
    }).join('');
  };
  // Rich text is the default presentation for ordinary text messages too.
  // All formatting is escaped before markup is emitted; links are restricted by linkify().
  const richInline = (value) => {
    const source = String(value ?? '');
    const token = /(\*\*[^*\n]+\*\*|~~[^~\n]+~~|`[^`\n]+`|(?<!\*)\*[^*\n]+\*(?!\*)|https?:\/\/[^\s]+|(?<![\w])@[A-Za-z0-9_.-]{3,100})/g;
    let output = '', cursor = 0, match;
    while ((match = token.exec(source))) {
      output += linkify(source.slice(cursor, match.index));
      const raw = match[0];
      if (raw.startsWith('**')) output += `<strong>${escapeHtml(raw.slice(2, -2))}</strong>`;
      else if (raw.startsWith('~~')) output += `<del>${escapeHtml(raw.slice(2, -2))}</del>`;
      else if (raw.startsWith('`')) output += `<code>${escapeHtml(raw.slice(1, -1))}</code>`;
      else if (raw.startsWith('*')) output += `<em>${escapeHtml(raw.slice(1, -1))}</em>`;
      else if (raw.startsWith('@')) output += `<button type="button" class="rich-mention" data-mention="${escapeHtml(raw.slice(1))}">${escapeHtml(raw)}</button>`;
      else output += linkify(raw);
      cursor = match.index + raw.length;
    }
    output += linkify(source.slice(cursor));
    return output;
  };
  const richTextBlocks = (value) => {
    const lines = String(value ?? '').replace(/\r\n?/g, '\n').split('\n');
    const blocks = []; let list = [];
    const flushList = () => { if (list.length) { blocks.push(`<ul class="rich-text-list">${list.map(item => `<li>${richInline(item)}</li>`).join('')}</ul>`); list = []; } };
    for (const line of lines) {
      if (!line.trim()) { flushList(); continue; }
      if (/^\s*[-•]\s+/.test(line)) { list.push(line.replace(/^\s*[-•]\s+/, '')); continue; }
      flushList();
      if (/^>\s?/.test(line)) blocks.push(`<blockquote class="rich-text-quote">${richInline(line.replace(/^>\s?/, ''))}</blockquote>`);
      else if (/^#{1,3}\s+/.test(line)) { const level = Math.min(3, (line.match(/^#+/) || ['#'])[0].length); blocks.push(`<h${level + 2} class="rich-text-heading">${richInline(line.replace(/^#{1,3}\s+/, ''))}</h${level + 2}>`); }
      else blocks.push(`<p>${richInline(line)}</p>`);
    }
    flushList();
    return blocks.join('');
  };
  const messageKindLabel = (kind, message = {}) => {
    if (message.encryption) return 'SECURE MESSAGE';
    if (message.deletedForEveryone) return 'MESSAGE REMOVED';
    if (message.viewOnceAvailable || message.viewOnce) return 'VIEW ONCE';
    const labels = { text: 'MESSAGE', rich_text: 'RICH TEXT', image: 'PHOTO', video: 'VIDEO', ptv: 'VIDEO NOTE', audio: 'VOICE', audio_stream: 'AUDIO', document: 'DOCUMENT', file: 'FILE', sticker: 'STICKER', gif_media: 'GIF', album: 'MEDIA ALBUM', file_bundle: 'FILE BUNDLE', poll: 'POLL', event: 'EVENT', form: 'FORM', quiz: 'QUIZ', survey: 'SURVEY', task: 'TASK', checklist: 'CHECKLIST', rich_card: 'RICH CARD', carousel: 'CAROUSEL', interactive: 'INTERACTIVE', order: 'ORDER', location: 'LOCATION', live_location: 'LIVE LOCATION', story_reply: 'STORY REPLY', channel_post: 'CHANNEL POST', group_announcement: 'ANNOUNCEMENT', community_event: 'COMMUNITY EVENT', contact: 'CONTACT', contacts: 'CONTACTS' };
    return labels[kind] || String(kind || 'MESSAGE').replaceAll('_', ' ').toUpperCase();
  };
  const initials = (name) => String(name || '?').trim().split(/\s+/).slice(0,2).map(x => x[0] || '').join('').toUpperCase();
  const toast = (message) => { const el = $('#toast'); el.textContent = message; el.classList.add('show'); setTimeout(() => el.classList.remove('show'), 2600); };
  const showAuthMessage = (message, error = false) => { authMessage.textContent = message || ''; authMessage.style.color = error ? '#ff9aa2' : ''; };
  async function api(path, options = {}) {
    const headers = { 'X-RKA-Client-Version': String(CLIENT_VERSION_CODE), ...(options.headers || {}) };
    if (state.token && !headers.Authorization) headers.Authorization = `Bearer ${state.token}`;
    if (options.body && !(options.body instanceof Blob) && !(options.body instanceof ArrayBuffer) && typeof options.body !== 'string') {
      headers['Content-Type'] = 'application/json'; options.body = JSON.stringify(options.body);
    }
    const response = await fetch(`${API}${path}`, { ...options, headers, credentials: 'same-origin' });
    const type = response.headers.get('content-type') || '';
    const data = type.includes('application/json') ? await response.json().catch(() => ({})) : await response.text();
    if (!response.ok) throw new Error(data?.error || `Permintaan gagal (${response.status})`);
    return data;
  }
  function setToken(token) { if (state.token !== (token || '')) clearMediaUrlCache(); state.token = token || ''; if (token) localStorage.setItem('rka.web.token', token); else localStorage.removeItem('rka.web.token'); }
  async function getMediaUrl(mediaId) {
    if (!mediaId) return null;
    const cached = state.mediaUrls.get(mediaId); if (cached) return cached;
    const response = await fetch(`${API}/media/${encodeURIComponent(mediaId)}`, { headers: state.token ? { Authorization: `Bearer ${state.token}` } : {}, credentials: 'same-origin' });
    if (!response.ok) throw new Error(response.status === 403 ? 'Akses media tidak diizinkan.' : 'Media tidak tersedia.');
    const blob = await response.blob(); const url = URL.createObjectURL(blob); state.mediaUrls.set(mediaId, url); return url;
  }
  function clearMediaUrlCache() { for (const url of state.mediaUrls.values()) URL.revokeObjectURL(url); state.mediaUrls.clear(); }
  function switchAuth(mode) {
    document.querySelectorAll('.tab').forEach(x => x.classList.toggle('active', x.dataset.auth === mode));
    $('#loginForm').classList.toggle('hidden', mode !== 'login');
    $('#registerForm').classList.toggle('hidden', mode !== 'register');
    $('#recoverForm').classList.toggle('hidden', mode !== 'recover');
    $('#qrPanel').classList.toggle('hidden', mode !== 'qr');
    showAuthMessage('');
    if (mode !== 'qr') stopQrPairing(false);
  }
  document.querySelectorAll('.tab').forEach(x => x.addEventListener('click', () => switchAuth(x.dataset.auth)));

  function stopQrPairing(showStatus = true) {
    if (state.pairSocket) { try { state.pairSocket.close(1000, 'cancelled'); } catch (_) {} state.pairSocket = null; }
    if (showStatus && $('#pairStatus')) $('#pairStatus').textContent = 'Pairing dibatalkan.';
  }
  async function startQrPairing() {
    stopQrPairing(false);
    $('#pairQr').classList.add('hidden'); $('#pairQr').removeAttribute('src'); $('#pairCode').textContent = '';
    $('#pairStatus').textContent = 'Menghubungkan ke server…';
    const scheme = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${scheme}//${location.host}/native`); state.pairSocket = ws;
    const did = `web_${crypto.randomUUID().replaceAll('-', '')}`;
    ws.addEventListener('open', () => ws.send(JSON.stringify({ t: 'link_request', did, name: `Browser ${navigator.platform || 'Web'}` })));
    ws.addEventListener('message', async (event) => {
      let data; try { data = JSON.parse(event.data); } catch (_) { return; }
      if (data.t === 'link_code') {
        try {
          const r = await fetch('/api/link/qr', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: data.code }) });
          const image = await r.json(); if (!r.ok) throw new Error(image.error || 'QR gagal dibuat.');
          $('#pairQr').src = image.dataUrl; $('#pairQr').classList.remove('hidden'); $('#pairCode').textContent = `Kode manual: ${data.code}`;
          $('#pairStatus').textContent = 'Buka Perangkat Tertaut di Android → Tautkan perangkat baru → pindai QR ini.';
          setTimeout(() => { if (state.pairSocket === ws && ws.readyState === WebSocket.OPEN) { stopQrPairing(false); $('#pairStatus').textContent = 'QR kedaluwarsa. Buat QR baru untuk melanjutkan.'; } }, Math.max(1000, Number(data.exp || Date.now()+120000)-Date.now()));
        } catch (error) { $('#pairStatus').textContent = error.message; stopQrPairing(false); }
      } else if (data.t === 'link_done') {
        $('#pairStatus').textContent = 'Perangkat disetujui. Menyiapkan sesi…';
        try {
          const result = await api('/auth/native-exchange', { method: 'POST', headers: { Authorization: `Bearer ${data.uid}:${data.token}:${data.did || did}` }, body: { deviceName: `R,K,A CHAT Web · ${navigator.platform || 'Browser'}` } });
          stopQrPairing(false); setToken(result.token); await boot();
        } catch (error) { $('#pairStatus').textContent = `Pairing disetujui, tetapi sesi web gagal dibuat: ${error.message}. Coba login ulang.`; }
      } else if (data.t === 'err') { $('#pairStatus').textContent = data.error || 'Pairing gagal.'; }
    });
    ws.addEventListener('error', () => { $('#pairStatus').textContent = 'Koneksi pairing gagal. Pastikan HTTPS/WSS dan endpoint /native aktif.'; });
    ws.addEventListener('close', () => { if (state.pairSocket === ws) state.pairSocket = null; });
  }
  $('#startQrPairing').addEventListener('click', startQrPairing);
  $('#cancelQrPairing').addEventListener('click', () => stopQrPairing(true));

  $('#loginForm').addEventListener('submit', async (e) => {
    e.preventDefault(); const f = new FormData(e.currentTarget); showAuthMessage('Memeriksa akun…');
    try { const r = await api('/auth/email/login', { method: 'POST', body: { email: f.get('email'), password: f.get('password') } }); setToken(r.token); await boot(); }
    catch (err) { showAuthMessage(err.message, true); }
  });
  $('#requestOtp').addEventListener('click', async () => {
    const f = new FormData($('#registerForm'));
    try { await api('/auth/email/register/request', { method: 'POST', body: { displayName: f.get('displayName'), username: f.get('username'), email: f.get('email'), password: f.get('password') } }); showAuthMessage('OTP dikirim. Periksa inbox dan folder spam.'); }
    catch (err) { showAuthMessage(err.message, true); }
  });
  $('#registerForm').addEventListener('submit', async (e) => {
    e.preventDefault(); const f = new FormData(e.currentTarget); showAuthMessage('Memverifikasi OTP…');
    try { const r = await api('/auth/email/register/verify', { method: 'POST', body: { email: f.get('email'), otp: f.get('otp') } }); setToken(r.token); await boot(); }
    catch (err) { showAuthMessage(err.message, true); }
  });
  $('#requestRecovery').addEventListener('click', async () => {
    const email = new FormData($('#recoverForm')).get('email');
    try { const r = await api('/auth/email/recovery/request', { method: 'POST', body: { email } }); showAuthMessage(r.message || 'Periksa email jika alamat terdaftar.'); }
    catch (err) { showAuthMessage(err.message, true); }
  });
  $('#recoverForm').addEventListener('submit', async (e) => {
    e.preventDefault(); const f = new FormData(e.currentTarget); showAuthMessage('Memproses pemulihan…');
    try { await api('/auth/email/recovery/complete', { method: 'POST', body: { email: f.get('email'), otp: f.get('otp'), newPassword: f.get('newPassword') } }); switchAuth('login'); $('#loginForm [name=email]').value = f.get('email'); showAuthMessage('Password diperbarui. Silakan login kembali.'); }
    catch (err) { showAuthMessage(err.message, true); }
  });

  async function boot() {
    if (!state.token) { authView.classList.remove('hidden'); appView.classList.add('hidden'); return; }
    try {
      const me = await api('/me'); state.me = me.user;
      await loadStarredIds();
      authView.classList.add('hidden'); appView.classList.remove('hidden');
      $('#profileOpen').textContent = initials(state.me.displayName);
      $('#profileOpen').title = `${state.me.displayName} · ${state.me.id}`;
      connectSocket(); await loadConversations();
      const match = location.hash.match(/^#\/join\/([A-Za-z0-9_-]+)$/);
      if (match) { try { const preview = await api(`/group-invites/${encodeURIComponent(match[1])}`); if (confirm(`Bergabung ke grup “${preview.group.name}”?`)) { await api(`/group-invites/${encodeURIComponent(match[1])}/join`, { method: 'POST', body: {} }); toast('Berhasil bergabung ke grup'); await loadConversations(); } } catch (e) { toast(e.message); } history.replaceState(null,'','/web/'); }
      const workspaceInvite = location.hash.match(/^#\/workspace\/([A-Za-z0-9_-]+)$/);
      if (workspaceInvite) { try { const joined = await api(`/workspace-invites/${encodeURIComponent(workspaceInvite[1])}/join`, { method: 'POST', body: {} }); toast(`Berhasil bergabung ke ${joined.workspace.name}`); } catch (e) { toast(e.message); } history.replaceState(null,'','/web/'); }
    } catch (e) { setToken(''); authView.classList.remove('hidden'); appView.classList.add('hidden'); showAuthMessage(`Sesi berakhir: ${e.message}`, true); }
  }
  async function loadStarredIds() {
    const result = await api('/starred');
    state.starredMessageIds = new Set((result.items || []).map(item => item.messageId).filter(Boolean));
  }

  function connectSocket() {
    if (state.socket) state.socket.disconnect();
    if (typeof window.io !== 'function') { $('#connectionText').textContent = 'Mode sinkronisasi'; return; }
    const socket = window.io({ auth: { token: state.token, clientVersionCode: CLIENT_VERSION_CODE }, transports: ['websocket','polling'] }); state.socket = socket;
    socket.on('workspace:message:new', (m) => { if (state.activeWorkspace?.id === m.workspaceId && state.activeWorkspaceChannel?.id === m.channelId) loadWorkspaceMessages().catch(() => {}); });
    socket.on('workspace:thread:new', (m) => { if (state.activeWorkspace?.id === m.workspaceId && state.activeWorkspaceChannel?.id === m.channelId) loadWorkspaceMessages().catch(() => {}); });
    socket.on('workspace:message:update', (m) => { if (state.activeWorkspace?.id === m.workspaceId && state.activeWorkspaceChannel?.id === m.channelId) loadWorkspaceMessages().catch(() => {}); });
    socket.on('workspace:message:delete', (m) => { if (state.activeWorkspace?.id === m.workspaceId && state.activeWorkspaceChannel?.id === m.channelId) loadWorkspaceMessages().catch(() => {}); });
    socket.on('connect', () => { $('#connectionText').textContent = 'Tersambung'; if (state.active) socket.emit('join', state.active.id); });
    socket.on('disconnect', () => $('#connectionText').textContent = 'Menghubungkan…');
    socket.on('connect_error', () => $('#connectionText').textContent = 'Koneksi terbatas');
    socket.on('presence', (event) => {
      if (!event?.userId) return;
      const previous = state.presence.get(event.userId) || {};
      state.presence.set(event.userId, { online: event.hiddenOnline ? previous.online : !!event.online, hiddenOnline: !!event.hiddenOnline, seen: event.hiddenSeen ? previous.seen : event.seen, hiddenSeen: !!event.hiddenSeen });
      if (state.active?.other?.id === event.userId) {
        const sub = $('#chatHead .head-copy small');
        if (sub && !sub.textContent.includes('mengetik')) sub.textContent = event.hiddenOnline ? 'Status online disembunyikan' : (event.online ? 'Online' : 'Offline');
      }
    });
    socket.on('message:pinned', (event) => { if (state.active && event?.conversationId === state.active.id) { state.active.pinnedMessageIds = event.pinnedMessageIds || []; loadMessages().catch(() => {}); } });
    socket.on('message:unpinned', (event) => { if (state.active && event?.conversationId === state.active.id) { state.active.pinnedMessageIds = event.pinnedMessageIds || []; loadMessages().catch(() => {}); } });
    socket.on('message:starred', (event) => {
      if (event?.by === state.me?.id && event.messageId) {
        if (event.starred) state.starredMessageIds.add(event.messageId);
        else state.starredMessageIds.delete(event.messageId);
      }
      if (state.active && (!event?.conversationId || event.conversationId === state.active.id)) loadMessages().catch(() => {});
    });
    socket.on('workspace:membership-request:new', (event) => { if (state.activeWorkspace?.id === event?.workspaceId && activeWorkspaceCan('manageMembers')) toast('Ada permintaan bergabung ke komunitas.'); });
    socket.on('workspace:membership', (event) => {
      if (!event?.workspaceId) return;
      if (event.status === 'approved') toast('Permintaan bergabung disetujui.');
      else if (event.status === 'rejected') toast('Permintaan bergabung ditolak.');
      else if (event.status === 'removed') { toast('Keanggotaan komunitas dicabut.'); if (state.activeWorkspace?.id === event.workspaceId) state.activeWorkspace = null; }
      loadWorkspaces().catch(() => {});
      if (event.status === 'removed' && state.activeWorkspace?.id !== event.workspaceId) renderWorkspaceChannels();
    });
    socket.on('workspace:member:removed', (event) => { if (state.activeWorkspace?.id === event?.workspaceId) openWorkspace(event.workspaceId); });
    socket.on('workspace:member:left', (event) => { if (state.activeWorkspace?.id === event?.workspaceId) openWorkspace(event.workspaceId); });
    socket.on('status:view', (event) => { if (storyDialog?.open && event?.statusId) loadStories().catch(() => {}); });
    socket.on('status:like', (event) => { if (storyDialog?.open && event?.statusId) loadStories().catch(() => {}); });
    socket.on('status:reply', () => toast('Ada balasan untuk statusmu.'));
    socket.on('message:new', (m) => { if (state.active && m.conversationId === state.active.id) { loadMessages().catch(() => {}); } loadConversations().catch(() => {}); });
    socket.on('message:hidden', (m) => { if (state.active && m.conversationId === state.active.id) loadMessages().catch(() => {}); });
    socket.on('message:updated', (m) => { if (state.active && m.conversationId === state.active.id) loadMessages().catch(() => {}); });
    socket.on('message:deleted', (m) => { if (state.active && m.conversationId === state.active.id) loadMessages().catch(() => {}); });
    socket.on('message:reactions', (m) => { if (state.active && m.conversationId === state.active.id) loadMessages().catch(() => {}); });
    socket.on('message:interaction', (m) => { if (state.active && m.conversationId === state.active.id) loadMessages().catch(() => {}); });
    socket.on('message:thread:reply', (event) => { if (state.threadRoot?.id === event?.rootMessageId) loadThread(event.rootMessageId).catch(() => {}); });
    socket.on('personal-inbox:updated', () => { if ($('#personalInboxDialog')?.open) loadPersonalInbox().catch(() => {}); });
    socket.on('messages:read', (m) => { if (state.active && m.conversationId === state.active.id) renderLoadedMessages().catch(() => {}); });
    socket.on('typing', (event) => {
      if (!state.active || event.conversationId !== state.active.id || event.userId === state.me?.id) return;
      const sub = $('#chatHead .head-copy small'); if (!sub) return;
      const base = state.active.type === 'group' ? `${state.active.members?.length || 0} anggota` : (state.active.other?.username ? '@' + state.active.other.username : 'Percakapan pribadi');
      if (event.typing) { sub.textContent = `${event.displayName || 'Pengguna'} sedang mengetik…`; clearTimeout(state.typingResetTimer); state.typingResetTimer = setTimeout(() => { if (sub.isConnected) sub.textContent = base; }, 2600); }
      else { clearTimeout(state.typingResetTimer); sub.textContent = base; }
    });
    socket.on('live-location:update', (m) => { if (state.active && m.conversationId === state.active.id) loadMessages().catch(() => {}); });
    socket.on('live-location:stop', (m) => { if (state.active && m.conversationId === state.active.id) loadMessages().catch(() => {}); });
    socket.on('call:invite', (incoming) => {
      if (!incoming?.id || incoming.initiatorId === state.me?.id) return;
      if (state.call) { api(`/calls/${encodeURIComponent(incoming.id)}/answer`, { method: 'POST', body: { accept: false } }).catch(() => {}); return; }
      const peer = incoming.caller?.displayName || 'Pengguna';
      state.call = { ...incoming, peerId: incoming.initiatorId, type: incoming.type === 'video' ? 'video' : 'audio', direction: 'incoming', pc: null, localStream: null, cameraTrack: null, screenStream: null, pendingIce: [], earlySignals: [], setupStarted: false };
      $('#callTitle').textContent = `${state.call.type === 'video' ? 'Video call' : 'Voice call'} masuk · ${peer}`;
      setCallStatus(`${peer} sedang menelepon.`); $('#remotePlaceholder').classList.remove('hidden');
      $('#remoteVideo').srcObject = null; $('#localVideo').srcObject = null;
      configureCallButtons({ incoming: true }); showCallDialog();
    });
    socket.on('call:state', (callState) => {
      const call = state.call; if (!call || callState?.id !== call.id) return;
      if (callState.state === 'accepted' && call.direction === 'outgoing') beginOutgoingCall().catch(err => toast(err.message));
      else if (callState.state === 'rejected') { setCallStatus('Panggilan ditolak.'); setTimeout(() => { if (state.call?.id === call.id) finishCall(false); }, 900); }
    });
    socket.on('call:signal', (envelope) => handleCallSignal(envelope));
    socket.on('call:ended', (event) => { if (state.call?.id === event?.callId) { setCallStatus('Panggilan berakhir.'); finishCall(false); } });
    socket.on('group-call:ended', (event) => { if (state.groupCallId && event?.callId === state.groupCallId) leaveGroupCall(false); });
  }
  function callDialogOpen() { return $('#callDialog').open; }
  function setCallStatus(message) { $('#callStatus').textContent = message; }
  function configureCallButtons({ incoming = false, active = false, video = false } = {}) {
    $('#callAccept').classList.toggle('hidden', !incoming);
    $('#callReject').classList.toggle('hidden', !incoming);
    $('#callEnd').classList.toggle('hidden', !active);
    $('#callMic').classList.toggle('hidden', !active);
    $('#callCamera').classList.toggle('hidden', !active || !video);
    $('#callShare').classList.toggle('hidden', !active || !video || !navigator.mediaDevices?.getDisplayMedia);
  }
  function showCallDialog() { if (!callDialogOpen()) $('#callDialog').showModal(); }
  function sendCallSignal(payload) {
    const call = state.call;
    if (!call?.id || !call.peerId) return Promise.resolve();
    if (state.socket?.connected) {
      state.socket.emit('call:signal', { callId: call.id, to: call.peerId, payload });
      return Promise.resolve();
    }
    return api(`/calls/${encodeURIComponent(call.id)}/signal`, { method: 'POST', body: { to: call.peerId, payload } });
  }
  async function flushIceCandidates(call) {
    if (!call.pc?.remoteDescription) return;
    const queued = call.pendingIce.splice(0);
    for (const candidate of queued) {
      try { await call.pc.addIceCandidate(candidate); } catch (error) { console.warn('ICE candidate skipped:', error); }
    }
  }
  async function ensureCallPeer(call) {
    if (call.pc) return call.pc;
    if (!navigator.mediaDevices?.getUserMedia || !window.RTCPeerConnection) throw new Error('Browser tidak mendukung WebRTC atau akses media. Gunakan browser modern melalui HTTPS.');
    const cfg = await api('/calls/ice');
    const pc = new RTCPeerConnection({ iceServers: cfg.iceServers || [] });
    call.pc = pc;
    pc.onicecandidate = (event) => { if (event.candidate) sendCallSignal({ type: 'ice', candidate: event.candidate.toJSON() }).catch(err => toast(err.message)); };
    pc.ontrack = (event) => {
      const stream = event.streams?.[0] || new MediaStream([event.track]);
      $('#remoteVideo').srcObject = stream;
      $('#remotePlaceholder').classList.add('hidden');
      $('#remoteVideo').play().catch(() => setCallStatus('Panggilan tersambung. Ketuk video untuk mengaktifkan audio jika browser memblokir autoplay.'));
      setCallStatus('Terhubung');
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') setCallStatus('Terhubung');
      else if (pc.connectionState === 'connecting') setCallStatus('Menghubungkan media…');
      else if (pc.connectionState === 'failed') setCallStatus('Koneksi media gagal. Periksa jaringan atau konfigurasi TURN.');
    };
    const media = await navigator.mediaDevices.getUserMedia({ audio: true, video: call.type === 'video' ? { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' } : false });
    call.localStream = media;
    call.cameraTrack = media.getVideoTracks()[0] || null;
    for (const track of media.getTracks()) pc.addTrack(track, media);
    $('#localVideo').srcObject = media;
    $('#localVideo').classList.toggle('audio-only', call.type !== 'video');
    configureCallButtons({ active: true, video: call.type === 'video' });
    $('#callMic').textContent = 'Matikan mic';
    $('#callCamera').textContent = 'Matikan kamera';
    const queued = call.earlySignals.splice(0);
    for (const signal of queued) await handleCallSignal(signal);
    return pc;
  }
  async function beginOutgoingCall() {
    const call = state.call; if (!call || call.setupStarted) return;
    call.setupStarted = true;
    try {
      setCallStatus('Meminta izin mikrofon/kamera…');
      const pc = await ensureCallPeer(call);
      const offer = await pc.createOffer(); await pc.setLocalDescription(offer);
      await sendCallSignal({ type: 'offer', description: pc.localDescription.toJSON() });
      setCallStatus('Memanggil. Menunggu jawaban…');
    } catch (error) { toast(error.message); await finishCall(true); }
  }
  async function handleCallSignal(envelope) {
    const call = state.call;
    if (!call || envelope.callId !== call.id) return;
    const payload = envelope.payload || {};
    if (!call.pc) { call.earlySignals.push(envelope); return; }
    const pc = call.pc;
    try {
      if (payload.type === 'offer') {
        await pc.setRemoteDescription(new RTCSessionDescription(payload.description));
        await flushIceCandidates(call);
        const answer = await pc.createAnswer(); await pc.setLocalDescription(answer);
        await sendCallSignal({ type: 'answer', description: pc.localDescription.toJSON() });
        setCallStatus('Menghubungkan media…');
      } else if (payload.type === 'answer') {
        await pc.setRemoteDescription(new RTCSessionDescription(payload.description));
        await flushIceCandidates(call);
        setCallStatus('Menghubungkan media…');
      } else if (payload.type === 'ice' && payload.candidate) {
        const candidate = new RTCIceCandidate(payload.candidate);
        if (pc.remoteDescription) await pc.addIceCandidate(candidate); else call.pendingIce.push(candidate);
      }
    } catch (error) { console.warn('WebRTC signaling error:', error); setCallStatus('Negosiasi koneksi gagal. Coba panggilan ulang.'); }
  }
  async function startWebCall(type) {
    if (!state.active || state.active.type !== 'direct') return toast('Panggilan browser saat ini hanya tersedia di chat pribadi.');
    if (state.call) return toast('Masih ada panggilan yang aktif.');
    const peerId = state.active.other?.id;
    if (!peerId) return toast('ID penerima tidak ditemukan.');
    try {
      const result = await api('/calls', { method: 'POST', body: { conversationId: state.active.id, type } });
      state.call = { ...result.call, peerId, type, direction: 'outgoing', pc: null, localStream: null, cameraTrack: null, screenStream: null, pendingIce: [], earlySignals: [], setupStarted: false };
      $('#callTitle').textContent = `${type === 'video' ? 'Video call' : 'Voice call'} · ${conversationName(state.active)}`;
      setCallStatus('Memanggil…'); $('#remotePlaceholder').classList.remove('hidden');
      $('#remoteVideo').srcObject = null; $('#localVideo').srcObject = null;
      configureCallButtons({ active: true, video: type === 'video' }); showCallDialog();
      // Resolve the narrow race where the recipient accepts before this HTTP response is handled.
      const latest = await api(`/calls/${encodeURIComponent(state.call.id)}`);
      if (state.call?.id === latest.call.id && latest.call.state === 'accepted') beginOutgoingCall();
      else if (state.call?.id === latest.call.id && latest.call.state === 'rejected') { setCallStatus('Panggilan ditolak.'); setTimeout(() => finishCall(false), 900); }
    } catch (error) { toast(error.message); }
  }
  async function acceptIncomingCall() {
    const call = state.call; if (!call || call.direction !== 'incoming') return;
    try {
      $('#callAccept').disabled = true; setCallStatus('Menerima panggilan…');
      await api(`/calls/${encodeURIComponent(call.id)}/answer`, { method: 'POST', body: { accept: true } });
      call.accepted = true; configureCallButtons({ active: true, video: call.type === 'video' });
      setCallStatus('Meminta izin mikrofon/kamera…'); await ensureCallPeer(call);
    } catch (error) { toast(error.message); await finishCall(true); }
    finally { $('#callAccept').disabled = false; }
  }
  async function rejectIncomingCall() {
    const call = state.call; if (!call) return;
    try { await api(`/calls/${encodeURIComponent(call.id)}/answer`, { method: 'POST', body: { accept: false } }); } catch (_) {}
    await finishCall(false);
  }
  async function finishCall(sendEnd = true) {
    const call = state.call; if (!call) { if (callDialogOpen()) $('#callDialog').close(); return; }
    state.call = null;
    if (sendEnd && call.id) { try { await api(`/calls/${encodeURIComponent(call.id)}/end`, { method: 'POST', body: {} }); } catch (_) {} }
    if (call.screenStream) call.screenStream.getTracks().forEach(track => track.stop());
    if (call.localStream) call.localStream.getTracks().forEach(track => track.stop());
    if (call.pc) { call.pc.ontrack = null; call.pc.onicecandidate = null; call.pc.close(); }
    $('#localVideo').srcObject = null; $('#remoteVideo').srcObject = null;
    $('#remotePlaceholder').classList.remove('hidden');
    if (callDialogOpen()) $('#callDialog').close();
    configureCallButtons();
  }
  async function toggleCallScreenShare() {
    const call = state.call; if (!call?.pc || call.type !== 'video') return;
    try {
      if (call.screenStream) {
        const track = call.screenStream.getVideoTracks()[0];
        if (track) track.stop();
        return;
      }
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      const screenTrack = stream.getVideoTracks()[0]; if (!screenTrack) return;
      const sender = call.pc.getSenders().find(x => x.track?.kind === 'video');
      if (!sender) { stream.getTracks().forEach(t => t.stop()); return toast('Track video tidak tersedia.'); }
      call.screenStream = stream; await sender.replaceTrack(screenTrack);
      $('#callShare').textContent = 'Hentikan share';
      screenTrack.onended = async () => {
        if (state.call !== call) return;
        try { await sender.replaceTrack(call.cameraTrack || null); } catch (_) {}
        call.screenStream = null; $('#callShare').textContent = 'Bagikan layar';
      };
    } catch (error) { if (error.name !== 'NotAllowedError') toast(`Screen sharing gagal: ${error.message}`); }
  }
  $('#callAccept').addEventListener('click', acceptIncomingCall);
  $('#callReject').addEventListener('click', rejectIncomingCall);
  $('#callEnd').addEventListener('click', () => finishCall(true));
  $('#callClose').addEventListener('click', () => state.call?.direction === 'incoming' && !state.call.accepted ? rejectIncomingCall() : finishCall(true));
  $('#callDialog').addEventListener('cancel', (event) => { event.preventDefault(); state.call?.direction === 'incoming' && !state.call.accepted ? rejectIncomingCall() : finishCall(true); });
  $('#callMic').addEventListener('click', () => { const track = state.call?.localStream?.getAudioTracks()[0]; if (!track) return; track.enabled = !track.enabled; $('#callMic').textContent = track.enabled ? 'Matikan mic' : 'Nyalakan mic'; });
  $('#callCamera').addEventListener('click', () => { const track = state.call?.cameraTrack; if (!track) return; track.enabled = !track.enabled; $('#callCamera').textContent = track.enabled ? 'Matikan kamera' : 'Nyalakan kamera'; });
  $('#callShare').addEventListener('click', toggleCallScreenShare);

  function openBotMarketplace(inlineOnly = false) {
    state.botMarketInline = inlineOnly;
    $('#botMarketTitle').textContent = inlineOnly ? 'Pilih hasil bot inline' : 'Bot Marketplace';
    $('#botMarketSubtitle').textContent = inlineOnly ? 'Pilih konten yang ingin kamu kirim ke percakapan.' : 'Temukan dan pasang bot publik.';
    $('#botMarketSearch').value = '';
    $('#botMarketDialog').showModal();
    loadBotMarketplace('', inlineOnly).catch(err => toast(err.message));
  }
  async function loadBotMarketplace(query = '', inlineOnly = state.botMarketInline) {
    $('#botMarketList').textContent = 'Memuat bot…';
    const result = await api(`/bot-marketplace?q=${encodeURIComponent(query)}${inlineOnly ? '&inline=1' : ''}`);
    const list = $('#botMarketList'); list.replaceChildren();
    if (!result.bots?.length) { list.textContent = inlineOnly ? 'Belum ada bot dengan hasil inline.' : 'Belum ada bot publik yang cocok.'; return; }
    for (const bot of result.bots) {
      const card = document.createElement('article'); card.className = 'bot-market-card';
      const title = document.createElement('div'); title.className = 'bot-market-title'; title.textContent = bot.name;
      const desc = document.createElement('p'); desc.textContent = bot.description || 'Bot komunitas R,K,A CHAT.';
      const meta = document.createElement('small'); meta.textContent = `@${bot.id}${bot.inlineEnabled ? ' · Inline tersedia' : ''}${bot.rating == null ? ' · Belum ada ulasan' : ` · Rating ${bot.rating.toFixed(1)} (${bot.reviewCount})`}`;
      card.append(title, desc, meta);
      if (inlineOnly) {
        const results = document.createElement('div'); results.className = 'inline-results';
        for (const item of bot.inlineResults || []) {
          const choice = document.createElement('button'); choice.className = 'inline-result';
          const strong = document.createElement('b'); strong.textContent = item.title;
          const detail = document.createElement('small'); detail.textContent = item.description || item.text.slice(0, 110);
          choice.append(strong, detail);
          choice.addEventListener('click', async () => {
            if (!state.active) return toast('Pilih percakapan terlebih dahulu.');
            try { await api(`/conversations/${encodeURIComponent(state.active.id)}/inline-bot-result`, { method: 'POST', body: { botId: bot.id, resultId: item.id } }); $('#botMarketDialog').close(); await loadMessages(); await loadConversations(); }
            catch (error) { toast(error.message); }
          });
          results.append(choice);
        }
        if (!bot.installed) {
          const install = document.createElement('button'); install.className = 'secondary'; install.textContent = 'Pasang bot untuk memakai hasil';
          install.addEventListener('click', async () => { try { await api(`/bot-marketplace/${encodeURIComponent(bot.id)}/install`, { method: 'POST', body: {} }); toast('Bot dipasang. Pilih hasil inline untuk mengirim.'); await loadBotMarketplace(query, true); } catch (error) { toast(error.message); } });
          card.append(install);
        } else card.append(results);
      } else {
        const actions = document.createElement('div'); actions.className = 'bot-market-actions';
        const install = document.createElement('button'); install.className = bot.installed ? 'secondary' : 'primary'; install.textContent = bot.installed ? 'Hapus pemasangan' : 'Pasang bot';
        install.addEventListener('click', async () => {
          try {
            if (bot.installed) await api(`/bot-marketplace/${encodeURIComponent(bot.id)}/install`, { method: 'DELETE' });
            else await api(`/bot-marketplace/${encodeURIComponent(bot.id)}/install`, { method: 'POST', body: {} });
            await loadBotMarketplace(query, false); toast(bot.installed ? 'Pemasangan bot dihapus.' : 'Bot berhasil dipasang.');
          } catch (error) { toast(error.message); }
        });
        actions.append(install);
        if (bot.installed) { const review=document.createElement('button');review.className='secondary';review.textContent='Beri ulasan';review.addEventListener('click',async()=>{const rating=Number(prompt('Rating 1–5 untuk bot ini','5'));if(!Number.isInteger(rating)||rating<1||rating>5)return;const comment=prompt('Ulasan singkat (opsional)','')||'';try{await api(`/bot-marketplace/${encodeURIComponent(bot.id)}/reviews`,{method:'POST',body:{rating,comment}});toast('Ulasan tersimpan');await loadBotMarketplace(query,false);}catch(e){toast(e.message);}});actions.append(review);}
        if (bot.inlineEnabled) { const inline = document.createElement('button'); inline.className = 'secondary'; inline.textContent = 'Gunakan inline'; inline.disabled = !bot.installed; inline.addEventListener('click', () => { state.botMarketInline = true; $('#botMarketTitle').textContent = 'Pilih hasil bot inline'; loadBotMarketplace(query, true).catch(err => toast(err.message)); }); actions.append(inline); }
        card.append(actions);
      }
      list.append(card);
    }
  }
  let botSearchTimer = null;
  $('#botMarketSearch').addEventListener('input', () => { clearTimeout(botSearchTimer); botSearchTimer = setTimeout(() => loadBotMarketplace($('#botMarketSearch').value.trim()).catch(err => toast(err.message)), 220); });
  $('#botMarketOpen').addEventListener('click', () => openBotMarketplace(false));
  $('#inlineBotBtn').addEventListener('click', () => { if (!state.active) return toast('Pilih percakapan terlebih dahulu.'); openBotMarketplace(true); });
  $('#botMarketClose').addEventListener('click', () => $('#botMarketDialog').close());

  function groupCallStatus(text) { $('#groupCallStatus').textContent = text; }
  function safeGroupCallError(error) {
    const detail = String(error?.message || error || '').toLowerCase();
    if (/certificate|hostname .*not verified|sslhandshake|peer not authenticated|cert_path|tls handshake/.test(detail)) {
      return 'Sertifikat TLS server panggilan tidak cocok. Admin perlu memasang sertifikat untuk hostname LiveKit yang dipakai atau mengarahkan LIVEKIT_URL ke hostname yang tercakup dalam sertifikat.';
    }
    if (/enotfound|eai_again|unknownhost|failed to fetch|networkerror|timeout|timed out|connection refused/.test(detail)) {
      return 'Server panggilan tidak dapat dijangkau. Periksa DNS, koneksi, reverse proxy WSS, dan status SFU LiveKit.';
    }
    if (/belum dikonfigurasi|livekit_api_key|livekit_api_secret|sfu/.test(detail)) {
      return 'Layanan panggilan belum dikonfigurasi administrator. Periksa LIVEKIT_URL, LIVEKIT_API_KEY, dan LIVEKIT_API_SECRET.';
    }
    return 'Panggilan belum dapat dimulai. Periksa koneksi internet dan konfigurasi layanan panggilan, lalu coba lagi.';
  }
  async function startGroupCall(targetId = null, callType = 'video') {
    const callTarget = targetId || (state.active?.type === 'group' ? state.active.id : null);
    if (!callTarget) return toast('Pilih grup atau voice channel terlebih dahulu.');
    if (state.groupRoom) return toast('Kamu sudah berada dalam panggilan grup.');
    try {
      $('#groupCallCamera').classList.toggle('hidden', callType !== 'video'); $('#groupCallCamera').disabled = callType !== 'video';
      groupCallStatus('Membuat atau bergabung ke ruang SFU…'); $('#groupCallGrid').replaceChildren(); $('#groupCallDialog').showModal();
      const created = await api(`/conversations/${encodeURIComponent(callTarget)}/group-calls`, { method: 'POST', body: { type: callType } });
      state.groupCallType = callType;
      $('#groupCallCamera').disabled = callType !== 'video';
      $('#groupCallCamera').classList.toggle('hidden', callType !== 'video');
      state.groupCallMeta = created.call; state.groupCallId = created.call.id;
      const credentials = await api(`/group-calls/${encodeURIComponent(state.groupCallId)}/token`, { method: 'POST', body: {} });
      groupCallStatus('Memuat media dan menghubungkan…');
      const { Room, RoomEvent } = await import('https://cdn.jsdelivr.net/npm/livekit-client@2.23.0/dist/livekit-client.esm.mjs');
      const room = new Room({ adaptiveStream: true, dynacast: true }); state.groupRoom = room;
      const mountTrack = (track, participant) => {
        const id = `participant-${String(participant.identity).replace(/[^a-zA-Z0-9_-]/g, '_')}`;
        let tile = document.getElementById(id);
        if (!tile) { tile = document.createElement('div'); tile.id = id; tile.className = 'participant-tile'; const label = document.createElement('b'); label.textContent = participant.name || participant.identity; tile.append(label); $('#groupCallGrid').append(tile); }
        const media = track.attach(); media.autoplay = true; media.playsInline = true; tile.append(media);
      };
      room.on(RoomEvent.Reconnecting, () => groupCallStatus('Jaringan berubah · mencoba menyambung ulang…'));
      room.on(RoomEvent.Reconnected, () => groupCallStatus(`Terhubung kembali · ${room.remoteParticipants.size + 1} peserta`));
      room.on(RoomEvent.TrackSubscribed, (track, publication, participant) => mountTrack(track, participant));
      room.on(RoomEvent.TrackUnsubscribed, (track) => { try { track.detach().forEach(el => el.remove()); } catch (_) {} });
      room.on(RoomEvent.ParticipantConnected, (participant) => groupCallStatus(`${participant.name || participant.identity} bergabung · ${room.remoteParticipants.size + 1} peserta`));
      room.on(RoomEvent.ParticipantDisconnected, () => groupCallStatus(`Peserta aktif: ${room.remoteParticipants.size}`));
      room.on(RoomEvent.Disconnected, () => { if (state.groupRoom === room) { state.groupRoom = null; state.groupCallId = null; state.groupCallType = null; state.groupCallCanPublish = false; $('#groupCallCamera').classList.toggle('hidden', callType !== 'video'); $('#groupCallCamera').disabled = callType !== 'video'; } });
      await room.connect(credentials.url, credentials.token);
      state.groupCallCanPublish = credentials.permissions?.canPublish !== false;
      $('#groupCallMic').disabled = !state.groupCallCanPublish;
      $('#groupCallCamera').disabled = !state.groupCallCanPublish || callType !== 'video';
      $('#groupCallShare').disabled = !state.groupCallCanPublish || !navigator.mediaDevices?.getDisplayMedia;
      if (state.groupCallCanPublish) await room.localParticipant.setMicrophoneEnabled(true);
      if (state.groupCallCanPublish && callType === 'video') await room.localParticipant.setCameraEnabled(true);
      for (const publication of room.localParticipant.videoTrackPublications.values()) if (publication.track) mountTrack(publication.track, room.localParticipant);
      for (const publication of room.remoteParticipants.values()) for (const trackPub of publication.trackPublications.values()) if (trackPub.track) mountTrack(trackPub.track, publication);
      groupCallStatus(state.groupCallCanPublish ? `Terhubung · ${room.remoteParticipants.size + 1} peserta` : `Terhubung sebagai pendengar · ${room.remoteParticipants.size + 1} peserta`);
    } catch (error) {
      const safeError = safeGroupCallError(error);
      groupCallStatus(safeError);
      if (state.groupCallId) { api(`/group-calls/${encodeURIComponent(state.groupCallId)}/leave`, { method: 'POST', body: {} }).catch(() => {}); }
      try { await state.groupRoom?.disconnect(); } catch (_) {}
      state.groupRoom = null; state.groupCallId = null; state.groupCallType = null;
      $('#groupCallCamera').classList.toggle('hidden', callType !== 'video'); $('#groupCallCamera').disabled = callType !== 'video';
      toast(safeError);
    }
  }
  async function leaveGroupCall(ask = true) {
    const room = state.groupRoom, callId = state.groupCallId, meta = state.groupCallMeta;
    if (!callId) { if ($('#groupCallDialog').open) $('#groupCallDialog').close(); return; }
    if (ask && !confirm('Keluar dari panggilan grup?')) return;
    try { if (meta?.hostId === state.me?.id) await api(`/group-calls/${encodeURIComponent(callId)}/end`, { method: 'POST', body: {} }); else await api(`/group-calls/${encodeURIComponent(callId)}/leave`, { method: 'POST', body: {} }); }
    catch (error) { if (ask) toast(error.message); }
    try { await room?.disconnect(); } catch (_) {}
    state.groupRoom = null; state.groupCallId = null; state.groupCallMeta = null; state.groupCallType = null; state.groupCallCanPublish = false;
    $('#groupCallCamera').classList.add('hidden'); $('#groupCallCamera').disabled = true;
    $('#groupCallGrid').replaceChildren(); if ($('#groupCallDialog').open) $('#groupCallDialog').close();
  }
  $('#groupCallMic').addEventListener('click', async () => { const p = state.groupRoom?.localParticipant; if (!p) return; const next = !p.isMicrophoneEnabled; await p.setMicrophoneEnabled(next); $('#groupCallMic').textContent = next ? 'Matikan mic' : 'Nyalakan mic'; });
  $('#groupCallCamera').addEventListener('click', async () => { const p = state.groupRoom?.localParticipant; if (!p || state.groupCallType !== 'video') return; const next = !p.isCameraEnabled; await p.setCameraEnabled(next); $('#groupCallCamera').textContent = next ? 'Matikan kamera' : 'Nyalakan kamera'; });
  $('#groupCallShare').addEventListener('click', async () => {
    const participant=state.groupRoom?.localParticipant;if(!participant||!state.groupCallCanPublish)return;
    try{const enabled=!!participant.isScreenShareEnabled;await participant.setScreenShareEnabled(!enabled);$('#groupCallShare').textContent=enabled?'Bagikan layar':'Hentikan share';}
    catch(e){toast(`Screen sharing gagal: ${e.message}`);}
  });
  $('#groupCallLeave').addEventListener('click', () => leaveGroupCall(true));
  $('#groupCallClose').addEventListener('click', () => leaveGroupCall(true));

  async function loadConversations() {
    const result = await api('/conversations'); state.conversations = result.conversations || [];
    try { const folderResult = await api('/chat-folders'); state.chatFolders = folderResult.folders || []; renderChatFolderSelect(); } catch (_) {}
    renderChatList();
    if (state.active) { const latest = state.conversations.find(c => c.id === state.active.id); if (latest) state.active = latest; }
  }
  function renderChatFolderSelect() {
    const select=$('#chatFolderSelect'); if(!select)return; const current=state.activeFolder; select.replaceChildren();
    const all=document.createElement('option');all.value='all';all.textContent='Semua chat';select.append(all);
    for(const folder of state.chatFolders){const option=document.createElement('option');option.value=folder.id;option.textContent=folder.name;select.append(option);}
    select.value=[...select.options].some(o=>o.value===current)?current:'all';state.activeFolder=select.value;
  }
  function conversationName(c) { return c.type === 'group' ? c.name || 'Grup' : c.other?.displayName || c.other?.username || c.members?.find(id => id !== state.me.id) || 'Chat'; }
  function renderChatList() {
    const q = $('#chatSearch').value.toLowerCase(); const list = $('#chatList'); list.replaceChildren();
    document.querySelectorAll('[data-chat-filter]').forEach(button => button.classList.toggle('active', button.dataset.chatFilter === state.chatFilter));
    state.conversations.filter(c => {
      const prefs = c.preferences || {};
      if (!conversationName(c).toLowerCase().includes(q)) return false;
      if (state.chatFilter === 'archived' ? !prefs.archived : prefs.archived) return false;
      if (state.chatFilter === 'unread' && Number(c.unreadCount || 0) < 1) return false;
      if (state.chatFilter === 'favorites' && !prefs.favorite) return false;
      if (state.chatFilter === 'groups' && c.type !== 'group') return false;
      if (state.activeFolder !== 'all') {
        const folder=state.chatFolders.find(f=>f.id===state.activeFolder); if(folder){
          const type=c.type==='group'?'group':(c.type==='bot'?'bot':'direct');
          if (!(folder.types||[]).includes(type) && !(folder.conversationIds||[]).includes(c.id)) return false;
        }
      }
      return true;
    }).sort((a,b) => Number(!!b.preferences?.pinned)-Number(!!a.preferences?.pinned) || String(b.lastMessage?.createdAt||'').localeCompare(String(a.lastMessage?.createdAt||''))).forEach(c => {
      const row = document.createElement('div'); row.className = 'chat-row-wrap';
      const b = document.createElement('button'); b.type = 'button'; b.className = `chat-item ${state.active?.id === c.id ? 'active' : ''}`;
      const last = c.lastMessage?.text || (c.lastMessage ? 'Lampiran' : 'Belum ada pesan');
      const unread = Number(c.unreadCount || 0); const prefs = c.preferences || {};
      b.innerHTML = `<span class="chat-avatar">${escapeHtml(initials(conversationName(c)))}</span><span class="chat-copy"><b>${escapeHtml(conversationName(c))}</b><small>${escapeHtml(last)}</small></span><span class="chat-side-meta"><small>${c.lastMessage?.createdAt ? new Date(c.lastMessage.createdAt).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}) : (c.type === 'group' ? 'Grup' : 'Chat')}</small><span class="chat-flags">${prefs.favorite ? `<i class="chat-favorite" aria-label="Favorit">${svgIcon('star',12)}</i>` : ''}${unread ? `<b class="chat-unread">${unread > 99 ? '99+' : unread}</b>` : ''}</span></span>`;
      b.addEventListener('click', () => openConversation(c));
      const openActions = async event => {
        event?.preventDefault(); event?.stopPropagation();
        const choice = prompt(`Atur ${conversationName(c)}:\n1. ${prefs.favorite ? 'Hapus dari' : 'Tambahkan ke'} favorit\n2. ${prefs.archived ? 'Keluarkan dari' : 'Arsipkan'}\n3. ${prefs.pinned ? 'Lepas' : 'Sematkan'} percakapan\n4. ${prefs.muted ? 'Aktifkan' : 'Bisukan'} notifikasi`, '1');
        if (choice === null) return;
        const key = ({'1':'favorite','2':'archived','3':'pinned','4':'muted'})[choice]; if (!key) return;
        try { await updateConversationPreference(c.id, { [key]: !prefs[key] }); toast('Preferensi obrolan diperbarui.'); } catch (error) { toast(error.message); }
      };
      b.addEventListener('contextmenu', openActions);
      const more = document.createElement('button'); more.type = 'button'; more.className = 'chat-more'; more.innerHTML = svgIcon('more',15); more.title = 'Opsi percakapan'; more.setAttribute('aria-label', `Opsi ${conversationName(c)}`); more.addEventListener('click', openActions);
      row.append(b, more); list.append(row);
    });
    if (!list.children.length) list.innerHTML = `<p class="muted chat-empty">${state.chatFilter==='unread'?'Tidak ada pesan yang belum dibaca.':state.chatFilter==='favorites'?'Belum ada obrolan favorit. Tahan obrolan untuk menambahkan.':state.chatFilter==='groups'?'Belum ada grup.':state.chatFilter==='archived'?'Arsip masih kosong.':'Belum ada percakapan. Tambahkan kontak melalui ID.'}</p>`;
  }
  async function updateConversationPreference(conversationId, patch) {
    const result = await api(`/conversations/${encodeURIComponent(conversationId)}/preferences`, { method: 'PUT', body: patch });
    const current = state.conversations.find(c => c.id === conversationId);
    if (current) current.preferences = result.preferences;
    renderChatList(); return result.preferences;
  }
  async function openConversation(c) {
    state.active = c; state.messages = []; state.messageQuery = ''; state.replyTo = null; state.draftConversationId = c.id; if (state.draftTimer) clearTimeout(state.draftTimer); $('#messageInput').value = ''; state.pendingFile = null; state.pendingFiles = []; $('#attachmentBar').classList.add('hidden'); $('#attachmentBar').textContent = ''; appView.classList.add('chat-open'); appView.querySelector('.conversation').dataset.chatTheme = c.theme || 'default'; renderChatList();
    $('#emptyState').classList.add('hidden'); $('#messageList').classList.remove('hidden'); $('#composer').classList.remove('hidden'); $('#chatMenu').classList.remove('hidden');
    const other = c.type === 'direct' ? c.other : null;
    $('#chatHead').innerHTML = `<span class="chat-avatar">${escapeHtml(initials(conversationName(c)))}</span><div class="head-copy"><b>${escapeHtml(conversationName(c))}</b><small>${escapeHtml(c.type === 'group' ? `${c.members?.length || 0} anggota` : (other?.username ? '@'+other.username : 'Percakapan pribadi'))}</small></div><button id="audioCall" class="icon-button call-head-button ${other ? '' : 'hidden'}" title="Voice call" aria-label="Voice call">${svgIcon('phone')}</button><button id="videoCall" class="icon-button call-head-button ${other ? '' : 'hidden'}" title="Video call" aria-label="Video call">${svgIcon('video')}</button><button id="groupCallStart" class="icon-button call-head-button ${c.type === 'group' ? '' : 'hidden'}" title="Panggilan grup SFU" aria-label="Panggilan grup">${svgIcon('group')}</button><button id="messageSearchBtn" class="icon-button" title="Cari dalam chat" aria-label="Cari dalam chat">${svgIcon('search')}</button><button id="chatThemeBtn" class="icon-button" title="Tema bersama" aria-label="Tema bersama">${svgIcon('palette')}</button><button id="reportUser" class="icon-button" title="Laporkan akun" aria-label="Laporkan akun">${svgIcon('flag')}</button><button id="backMobile" class="icon-button mobile-back" title="Kembali" aria-label="Kembali">${svgIcon('back')}</button>`;
    $('#reportUser').classList.toggle('hidden', !other);
    $('#reportUser').addEventListener('click', () => openReport(other.id));
    $('#audioCall')?.addEventListener('click', () => startWebCall('audio'));
    $('#videoCall')?.addEventListener('click', () => startWebCall('video'));
    $('#groupCallStart')?.addEventListener('click', startGroupCall);
    $('#backMobile').addEventListener('click', () => appView.classList.remove('chat-open'));
    $('#messageSearchBtn').addEventListener('click', () => {
      const q = prompt('Cari kata dalam percakapan ini. Kosongkan untuk menghapus filter.', state.messageQuery);
      if (q === null) return; state.messageQuery = q.trim().toLocaleLowerCase(); renderLoadedMessages();
    });
    $('#chatThemeBtn')?.addEventListener('click', async () => {
      const themes = ['default','ocean','midnight','forest','rose','lavender'];
      const theme = prompt(`Tema bersama:\n${themes.map((item,i)=>`${i+1}. ${item}`).join('\n')}`, String(themes.indexOf(state.active.theme || 'default') + 1));
      if (theme === null) return;
      const selected = /^\d+$/.test(theme.trim()) ? themes[Number(theme.trim())-1] : theme.trim();
      if (!themes.includes(selected)) return toast('Tema tidak dikenal.');
      try { const result = await api(`/conversations/${encodeURIComponent(state.active.id)}/settings`, { method: 'PATCH', body: { theme: selected } }); state.active.theme = result.conversation.theme; appView.querySelector('.conversation').dataset.chatTheme = result.conversation.theme; await loadConversations(); toast('Tema bersama diperbarui.'); }
      catch (error) { toast(error.message); }
    });
    if (state.socket?.connected) state.socket.emit('join', c.id);
    await loadMessages();
    try {
      const draftResult = await api(`/conversations/${encodeURIComponent(c.id)}/draft`);
      if (state.active?.id === c.id && draftResult.draft) {
        $('#messageInput').value = draftResult.draft.text || ''; state.replyTo = draftResult.draft.replyTo || null;
        if (state.replyTo) { const rootMessage = state.messages.find(x => x.id === state.replyTo); $('#attachmentBar').textContent = `Draft membalas ${rootMessage?.senderName || 'pesan'} · ketik untuk melanjutkan`; $('#attachmentBar').classList.remove('hidden'); }
      }
    } catch (_) { /* Draft sync is best-effort while offline. */ }
    if (!state.liveLocationId) {
      try { const live = await api(`/conversations/${encodeURIComponent(c.id)}/live-locations`); const own = (live.locations || []).find(x => x.ownerId === state.me.id); if (own) { state.liveLocationId = own.id; state.liveConversationId = c.id; $('#liveLocationBtn').innerHTML = svgIcon('map',16); $('#liveLocationBtn').title = 'Hentikan live location'; } } catch (_) {}
    }
  }
  async function loadMessages() {
    if (!state.active) return;
    const conversationId = state.active.id;
    const r = await api(`/conversations/${encodeURIComponent(conversationId)}/messages?limit=100`);
    if (!state.active || state.active.id !== conversationId) return;
    state.messages = r.messages || [];
    await renderLoadedMessages();
    const lastIncoming = [...state.messages].reverse().find(m => m.senderId !== state.me.id && !m.deletedForEveryone);
    if (lastIncoming) api(`/conversations/${encodeURIComponent(conversationId)}/read`, { method: 'POST', body: { uptoMessageId: lastIncoming.id } }).catch(() => {});
  }
  async function renderLoadedMessages() {
    const list = $('#messageList'); list.replaceChildren();
    const rows = state.messageQuery ? state.messages.filter(m => String(m.text || '').toLocaleLowerCase().includes(state.messageQuery)) : state.messages;
    if (state.messageQuery && !rows.length) { const empty=document.createElement('p'); empty.className='muted'; empty.textContent='Tidak ada pesan yang cocok.'; list.append(empty); return; }
    for (const m of rows) list.append(await renderMessage(m));
    list.scrollTop = list.scrollHeight;
  }
  function actionButton(label, title, handler, extraClass='') {
    const b=document.createElement('button'); b.type='button'; b.className=`message-action ${extraClass}`.trim(); b.innerHTML=svgIcon(label,14); b.title=title; b.setAttribute('aria-label',title);
    b.addEventListener('click', async event => { event.preventDefault(); event.stopPropagation(); try { await handler(); } catch (err) { toast(err.message || 'Tindakan gagal.'); } }); return b;
  }
  async function messageAction(m, action) {
    if (action === 'reply') {
      state.replyTo = m.id; $('#attachmentBar').textContent = `Membalas ${m.senderName || 'pesan'}: ${(m.text || 'Lampiran').slice(0,90)} · klik untuk batal`;
      $('#attachmentBar').classList.remove('hidden'); $('#attachmentBar').onclick=()=>{state.replyTo=null;$('#attachmentBar').classList.add('hidden');$('#attachmentBar').onclick=null;}; $('#messageInput').focus(); return;
    }
    if (action === 'react') {
      const emoji=prompt('Pilih emoji reaksi: 👍 ❤️ 😂 😮 😢 🙏','👍'); if (!emoji) return;
      await api(`/messages/${encodeURIComponent(m.id)}/reactions`,{method:'POST',body:{emoji:emoji.trim().slice(0,8)}}); await loadMessages(); return;
    }
    if (action === 'sticker-react') {
      const result = await api('/stickers/packs');
      const packs = (result.packs || []).filter(pack => Array.isArray(pack.mediaIds) && pack.mediaIds.length);
      if (!packs.length) return toast('Buat paket stiker dan tambahkan gambar terlebih dahulu.');
      const packMenu = packs.map((pack, i) => `${i + 1}. ${pack.name} (${pack.mediaIds.length} stiker)`).join('\n');
      const packChoice = prompt(`Pilih paket stiker:\n${packMenu}`, '1'); if (packChoice === null) return;
      const pack = packs[Number(packChoice) - 1]; if (!pack) return toast('Nomor paket tidak valid.');
      const stickerChoice = prompt(`Pilih nomor stiker dari paket ${pack.name} (1-${pack.mediaIds.length})`, '1'); if (stickerChoice === null) return;
      const mediaId = pack.mediaIds[Number(stickerChoice) - 1]; if (!mediaId) return toast('Nomor stiker tidak valid.');
      await api(`/messages/${encodeURIComponent(m.id)}/sticker-reactions`, { method: 'POST', body: { mediaId } });
      await loadMessages(); return;
    }
    if (action === 'star') {
      const starred = state.starredMessageIds.has(m.id);
      if (starred) {
        await api(`/starred/${encodeURIComponent(m.id)}`, { method: 'DELETE' });
        state.starredMessageIds.delete(m.id); toast('Pesan dihapus dari pesan berbintang.');
      } else {
        await api(`/messages/${encodeURIComponent(m.id)}/star`, { method: 'POST', body: {} });
        state.starredMessageIds.add(m.id); toast('Pesan disimpan ke pesan berbintang.');
      }
      await loadMessages(); return;
    }
    if (action === 'edit') {
      const next=prompt('Edit pesan',m.text||''); if (next===null || !next.trim()) return;
      await api(`/messages/${encodeURIComponent(m.id)}`,{method:'PATCH',body:{text:next.trim()}}); await loadMessages(); return;
    }
    if (action === 'delete') {
      if (!confirm('Hapus pesan ini untuk semua peserta percakapan?')) return;
      await api(`/messages/${encodeURIComponent(m.id)}/delete-for-everyone`,{method:'POST',body:{}}); await loadMessages(); return;
    }
    if (action === 'forward') {
      const choices=state.conversations.filter(c=>c.id!==m.conversationId);
      if (!choices.length) return toast('Belum ada percakapan tujuan.');
      const menu=choices.map((c,i)=>`${i+1}. ${conversationName(c)} · ${c.id}`).join('\n');
      const raw=prompt(`Teruskan ke nomor percakapan:\n${menu}`, '1'); if (raw===null) return;
      const target=choices[Number(raw)-1]; if (!target) return toast('Nomor tujuan tidak valid.');
      const mode = (prompt('Mode privasi: attributed = tampilkan asal pengirim; copy = salinan tanpa atribusi. Ketik attributed atau copy.', 'attributed') || '').toLowerCase(); if (!['attributed','copy'].includes(mode)) return toast('Mode privasi tidak valid.');
      const includeCaption = confirm('Sertakan caption/teks asli?');
      await api(`/messages/${encodeURIComponent(m.id)}/forward`,{method:'POST',body:{conversationId:target.id,privacy:{mode,includeCaption}}}); toast(`Pesan diteruskan ke ${conversationName(target)}.`); await loadConversations(); return;
    }
    if (action === 'history') {
      const result = await api(`/messages/${encodeURIComponent(m.id)}/history`);
      const revisions = result.revisions || []; const content = revisions.map(x=>`#${x.revision} · ${new Date(x.editedAt).toLocaleString()}\n${x.text}`).join('\n\n');
      alert(`${content || 'Belum ada riwayat revisi.'}\n\nVersi saat ini:\n${result.current?.text || ''}`); return;
    }
    if (action === 'pin') {
      if (m.pinned) await api(`/messages/${encodeURIComponent(m.id)}/pin`,{method:'DELETE'}); else await api(`/messages/${encodeURIComponent(m.id)}/pin`,{method:'POST',body:{}});
      await loadMessages(); toast(m.pinned?'Sematan dilepas.':'Pesan disematkan.'); return;
    }
    if (action === 'transcript') {
      let result;
      if (m.senderId === state.me.id) { try { result = await api(`/messages/${encodeURIComponent(m.id)}/transcribe`,{method:'POST',body:{}}); } catch(error) { const manual = prompt(`Transkripsi otomatis belum tersedia: ${error.message}\nMasukkan transkrip manual:`,''); if (manual===null || !manual.trim()) return; result=await api(`/messages/${encodeURIComponent(m.id)}/transcript`,{method:'PUT',body:{text:manual}}); } }
      else result = await api(`/messages/${encodeURIComponent(m.id)}/transcript`);
      const transcript = result.transcript?.text || ''; if (!transcript) return toast('Transkrip belum tersedia.'); const updated = m.senderId===state.me.id ? prompt('Transkrip audio (bisa diedit):',transcript) : transcript; if (updated!==null && m.senderId===state.me.id) await api(`/messages/${encodeURIComponent(m.id)}/transcript`,{method:'PUT',body:{text:updated}}); alert(transcript); return;
    }
    if (action === 'album') {
      const result = await api(`/messages/${encodeURIComponent(m.id)}/album`); if (!result.album.owner) return alert((result.album.items||[]).map(x=>`${x.name} · ${x.mediaId}`).join('\n'));
      const current=(result.album.items||[]).map(x=>x.mediaId).join(','); const raw=prompt('Kelola album: masukkan urutan media ID yang ingin dipertahankan, pisahkan koma (1–10).',current); if(raw===null)return; const mediaIds=raw.split(',').map(x=>x.trim()).filter(Boolean); await api(`/messages/${encodeURIComponent(m.id)}/album`,{method:'PATCH',body:{mediaIds,caption:prompt('Caption album:',result.album.caption)||''}}); await loadMessages(); toast('Album diperbarui.'); return;
    }
    if (action === 'inbox') {
      await api('/personal-inbox', { method: 'POST', body: { kind: 'message', messageId: m.id, title: (m.text || m.type || 'Pesan tersimpan').slice(0, 120), collection: 'Pesan tersimpan' } });
      toast('Pesan disimpan ke RKA Inbox.'); return;
    }
    if (action === 'thread') { await openThread(m); return; }
    if (action === 'info') { await openMessageInfo(m); return; }
  }
  async function renderMessage(m) {
    const el = document.createElement('article'); el.className = `message ${m.senderId === state.me.id ? 'mine' : ''}`;
    const time = new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const sender = m.senderId === state.me.id ? 'Kamu' : (m.senderName || 'Pengguna');
    let content = '';
    const rawType = m.type || m.messageType || 'text';
    let payloadData = m.payload && typeof m.payload === 'object' ? m.payload : null;
    if (!payloadData) { for (const raw of [m.nativeBody, m.text]) { if (typeof raw !== 'string' || !raw.trim()) continue; try { const parsed = JSON.parse(raw); if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) { payloadData = parsed; break; } } catch (_) {} } }
    const messageType = m.presentation?.kind || (rawType === 'rich' ? (payloadData?._rkaType || payloadData?.k || payloadData?.type || 'rich') : rawType);
    const fallbackRenderer = (() => {
      if (['html_app', 'game_card'].includes(messageType)) return 'sandbox';
      if (['image','video','instant_image_message','instant_video_message','audio','voice_note','audio_stream','document','document_with_caption','file','sticker','lottie_sticker','gif_media','ptv','video_clip'].includes(messageType)) return 'media';
      if (['location','live_location','map','map_data','location_card','location_request','route_card','ai_rich_map'].includes(messageType)) return 'location';
      if (['story','story_reply','story_view','story_reaction','status_mention'].includes(messageType)) return 'story';
      if (['channel_post','channel_invite','group_announcement','group_invite','community_invite','community_event'].includes(messageType)) return 'community';
      if (['media_gallery','rich_document','contact_bundle','sticker_pack_message','motion_photo','sticker_annotation','question_response_message','status_question_answer_message','status_quoted_message','poll_add_option_message','ai_rich_table','ai_rich_code','ai_rich_latex','ai_image_grid','ai_inline_image','ai_dynamic_chart'].includes(messageType)) return 'structured';
      if (['poll','poll_creation','poll_update','event','event_invitation','scheduled_call_creation','form','flow_message','quiz','survey','task','task_update','checklist','reminder','rich_card','carousel','interactive','interactive_message','interactive_response','buttons_message','buttons_response','list_message','list_response','native_flow_message','native_flow_response','template_response','carousel_response','carousel_message','poll_snapshot','study_quiz','button_reply','list_reply','product','product_catalog','product_variant','product_collection','shop_storefront','catalog_message','order','ai_rich_response'].includes(messageType)) return 'interactive';
      return 'text-card';
    })();
    const renderer = m.presentation?.renderer || fallbackRenderer;
    el.classList.add('rich-envelope');
    el.dataset.richSchema = 'rka.rich.v1';
    el.dataset.richKind = messageType;
    el.dataset.richRenderer = renderer;
    el.dataset.richLayout = m.presentation?.layout || 'message-card';
    const p = payloadData || {};
    if (m.deletedForEveryone) content = '<em>Pesan ini telah dihapus.</em>';
    else if (m.encryption) content = '<section class="rich-message rich-envelope-card rich-secure-message"><b>Pesan terenkripsi</b><div class="meta">Konten hanya dapat dibaca oleh perangkat penerima yang memiliki kunci.</div></section>';
    else if (m.viewOnceAvailable) content = '<button type="button" class="view-once-open">Buka teks sekali lihat · 1×</button>';
    else if (m.viewOnceOpened && !m.viewOnceRevealed) content = '<em>Teks sekali lihat sudah dibuka.</em>';
    else if (messageType === 'location' && m.payload?.latitude) {
      const lat = Number(m.payload.latitude), lng = Number(m.payload.longitude);
      content = `<a target="_blank" rel="noopener" href="https://www.google.com/maps?q=${lat},${lng}">${svgIcon('map',14)} Buka lokasi di peta</a><div class="meta">${m.payload.liveLocationId ? (m.payload.active ? 'Live location aktif' : 'Live location berakhir') : 'Lokasi dibagikan pengguna'}${m.payload.accuracy ? ` · akurasi ±${Math.round(Number(m.payload.accuracy))} m` : ''}</div>`;
    } else if (m.mediaId) {
      const src = await getMediaUrl(m.mediaId);
      if (src && ['image','instant_image_message','sticker','lottie_sticker','gif_media'].includes(messageType)) content = `<a href="${src}" target="_blank" rel="noopener"><img src="${src}" alt="Lampiran gambar" loading="lazy"></a>`;
      else if (src && ['video','instant_video_message','ptv','video_clip'].includes(messageType)) content = `<video class="rich-media-video" src="${src}" controls playsinline preload="metadata"></video>`;
      else if (src && ['audio','voice_note','audio_stream'].includes(messageType)) content = `<audio class="rich-media-audio" src="${src}" controls preload="metadata"></audio>`;
      else if (src && messageType === 'file' && /pdf/i.test(m.payload?.mime || '')) content = `<iframe src="${src}" title="Pratinjau PDF"></iframe><div><a href="${src}" target="_blank" rel="noopener">Buka dokumen</a></div>`;
      else if (src) content = `<a href="${src}" target="_blank" rel="noopener">${svgIcon('document',14)} ${escapeHtml(m.payload?.name || 'Unduh lampiran')}</a>`;
      else content = '<span class="muted">Lampiran tidak tersedia.</span>';
    }
    if (!content && payloadData && typeof payloadData === 'object') {
      const safe = value => escapeHtml(String(value ?? ''));
      if ((messageType === 'contacts' || messageType === 'contact_bundle') && Array.isArray(p.contacts)) content = `<section class="rich-message rich-contact-list"><b>${svgIcon('contact',15)} Kontak (${Math.min(p.contacts.length,20)})</b>${p.contacts.slice(0,20).map(c => {const phone=String(c.phone||c.phone_e164||'').replace(/[^+0-9]/g,'');return `<div class="rich-contact"><div class="rich-contact-avatar">${safe((c.displayName||c.name||'K').slice(0,1).toUpperCase())}</div><div class="rich-contact-info"><b>${safe(c.displayName||c.name||'Kontak')}</b><div>${safe(c.phone||c.phone_e164||'')}</div>${c.email?`<div>${safe(c.email)}</div>`:''}</div><div class="rich-contact-actions">${phone?`<a href="tel:${safe(phone)}">Telepon</a><button type="button" data-copy-contact="${safe(phone)}">Salin nomor</button>`:''}${c.email?`<a href="mailto:${safe(c.email)}">Email</a>`:''}</div></div>`}).join('')}</section>`;
      else if (messageType === 'contact' || messageType === 'contacts') {
        const phone = String(p.phone || p.phone_e164 || '').replace(/[^+0-9]/g,'');
        content = `<section class="rich-message rich-contact"><div class="rich-contact-avatar">${safe((p.displayName||p.name||'K').slice(0,1).toUpperCase())}</div><div class="rich-contact-info"><b>${safe(p.displayName || p.name || 'Kontak')}</b><div>${safe(p.phone || p.phone_e164 || 'Nomor tidak tersedia')}</div>${p.email ? `<div>${safe(p.email)}</div>` : ''}</div><div class="rich-contact-actions">${phone?`<a href="tel:${safe(phone)}">Telepon</a><button type="button" data-copy-contact="${safe(phone)}">Salin nomor</button>`:''}${p.email?`<a href="mailto:${safe(p.email)}">Email</a>`:''}</div></section>`;
      }
      else if (['buttons_message','native_flow_message','interactive_message','list_message'].includes(messageType)) {
        let interaction = null; try { interaction = await api(`/messages/${encodeURIComponent(m.id)}/interaction`); } catch (_) {}
        const actionButton = (item, cardId='') => {
          const id = String(item?.id || item?.actionId || ''); if (!id) return '';
          const label = String(item?.label || item?.title || item?.displayText || 'Pilih');
          return `<button type="button" class="rich-action-button" data-rich-action="${safe(id)}" data-card-id="${safe(cardId)}">${safe(label)}</button>`;
        };
        let inside = '';
        if (messageType === 'list_message' || Array.isArray(p.sections)) {
          const sections = Array.isArray(p.sections) ? p.sections.slice(0,10) : [];
          inside = sections.map(section => `<div class="rich-list-section">${section.title?`<b>${safe(section.title)}</b>`:''}${(Array.isArray(section.rows)?section.rows:[]).slice(0,10).map(row => `<div class="rich-list-row"><div><b>${safe(row.title || row.label || 'Pilihan')}</b>${row.description?`<small>${safe(row.description)}</small>`:''}</div>${actionButton(row)}</div>`).join('')}</div>`).join('');
        } else if (Array.isArray(p.cards)) {
          inside = p.cards.slice(0,10).map((card,i) => `<article class="rich-card"><b>${safe(card.title || `Pilihan ${i+1}`)}</b><p>${safe(card.description || card.body || '')}</p><div class="rich-card-actions">${(Array.isArray(card.actions)?card.actions:[]).slice(0,6).map(a=>actionButton(a,card.id||'')).join('')}</div></article>`).join('');
        } else {
          inside = `<div class="rich-card-actions">${(Array.isArray(p.buttons)?p.buttons:Array.isArray(p.actions)?p.actions:[]).slice(0,10).map(a=>actionButton(a)).join('')}</div>`;
        }
        content = `<section class="rich-message rich-interactive"><header><b>${safe(p.title || p.header?.title || (messageType==='list_message'?'Pilih dari daftar':'Pesan interaktif'))}</b><span class="meta">${messageType.replaceAll('_',' ').toUpperCase()}</span></header>${p.body||p.text?`<p>${safe(p.body||p.text)}</p>`:''}${inside}<div class="meta">${Object.values(interaction?.actionCounts||{}).reduce((a,b)=>a+Number(b||0),0)} aksi digunakan</div></section>`;
      }
      else if (['buttons_response','list_response','interactive_response','native_flow_response','template_response','carousel_response'].includes(messageType)) {
        const selected = p.label || p.selectedLabel || p.title || p.text || p.name || p.selectedId || p.responseId || 'Respons diterima';
        content = `<section class="rich-message rich-interactive"><header><b>Respons interaktif</b><span class="meta">${safe(messageType.replaceAll('_',' '))}</span></header><p>${safe(selected)}</p><div class="meta">Pesan sumber: ${safe(p.messageId || p.message_id || '—')} · pilihan: ${safe(p.buttonId || p.rowId || p.cardId || p.actionId || p.selectedId || '—')}</div></section>`;
      }
      else if (messageType === 'location_card') {
        const lat = Number(p.latitude), lng = Number(p.longitude);
        const mapUrl = Number.isFinite(lat)&&lat>=-90&&lat<=90&&Number.isFinite(lng)&&lng>=-180&&lng<=180 ? `https://www.google.com/maps?q=${lat},${lng}` : `https://www.google.com/maps?q=${encodeURIComponent(String(p.address||p.locationName||''))}`;
        content = `<section class="rich-message rich-location-card"><header><b>${svgIcon('map',15)} ${safe(p.title || p.name || 'Lokasi')}</b></header>${p.description?`<p>${safe(p.description)}</p>`:''}<div class="meta">${safe(p.address || p.locationName || (Number.isFinite(lat)?`${lat}, ${lng}`:''))}</div><a href="${safe(mapUrl)}" target="_blank" rel="noopener noreferrer">Buka di peta ↗</a></section>`;
      }
      else if (messageType === 'rich_document') {
        const blocks = Array.isArray(p.blocks) ? p.blocks.slice(0,30) : [];
        content = `<article class="rich-message rich-document"><header><b>${safe(p.title||'Dokumen')}</b></header>${p.summary?`<p>${safe(p.summary)}</p>`:''}${blocks.map(block=>{const kind=String(block.type||'text');if(kind==='list')return `<ul>${(block.items||[]).slice(0,20).map(item=>`<li>${safe(item)}</li>`).join('')}</ul>`;if(kind==='code')return `<pre><code>${safe(block.code||block.text||'')}</code></pre>`;if(kind==='quote')return `<blockquote>${safe(block.text||block.value||'')}</blockquote>`;if(kind==='link')return `<p><a href="${safe(block.url||'')}" target="_blank" rel="noopener noreferrer">${safe(block.text||block.title||block.url)}</a></p>`;if(kind==='heading')return `<h3>${safe(block.text||block.title||'')}</h3>`;return `<p>${safe(block.text||block.value||'')}</p>`}).join('')}</article>`;
      }
      else if (messageType === 'ai_rich_map') {
        const lat = Number(p.centerLatitude), lon = Number(p.centerLongitude);
        const valid = Number.isFinite(lat) && lat >= -90 && lat <= 90 && Number.isFinite(lon) && lon >= -180 && lon <= 180;
        const mapUrl = valid ? `https://www.google.com/maps?q=${lat},${lon}` : '';
        const annotations = Array.isArray(p.annotations) ? p.annotations.slice(0,20) : [];
        content = `<section class="rich-message rich-ai-map"><header><b>${safe(p.title || 'Peta interaktif')}</b><span class="meta">AI map</span></header><div class="rich-ai-map-summary">${valid ? `${lat.toFixed(5)}, ${lon.toFixed(5)}` : 'Koordinat tidak tersedia'}</div>${annotations.length ? `<ol>${annotations.map((a,i)=>`<li><b>${safe(a.title || `Titik ${i+1}`)}</b>${a.body?`<p>${safe(a.body)}</p>`:''}<small>${Number(a.latitude).toFixed(5)}, ${Number(a.longitude).toFixed(5)}</small></li>`).join('')}</ol>`:''}${mapUrl?`<a href="${mapUrl}" target="_blank" rel="noopener noreferrer">Buka area di peta ↗</a>`:''}</section>`;
      }
      else if (messageType === 'ai_rich_table') {
        const rows = Array.isArray(p.rows) ? p.rows.slice(0,31) : [];
        content = `<section class="rich-message rich-ai-table"><header><b>${safe(p.title || 'Tabel AI')}</b><span class="meta">${rows.length} baris</span></header><div class="rich-table-wrap"><table><tbody>${rows.map((row,i)=>`<tr class="${row.isHeading || row.is_heading ? 'is-heading' : ''}">${(Array.isArray(row.items)?row.items:[]).slice(0,12).map(cell=>`${i===0 || row.isHeading || row.is_heading ? '<th>' : '<td>'}${safe(cell)}${i===0 || row.isHeading || row.is_heading ? '</th>' : '</td>'}`).join('')}</tr>`).join('')}</tbody></table></div></section>`;
      }
      else if (messageType === 'ai_rich_code') {
        const language = safe(p.codeLanguage || p.language || 'text');
        const blocks = Array.isArray(p.codeBlocks) ? p.codeBlocks.slice(0,20) : [];
        content = `<section class="rich-message rich-ai-code"><header><b>${safe(p.title || 'Kode')}</b><span class="meta">${language}</span></header>${blocks.map(block=>`<pre><code>${safe(block.codeContent || block.code || '')}</code></pre>`).join('')}<button type="button" data-ai-copy-code>Salin kode</button></section>`;
      }
      else if (messageType === 'ai_rich_latex') {
        const expressions = Array.isArray(p.expressions) ? p.expressions.slice(0,20) : [];
        content = `<section class="rich-message rich-ai-latex"><header><b>${safe(p.title || 'Matematika')}</b><span class="meta">LaTeX · tampilan aman</span></header>${p.text?`<p>${safe(p.text)}</p>`:''}${expressions.map(item=>`<pre><code>${safe(item.latexExpression || item.expression || '')}</code></pre>`).join('')}</section>`;
      }
      else if (messageType === 'ai_image_grid') {
        const items = Array.isArray(p.items) ? p.items.slice(0,16) : [];
        const cards = [];
        for (const item of items) { const src = await getMediaUrl(item.mediaId || item.media_id || ''); if (src) cards.push(`<figure><a href="${safe(src)}" target="_blank" rel="noopener noreferrer"><img src="${safe(src)}" loading="lazy" alt="${safe(item.alt || item.caption || 'Gambar AI')}"></a>${item.caption?`<figcaption>${safe(item.caption)}</figcaption>`:''}</figure>`); }
        content = `<section class="rich-message rich-ai-image-grid"><header><b>${safe(p.title || 'Galeri gambar AI')}</b><span class="meta">${cards.length} gambar</span></header><div>${cards.join('')}</div></section>`;
      }
      else if (messageType === 'ai_inline_image') {
        const src = await getMediaUrl(p.mediaId || p.media_id || '');
        const align = ['leading','trailing','center'].includes(String(p.alignment||'center')) ? String(p.alignment||'center') : 'center';
        const image = src ? `<img src="${safe(src)}" loading="lazy" alt="${safe(p.alt || 'Gambar inline')}">` : '<span class="muted">Gambar tidak tersedia.</span>';
        let tapUrl = ''; try { const candidate = new URL(String(p.tapLinkUrl || '')); if (candidate.protocol === 'https:' && !candidate.username && !candidate.password) tapUrl = candidate.toString(); } catch (_) {}
        const imageLink = src && tapUrl ? `<a href="${safe(tapUrl)}" target="_blank" rel="noopener noreferrer">${image}</a>` : image;
        content = `<figure class="rich-message rich-ai-inline-image align-${align}">${imageLink}${p.caption?`<figcaption>${safe(p.caption)}</figcaption>`:''}</figure>`;
      }
      else if (messageType === 'ai_dynamic_chart') {
        const labels = Array.isArray(p.labels) ? p.labels.slice(0,60) : [];
        const series = Array.isArray(p.series) ? p.series.slice(0,6) : [];
        const max = Math.max(1,...series.flatMap(item=>Array.isArray(item.values)?item.values.map(v=>Math.abs(Number(v)||0)):[]));
        content = `<section class="rich-message rich-ai-chart"><header><b>${safe(p.title || 'Grafik AI')}</b><span class="meta">${safe(p.chartType || p.type || 'bar')}</span></header>${series.map(item=>`<div class="rich-ai-chart-series"><b>${safe(item.name || item.label || 'Data')}</b>${(Array.isArray(item.values)?item.values:[]).slice(0,labels.length).map((value,i)=>{const n=Number(value)||0;return `<div class="rich-ai-chart-row"><span>${safe(labels[i] || `Data ${i+1}`)}</span><div class="rich-ai-chart-track"><i style="width:${Math.max(2,Math.min(100,Math.abs(n)/max*100))}%"></i></div><strong>${safe(n)}</strong></div>`}).join('')}</div>`).join('')}</section>`;
      }
      else if (messageType === 'study_quiz') {
        let interaction = null; try { interaction = await api(`/messages/${encodeURIComponent(m.id)}/interaction`); } catch (_) {}
        const options = Array.isArray(p.options) ? p.options.slice(0,8) : [];
        const answered = !!interaction?.answered;
        content = `<section class="rich-message rich-study-quiz"><header><b>${safe(p.title || 'Kuis belajar')}</b><span class="meta">${Number(interaction?.participants||0)} peserta</span></header><h3>${safe(p.question || 'Pertanyaan')}</h3>${answered ? `<div class="rich-form-success">✓ Jawaban tersimpan · ${safe((interaction.myResponse?.optionIds||[]).join(', '))}</div>${p.explanation?`<p>${safe(p.explanation)}</p>`:''}` : `<form data-study-quiz-form><div class="rich-study-quiz-options">${options.map(option=>`<label><input type="${p.answerMode==='multiple'?'checkbox':'radio'}" name="studyQuizOption" value="${safe(option.id)}"><span>${safe(option.label || option.text || '')}</span></label>`).join('')}</div><button type="submit">Kirim jawaban</button></form>`}</section>`;
      }
      else if (messageType === 'ai_rich_response') {
        const items = Array.isArray(p.items) ? p.items.slice(0,30) : [];
        content = `<section class="rich-message rich-ai-response"><header><b>${safe(p.title||'Jawaban AI')}</b><span class="meta">RKA AI</span></header>${items.map(item=>{const kind=String(item.type||'text');if(kind==='heading')return `<h3>${safe(item.text||item.title||'')}</h3>`;if(kind==='code')return `<pre><code>${safe(item.code||'')}</code></pre>`;if(kind==='list')return `<ul>${(item.items||[]).slice(0,30).map(x=>`<li>${safe(x)}</li>`).join('')}</ul>`;if(kind==='table')return `<div class="rich-table-wrap"><table><thead><tr>${(item.columns||[]).slice(0,12).map(x=>`<th>${safe(x)}</th>`).join('')}</tr></thead><tbody>${(item.rows||[]).slice(0,30).map(row=>`<tr>${(Array.isArray(row)?row:[]).slice(0,12).map(x=>`<td>${safe(x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;if(kind==='image')return `<a href="${safe(item.url||'')}" target="_blank" rel="noopener noreferrer">Lihat gambar</a>`;if(kind==='map')return `<a href="https://www.google.com/maps?q=${Number(item.latitude)},${Number(item.longitude)}" target="_blank" rel="noopener noreferrer">Buka peta</a>`;if(kind==='source')return `<p><a href="${safe(item.url||'')}" target="_blank" rel="noopener noreferrer">${safe(item.title||item.text||item.url)}</a></p>`;return `<p>${safe(item.text||'')}</p>`}).join('')}</section>`;
      }
      else if (messageType === 'media_gallery') {
        const items = Array.isArray(p.items) ? p.items.slice(0,10) : [];
        const rendered = [];
        for (const item of items) {
          const mediaId = typeof item === 'string' ? item : (item.mediaId || item.media_id || '');
          const kind = typeof item === 'string' ? 'image' : String(item.type||'image');
          const src = mediaId ? await getMediaUrl(mediaId) : null;
          if (!src) continue;
          if (kind === 'video') rendered.push(`<video src="${safe(src)}" controls playsinline preload="metadata"></video>`);
          else if (kind === 'image' || kind === 'sticker') rendered.push(`<a href="${safe(src)}" target="_blank" rel="noopener"><img src="${safe(src)}" loading="lazy" alt="${safe(typeof item==='string'?'Media':item.name||item.caption||'Media')}"></a>`);
          else rendered.push(`<a href="${safe(src)}" target="_blank" rel="noopener">${svgIcon('document',14)} ${safe(typeof item==='string'?'Unduh berkas':item.name||'Unduh berkas')}</a>`);
        }
        content = `<section class="rich-message rich-media-gallery"><header><b>${safe(p.title||'Galeri media')}</b><span class="meta">${rendered.length} item</span></header><div class="rich-media-gallery-grid">${rendered.join('')}</div>${p.caption?`<p>${safe(p.caption)}</p>`:''}</section>`;
      }
      else if (messageType === 'voice_note' || messageType === 'audio_stream' || messageType === 'lottie_sticker') {
        // The primary mediaId branch above handles the actual binary; this metadata card is used for payload-only compatibility.
        content = `<section class="rich-message rich-media-meta"><b>${safe(messageType==='lottie_sticker'?'Stiker animasi':'Voice note')}</b>${p.transcript?`<p>${safe(p.transcript)}</p>`:''}<div class="meta">${safe(p.durationSeconds||p.duration||0)} detik · metadata media RKA</div></section>`;
      }
      else if (['poll','poll_creation'].includes(messageType) || (messageType === 'rich' && (m.payload?.k === 'poll' || m.payload?._rkaType === 'poll'))) {
        let state = null; try { state = await api(`/messages/${encodeURIComponent(m.id)}/interaction`); } catch (_) {}
        const opts = Array.isArray(p.options) ? p.options.slice(0,12) : (Array.isArray(p.opts) ? p.opts.slice(0,12) : []);
        const mine = new Set(state?.myVotes || []), total = Number(state?.totalVoters || 0);
        const closed = !!state?.closed;
        const optionMarkup = [];
        for (let i = 0; i < opts.length; i++) {
          const o = opts[i], label = typeof o === 'string' ? o : o.text;
          const mediaId = typeof o === 'object' ? String(o.mediaId || o.media_id || '') : '';
          const thumb = mediaId ? await getMediaUrl(mediaId).catch(() => null) : null;
          const count = Number(state?.options?.[i]?.votes || 0), pct = state?.totalVotes ? Math.round(count / state.totalVotes * 100) : 0;
          optionMarkup.push(`<label class="rich-poll-option"><input type="${(p.allowMultiple || p.multi) ? 'checkbox' : 'radio'}" name="poll-${safe(m.id)}" value="${i}" ${mine.has(i) ? 'checked' : ''} ${closed ? 'disabled' : ''}>${thumb ? `<img src="${safe(thumb)}" alt="${safe(typeof o === 'object' ? (o.altText || label) : label)}" loading="lazy" style="width:52px;height:52px;object-fit:cover;border-radius:9px">` : ''}<span>${safe(label || `Pilihan ${i + 1}`)}</span><b>${count}</b><i style="width:${pct}%"></i></label>`);
        }
        content = `<section class="rich-message rich-poll" data-rich-interaction="poll"><header><b>${svgIcon('list',15)} ${safe(p.question || p.q || 'Polling')}</b><span class="meta">${total} peserta · ${(p.allowMultiple || p.multi) ? 'Bisa pilih beberapa' : 'Pilih satu'}</span></header><div class="rich-poll-options">${optionMarkup.join('')}</div><div class="rich-poll-footer"><span>${closed ? 'Polling ditutup' : (mine.size ? 'Suaramu sudah tercatat' : 'Pilih jawaban')}</span><div>${closed ? '' : `<button type="button" data-poll-vote="${safe(m.id)}">Kirim suara</button>`}${!closed && m.senderId === state.me.id ? ` <button type="button" data-poll-close="${safe(m.id)}">Tutup polling</button>` : ''}</div></div></section>`;
      }
      else if (['event','scheduled_call_creation','event_invitation'].includes(messageType)) {
        let state = null; try { state = await api(`/messages/${encodeURIComponent(m.id)}/interaction`); } catch (_) {}
        const c = state?.counts || {};
        const when = p.startsAt || p.starts_at || p.startTime || '';
        content = `<section class="rich-message rich-event"><header><b>${svgIcon('calendar',15)} ${safe(p.title || 'Acara')}</b><span class="meta">EVENT</span></header>${p.description?`<p>${safe(p.description)}</p>`:''}<div class="rich-event-time">${svgIcon('calendar',14)} ${safe(when || 'Waktu belum ditentukan')}${p.location?`<br>${svgIcon('map',14)} ${safe(p.location)}`:''}</div><div class="rich-event-counts"><span>${svgIcon('check',12)} ${Number(c.going||0)} hadir</span><span>${Number(c.maybe||0)} mungkin</span><span>— ${Number(c.declined||0)} tidak</span></div><div class="rich-event-actions">${[['going','Hadir'],['maybe','Mungkin'],['declined','Tidak hadir']].map(([v,l])=>`<button type="button" data-event-rsvp="${v}" data-message-id="${safe(m.id)}" class="${state?.myStatus===v?'active':''}">${l}</button>`).join('')}</div></section>`;
      }
      else if (messageType === 'form' || messageType === 'flow_message') {
        let state = null; try { state = await api(`/messages/${encodeURIComponent(m.id)}/interaction`); } catch (_) {}
        const fields = Array.isArray(p.fields) ? p.fields.slice(0,20) : [];
        content = `<section class="rich-message rich-form"><header><b>${svgIcon('document',15)} ${safe(p.title || 'Formulir')}</b><span class="meta">${state?.submitted?'Terkirim':messageType==='flow_message'?'FLOW':'FORM'}</span></header>${p.description?`<p>${safe(p.description)}</p>`:''}${state?.submitted?'<div class="rich-form-success">✓ Jawaban berhasil dikirim</div>':`<form data-rich-form="${safe(m.id)}">${fields.map(f=>{const key=safe(f.id||f.name||'');const label=safe(f.label||f.name||'Pertanyaan');const required=!!f.required;const type=String(f.type||'text').toLowerCase();if(type==='textarea')return `<label>${label}${required?' *':''}<textarea name="${key}" ${required?'required':''} maxlength="2000"></textarea></label>`;if(type==='select')return `<label>${label}${required?' *':''}<select name="${key}" ${required?'required':''}><option value="">Pilih…</option>${(Array.isArray(f.options)?f.options:[]).slice(0,10).map(o=>`<option value="${safe(o)}">${safe(o)}</option>`).join('')}</select></label>`;if(type==='multiple')return `<fieldset class="rich-flow-multiple"><legend>${label}${required?' *':''}</legend>${(Array.isArray(f.options)?f.options:[]).slice(0,10).map(o=>`<label><input type="checkbox" name="${key}" value="${safe(o)}"><span>${safe(o)}</span></label>`).join('')}</fieldset>`;if(type==='boolean')return `<label class="rich-flow-boolean"><input type="checkbox" name="${key}" value="true"><span>${label}${required?' *':''}</span></label>`;const inputType=['email','number','date'].includes(type)?type:'text';return `<label>${label}${required?' *':''}<input name="${key}" type="${inputType}" maxlength="${type==='number'?80:300}" ${required?'required':''}></label>`}).join('')}<button type="submit">${safe(p.submitLabel||'Kirim jawaban')}</button></form>`}</section>`;
      }
      else if (['product','rich_card','interactive','carousel','carousel_message','rich_response'].includes(messageType)) {
        let interaction = null; try { interaction = await api(`/messages/${encodeURIComponent(m.id)}/interaction`); } catch (_) {}
        const cards = Array.isArray(p.cards) ? p.cards.slice(0, 10) : (messageType === 'rich_card' ? [p] : []);
        const safeImage = value => { try { const u = new URL(String(value || ''), location.href); return u.protocol === 'https:' && u.origin === location.origin ? u.toString() : ''; } catch (_) { return ''; } };
        const actionMarkup = (actions, cardId='') => (Array.isArray(actions) ? actions.slice(0, 6) : []).map(action => {
          const aid = String(action.id || action.actionId || ''); if (!aid) return '';
          return `<button type="button" class="rich-action-button" data-rich-action="${safe(aid)}" data-card-id="${safe(cardId)}">${safe(action.label || action.title || 'Buka')}</button>`;
        }).join('');
        const cardMarkup = card => {
          const cid = String(card.id || card.cardId || ''); const img = safeImage(card.imageUrl || card.image);
          return `<article class="rich-card ${interaction?.selectedCardId===cid?'selected':''}" data-card="${safe(cid)}">${img?`<img class="rich-card-image" src="${safe(img)}" alt="${safe(card.imageAlt || card.title || 'Gambar kartu')}" loading="lazy">`:''}<div class="rich-card-copy"><b>${safe(card.title || 'Kartu')}</b>${card.subtitle?`<small>${safe(card.subtitle)}</small>`:''}<p>${safe(card.description || card.body || card.text || '')}</p>${card.price!==undefined?`<strong>${safe(card.priceLabel || (Number.isFinite(Number(card.price))?new Intl.NumberFormat('id-ID',{style:'currency',currency:card.currency||'IDR',maximumFractionDigits:0}).format(Number(card.price)):card.price))}</strong>`:''}<div class="rich-card-actions">${actionMarkup(card.actions,cid)}${cid?`<button type="button" class="rich-action-button secondary" data-card-select="${safe(cid)}">Pilih</button>`:''}</div></div></article>`;
        };
        const cardsHtml = cards.map(cardMarkup).join('');
        content = `<section class="rich-message rich-interactive"><header><b>${safe(p.title || (['carousel','carousel_message'].includes(messageType)?'Jelajahi pilihan':'Kartu interaktif'))}</b>${p.badge?`<span class="meta">${safe(p.badge)}</span>`:''}</header>${p.body||p.description?`<p>${safe(p.body || p.description)}</p>`:''}${['carousel','carousel_message'].includes(messageType)?`<div class="rich-carousel">${cardsHtml}</div>`:cardsHtml}${!cards.length?actionMarkup(p.actions):''}<div class="meta">${Object.values(interaction?.actionCounts||{}).reduce((a,b)=>a+Number(b||0),0)} interaksi</div></section>`;
      }
      else if (messageType === 'quiz') {
        let interaction = null; try { interaction = await api(`/messages/${encodeURIComponent(m.id)}/interaction`); } catch (_) {}
        const questions = Array.isArray(p.questions) ? p.questions.slice(0, 50) : [];
        const previous = interaction?.mySubmission;
        content = `<section class="rich-message rich-quiz"><header><b>${safe(p.title || 'Kuis')}</b><span class="meta">${questions.length} soal</span></header>${p.description?`<p>${safe(p.description)}</p>`:''}${previous?`<div class="rich-form-success">Selesai · Skor ${Number(previous.score||0)} dari ${Number(previous.total||0)}</div>`:`<form data-quiz-form>${questions.map((q,i)=>`<fieldset class="rich-quiz-question"><legend>${i+1}. ${safe(q.prompt || q.question || `Soal ${i+1}`)}</legend>${(Array.isArray(q.options)?q.options:[]).slice(0,8).map((o,j)=>`<label class="rich-quiz-option"><input type="radio" name="q_${i}" value="${j}"><span>${safe(typeof o==='object'?(o.label||o.text||o.title):o)}</span></label>`).join('')}</fieldset>`).join('')}<button type="submit">Kirim jawaban</button></form>`}</section>`;
      }
      else if (messageType === 'survey') {
        let interaction=null;try{interaction=await api(`/messages/${encodeURIComponent(m.id)}/interaction`);}catch(_){}
        const questions=Array.isArray(p.questions)?p.questions.slice(0,20):[];
        content=`<section class="rich-message rich-survey"><header><b>${safe(p.title||'Survei')}</b><span class="meta">${questions.length} pertanyaan</span></header>${p.description?`<p>${safe(p.description)}</p>`:''}${interaction?.submitted?`<div class="rich-form-success">✓ Jawaban tersimpan · ${Number(interaction?.participants||0)} peserta</div>`:`<form data-survey-form>${questions.map((q,i)=>{const kind=String(q.type||'single').toLowerCase(),label=safe(q.prompt||q.question||`Pertanyaan ${i+1}`);if(kind==='text'||kind==='textarea')return `<fieldset><legend>${i+1}. ${label}${q.required?' *':''}</legend>${kind==='textarea'?`<textarea name="s_${i}" maxlength="2000" ${q.required?'required':''}></textarea>`:`<input name="s_${i}" maxlength="2000" ${q.required?'required':''}>`}</fieldset>`;return `<fieldset><legend>${i+1}. ${label}${q.required?' *':''}</legend>${(Array.isArray(q.options)?q.options:[]).slice(0,12).map(o=>{const value=String(typeof o==='object'?(o.value??o.label??o.text??''):o);return `<label class="rich-quiz-option"><input type="${kind==='multiple'?'checkbox':'radio'}" name="s_${i}" value="${safe(value)}"><span>${safe(value)}</span></label>`}).join('')}</fieldset>`}).join('')}<button type="submit">Kirim survei</button></form>`}</section>`;
      }
      else if (messageType === 'bot_feedback') {
        let interaction=null;try{interaction=await api(`/messages/${encodeURIComponent(m.id)}/interaction`);}catch(_){}
        const mine=interaction?.myScore;
        content=`<section class="rich-message rich-feedback"><header><b>${safe(p.title||p.question||'Nilai jawaban bot')}</b><span class="meta">${Number(interaction?.total||0)} penilaian</span></header>${mine?`<div class="rich-form-success">Penilaian kamu: ${Number(mine)}/5 · Rata-rata ${Number(interaction?.average||0).toFixed(1)}/5</div>`:`<form data-feedback-form><div class="rich-feedback-scale">${[1,2,3,4,5].map(n=>`<button type="button" data-feedback-score="${n}">${n}</button>`).join('')}</div><input type="hidden" name="score"><textarea name="comment" maxlength="500" placeholder="Komentar opsional…"></textarea><button type="submit">Kirim penilaian</button></form>`}</section>`;
      }
      else if (messageType === 'reminder') {
        let interaction=null;try{interaction=await api(`/messages/${encodeURIComponent(m.id)}/interaction`);}catch(_){}
        const due=p.dueAt||p.due_at||p.remindAt||'',snoozed=interaction?.snoozedUntil?new Date(interaction.snoozedUntil).toLocaleString():'';
        content=`<section class="rich-message rich-reminder"><header><b>${safe(p.title||p.text||'Pengingat')}</b><span class="meta">${interaction?.acknowledged?'Selesai':snoozed?`Ditunda sampai ${safe(snoozed)}`:'Pengingat'}</span></header>${p.description?`<p>${safe(p.description)}</p>`:''}${due?`<div class="meta">Waktu: ${safe(new Date(due).toLocaleString())}</div>`:''}${interaction?.acknowledged?'<div class="rich-form-success">✓ Sudah ditandai selesai</div>':`<div class="rich-card-actions"><button type="button" data-reminder-ack>Selesai</button><button type="button" data-reminder-snooze="15m">Tunda 15 menit</button><button type="button" data-reminder-snooze="1h">Tunda 1 jam</button></div>`}</section>`;
      }
      else if (['task','task_update','checklist','tasks'].includes(messageType)) {
        let interaction = null; try { interaction = await api(`/messages/${encodeURIComponent(m.id)}/interaction`); } catch (_) {}
        const items = Array.isArray(interaction?.items) ? interaction.items : (Array.isArray(p.items)?p.items.map((x,i)=>typeof x==='string'?{t:x,d:0,id:`item_${i+1}`}:{...x,t:x.title||x.text||x.t,d:x.done||x.d?1:0}):[]);
        const done = Number(interaction?.done ?? items.filter(x=>x.d||x.done).length);
        content = `<section class="rich-message rich-tasks"><header><b>${safe(p.title || 'Checklist bersama')}</b><span class="meta">${done}/${items.length} selesai</span></header><div class="rich-task-list">${items.map((item,i)=>`<label class="rich-task-item"><input type="checkbox" data-task-toggle="${i}" ${(item.d||item.done)?'checked':''} ${interaction?.closed?'disabled':''}><span>${safe(item.t || item.title || item.text || `Tugas ${i+1}`)}</span>${item.assignedTo?`<small>Ditugaskan</small>`:''}</label>`).join('')}</div>${interaction?.closed?'<div class="meta">Daftar ditutup</div>':`<form data-task-add class="rich-task-add"><input name="text" maxlength="120" placeholder="Tambah tugas…" required><button type="submit">Tambah</button></form>`}</section>`;
      }
      else if (['catalog_message','product_catalog','product','product_variant','product_collection','shop_storefront'].includes(messageType)) {
        let interaction = null; try { interaction = await api(`/messages/${encodeURIComponent(m.id)}/interaction`); } catch (_) {}
        const products = Array.isArray(p.products)?p.products:(Array.isArray(p.items)?p.items:((p.id||p.productId||p.sku)?[p]:[]));
        const cart = interaction?.cart || [];
        const orders = interaction?.orders || [];
        const money = value => new Intl.NumberFormat('id-ID',{style:'currency',currency:p.currency||'IDR',maximumFractionDigits:0}).format(Number(value||0));
        const orderMarkup = orders.slice(0,20).map(order => {
          const seller = order.sellerId === state.me.id;
          const actions = seller ? (order.status==='baru' ? [['ditolak','Tolak'],['diterima','Terima']] : order.status==='diterima' ? [['dikirim','Tandai dikirim']] : order.status==='dikirim' ? [['selesai','Tandai selesai']] : []) : (order.status==='baru' ? [['batal','Batalkan']] : []);
          return `<article class="rich-order-row"><div><b>Pesanan ${safe(order.id.slice(-8))}</b><span class="meta">${safe(order.status)} · ${money(order.total)}</span></div><div>${(order.items||[]).map(item=>`<small>${safe(item.title)} × ${Number(item.quantity||1)}</small>`).join('')}</div><div class="rich-card-actions">${actions.map(([status,label])=>`<button type="button" data-order-status="${status}" data-order-id="${safe(order.id)}">${label}</button>`).join('')}</div></article>`;
        }).join('');
        content = `<section class="rich-message rich-catalog"><header><b>${safe(p.title || 'Katalog produk')}</b><span class="meta">${products.length} produk</span></header><div class="rich-catalog-grid">${products.slice(0,50).map((product,i)=>{const pid=String(product.id||product.productId||product.sku||`product_${i+1}`);const price=Number(product.price??product.unitPrice??product.amount);const img=String(product.imageUrl||product.image||'');let src='';try{const u=new URL(img,location.href);if(u.protocol==='https:')src=u.toString();}catch(_){}return `<article class="rich-product">${src?`<img src="${safe(src)}" alt="${safe(product.title||product.name||'Produk')}" loading="lazy">`:''}<b>${safe(product.title||product.name||'Produk')}</b><p>${safe(product.description||'')}</p><strong>${money(price)}</strong><button type="button" data-cart-add="${safe(pid)}">Tambah ke keranjang</button></article>`}).join('')}</div><div class="rich-cart"><b>Keranjang · ${cart.reduce((n,x)=>n+Number(x.quantity||0),0)} item</b>${cart.map(item=>`<div>${safe(item.title)} × ${Number(item.quantity||0)} <span>${money(Number(item.price||0)*Number(item.quantity||0))}</span><button type="button" data-cart-remove="${safe(item.productId)}">Hapus</button></div>`).join('')}<strong>Total: ${money(interaction?.cartTotal||0)}</strong>${cart.length?'<button type="button" data-order-create>Ajukan pesanan</button>':''}</div>${orders.length?`<div class="rich-orders"><b>Pesanan di percakapan</b>${orderMarkup}</div>`:''}</section>`;
      }
      else if (messageType === 'order') {
        let interaction=null;try{interaction=await api(`/messages/${encodeURIComponent(m.id)}/interaction`);}catch(_){}
        const order=interaction?.orders?.[0]||null;const status=order?.status||interaction?.status||'baru';
        const lines=Array.isArray(order?.items)?order.items:(Array.isArray(p.items)?p.items:[]);
        content=`<section class="rich-message rich-order"><header><b>${safe(p.title||'Pesanan')}</b><span class="meta">${safe(status)}</span></header>${lines.map(x=>`<div>${safe(x.title||x.n||x.name)} × ${Number(x.quantity||x.q||1)}</div>`).join('')}<strong>Total ${safe(order?.total??p.total??'')}</strong><div class="meta">Status pesanan: ${safe(status)}</div>${!order&&m.senderId!==state.me.id&&status==='baru'?'<div class="rich-card-actions"><button type="button" data-order-status="ditolak">Tolak</button><button type="button" data-order-status="diterima">Terima</button></div>':(!order&&m.senderId!==state.me.id&&status==='diterima'?'<button type="button" data-order-status="dikirim">Tandai dikirim</button>':(!order&&m.senderId===state.me.id&&status==='baru'?'<button type="button" data-order-status="batal">Batalkan pesanan</button>':''))}</section>`;
      }
      else if (messageType === 'album' || messageType === 'media_gallery' || messageType === 'file_bundle') {
        const items = Array.isArray(p.items)?p.items.slice(0,20):[]; const parts=[];
        for (const item of items) { const mediaId=typeof item==='string'?item:(item.mediaId||item.media_id); if(!mediaId)continue; try{const src=await getMediaUrl(mediaId);if(!src)continue;const label=typeof item==='string'?'Lampiran':(item.name||item.title||'Lampiran');parts.push(messageType==='album'?`<a href="${safe(src)}" target="_blank" rel="noopener"><img src="${safe(src)}" alt="${safe(label)}" loading="lazy"></a>`:`<a class="rich-file-row" href="${safe(src)}" target="_blank" rel="noopener">${svgIcon('document',14)} ${safe(label)}</a>`);}catch(_){}}
        content=`<section class="rich-message rich-media-bundle"><b>${messageType==='album'?'Album media':'Paket file'} · ${parts.length}</b><div class="rich-media-grid">${parts.join('')}</div></section>`;
      }
      else if (messageType === 'audio_transcript') content = `<section class="rich-message rich-transcript"><b>${safe(p.title || 'Transkrip audio')}</b><details><summary>Lihat transkrip</summary><p>${safe(p.transcript || p.text || '')}</p></details></section>`;
      else if (messageType === 'sticker_pack') content = `<section class="rich-message rich-sticker-pack"><b>${safe(p.title || p.name || 'Paket stiker')}</b><div>${(Array.isArray(p.stickers)?p.stickers:[]).slice(0,30).map(x=>`<span>${safe(x.name||x.emoji||'Stiker')}</span>`).join('')}</div></section>`;
      else if (messageType === 'game_card') {
        const html = String(p.html || '');
        content = `<section class="rich-message rich-game-card"><header><b>${safe(p.title||'Mini game')}</b><span class="meta">${safe(p.category||'puzzle').toUpperCase()} · OFFLINE</span></header>${p.description?`<p>${safe(p.description)}</p>`:''}<iframe class="rich-game-frame" title="${safe(p.title||'Mini game')}" sandbox="allow-scripts" referrerpolicy="no-referrer" loading="lazy" srcdoc="${safe(html)}"></iframe><div class="meta">Game sandbox · tidak punya akses ke cookie, jaringan, atau halaman utama</div></section>`;
      }
      else if (messageType === 'poll_snapshot') {
        const options = Array.isArray(p.options)?p.options.slice(0,12):[]; const total = Math.max(0,Number(p.totalVotes||p.totalVoters||0));
        content = `<section class="rich-message rich-poll-snapshot"><header><b>${svgIcon('list',15)} ${safe(p.question||'Hasil polling')}</b><span class="meta">${total} suara</span></header>${options.map((o,i)=>{const label=typeof o==='string'?o:(o.text||`Opsi ${i+1}`);const votes=Math.max(0,Number(typeof o==='object'?o.votes:0));const pct=total?Math.min(100,Math.round(votes/total*100)):0;return `<div class="rich-poll-snapshot-row"><div><span>${safe(label)}</span><b>${votes}</b></div><progress max="100" value="${pct}"></progress></div>`}).join('')}<div class="meta">Snapshot hanya-baca · identitas pemilih tidak dibagikan</div></section>`;
      }
      else if (messageType === 'sticker_pack_message') {
        const items = Array.isArray(p.items)?p.items.slice(0,30):[]; const thumbs=[];
        for (const item of items) { const mediaId=typeof item==='string'?item:(item.mediaId||item.media_id||''); if(!mediaId)continue; const src=await getMediaUrl(mediaId).catch(()=>null); if(src)thumbs.push(`<a href="${safe(src)}" target="_blank" rel="noopener noreferrer"><img src="${safe(src)}" alt="${safe(typeof item==='string'?'Stiker':item.name||'Stiker')}" loading="lazy"></a>`); }
        content = `<section class="rich-message rich-sticker-pack"><header><b>${safe(p.title||p.packName||'Paket stiker')}</b><span class="meta">${thumbs.length} stiker</span></header><div class="rich-sticker-pack-grid">${thumbs.join('')}</div></section>`;
      }
      else if (messageType === 'route_card') {
        const stops = Array.isArray(p.stops)?p.stops.slice(0,10):[]; const labels=stops.map(x=>String(x.address||x.label||(x.latitude!==undefined&&x.longitude!==undefined?`${x.latitude},${x.longitude}`:''))).filter(Boolean);
        const travel=String(p.travelMode||'driving'); const origin=labels[0]||''; const destination=labels[labels.length-1]||''; const waypoints=labels.slice(1,-1).join('|');
        const maps=`https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(origin)}&destination=${encodeURIComponent(destination)}&waypoints=${encodeURIComponent(waypoints)}&travelmode=${encodeURIComponent(travel)}`;
        content = `<section class="rich-message rich-route-card"><header><b>${svgIcon('map',15)} ${safe(p.title||'Rute')}</b><span class="meta">${safe(travel)}</span></header><ol>${stops.map((x,i)=>`<li><b>${i+1}. ${safe(x.label||x.address||`${x.latitude}, ${x.longitude}`)}</b>${x.note?`<small>${safe(x.note)}</small>`:''}</li>`).join('')}</ol><a href="${safe(maps)}" target="_blank" rel="noopener noreferrer">Buka rute di Maps</a></section>`;
      }
      else if (messageType === 'motion_photo') {
        const stillId = String(p.stillMediaId || ''), motionId = String(p.motionMediaId || '');
        const stillSrc = stillId ? await getMediaUrl(stillId).catch(() => null) : null;
        const motionSrc = motionId ? await getMediaUrl(motionId).catch(() => null) : null;
        content = `<section class="rich-message rich-motion-photo"><header><b>${svgIcon('image',15)} ${safe(p.title || 'Motion photo')}</b><span class="meta">FOTO + GERAK</span></header>${stillSrc ? `<img class="rich-motion-still" src="${safe(stillSrc)}" alt="${safe(p.altText || p.caption || 'Foto bergerak')}" loading="lazy">` : '<div class="meta">Foto pratinjau tidak tersedia.</div>'}${motionSrc ? `<video class="rich-media-video" src="${safe(motionSrc)}" controls playsinline preload="metadata"></video>` : '<div class="meta">Klip gerak tidak tersedia.</div>'}${p.caption ? `<p>${safe(p.caption)}</p>` : ''}<div class="meta">Klip hanya diputar saat tombol play ditekan · ${Math.max(0,Number(p.durationSeconds||0))} detik</div></section>`;
      }
      else if (messageType === 'sticker_annotation' || messageType === 'media_annotation_card') {
        const mediaId = String(p.targetMediaId || '');
        const targetSrc = mediaId ? await getMediaUrl(mediaId).catch(() => null) : null;
        const overlays = [];
        for (const item of (Array.isArray(p.annotations) ? p.annotations.slice(0,20) : [])) {
          const x = Math.max(0,Math.min(100,Number(item.x)||0)), y = Math.max(0,Math.min(100,Number(item.y)||0));
          const width = Math.max(2,Math.min(80,Number(item.width)||18)), height = Math.max(2,Math.min(80,Number(item.height)||18));
          const kind = String(item.kind||item.type||'text');
          let value = safe(item.text || item.emoji || '');
          if (kind === 'sticker' && item.stickerMediaId) { const src = await getMediaUrl(String(item.stickerMediaId)).catch(()=>null); value = src ? `<img src="${safe(src)}" alt="Stiker anotasi" loading="lazy">` : ''; }
          overlays.push(`<span class="rich-annotation rich-annotation-${safe(kind)}" style="left:${x}%;top:${y}%;width:${width}%;min-height:${height}%">${value}</span>`);
        }
        content = `<section class="rich-message rich-annotation-card"><header><b>${svgIcon('layers',15)} ${safe(p.title || 'Anotasi media')}</b><span class="meta">${overlays.length} layer</span></header>${targetSrc ? `<div class="rich-annotation-canvas"><img src="${safe(targetSrc)}" alt="Media dengan anotasi" loading="lazy">${overlays.join('')}</div>` : '<div class="meta">Media dasar tidak tersedia.</div>'}${p.caption ? `<p>${safe(p.caption)}</p>` : ''}<div class="meta">Anotasi ditempatkan berdasarkan persentase posisi media.</div></section>`;
      }
      else if (messageType === 'question_response_message') content = `<section class="rich-message rich-linked-response"><small class="meta">JAWABAN PERTANYAAN</small><b>${safe(p.questionTitle || 'Respons')}</b><p>${safe(p.text || p.responseText || '')}</p><div class="meta">Pertanyaan: ${safe(p.questionMessageId || '—')}${p.optionId ? ` · opsi ${safe(p.optionId)}` : ''}</div></section>`;
      else if (messageType === 'status_question_answer_message') content = `<section class="rich-message rich-linked-response"><small class="meta">JAWABAN STATUS</small><b>${safe(p.statusTitle || 'Balasan pertanyaan status')}</b><p>${safe(p.text || '')}</p><div class="meta">Status asal: ${safe(p.statusMessageId || '—')}</div></section>`;
      else if (messageType === 'status_quoted_message') {
        const thumb = p.thumbnailMediaId ? await getMediaUrl(String(p.thumbnailMediaId)).catch(()=>null) : null;
        content = `<section class="rich-message rich-status-quote"><small class="meta">${safe(String(p.kind||'quote').replaceAll('_',' ').toUpperCase())}</small>${thumb ? `<img src="${safe(thumb)}" alt="Pratinjau status" loading="lazy">` : ''}<blockquote>${safe(p.text || '')}</blockquote><div class="meta">Status asal: ${safe(p.originalStatusId || '—')}</div></section>`;
      }
      else if (messageType === 'poll_add_option_message') content = `<section class="rich-message rich-poll-option-proposal"><small class="meta">USULAN OPSI POLLING</small><b>${safe(p.optionText || '')}</b>${p.note ? `<p>${safe(p.note)}</p>` : ''}<div class="meta">Polling: ${safe(p.pollMessageId || '—')} · Usulan belum mengubah polling; pemilik polling perlu meninjau.</div></section>`;
      else if (messageType === 'code_block' || messageType === 'code_block_v2') content = `<section class="rich-message"><b>${safe(p.title || p.language || 'Kode')}</b><pre><code>${safe(p.code || '')}</code></pre></section>`;
      else if (messageType === 'table' || messageType === 'table_data') {
        const cols = Array.isArray(p.columns) ? p.columns.slice(0, 12) : [];
        const rows = Array.isArray(p.rows) ? p.rows.slice(0, 30) : [];
        content = `<section class="rich-message"><b>${safe(p.title || 'Tabel')}</b><div style="overflow:auto"><table><thead><tr>${cols.map(c => `<th>${safe(typeof c === 'string' ? c : c.title || c.name || '')}</th>`).join('')}</tr></thead><tbody>${rows.map(row => `<tr>${(Array.isArray(row) ? row : []).slice(0, 12).map(cell => `<td>${safe(cell)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></section>`;
      }
      else if (messageType === 'map' || messageType === 'map_data' || messageType === 'location') {
        const lat = Number(p.latitude), lng = Number(p.longitude);
        content = Number.isFinite(lat) && lat >= -90 && lat <= 90 && Number.isFinite(lng) && lng >= -180 && lng <= 180
          ? `<section class="rich-message"><b>${svgIcon('map',15)} ${safe(p.title || p.name || 'Lokasi')}</b><div>${safe(p.address || '')}</div><a target="_blank" rel="noopener noreferrer" href="https://www.google.com/maps?q=${lat},${lng}">Buka lokasi di peta</a></section>`
          : `<section class="rich-message"><b>${safe(p.title || 'Peta')}</b><div>${safe(p.description || p.address || '')}</div></section>`;
      }
      else if (messageType === 'latex') content = `<section class="rich-message"><b>Matematika</b><code>${safe(p.expression || p.latex || p.text || '')}</code></section>`;
      else if (messageType === 'live_location') content = `<section class="rich-message"><b>${svgIcon('map',15)} Lokasi langsung</b><div>${safe(p.name || p.address || '')}</div><div class="meta">${p.active ? 'Sedang berbagi' : 'Berakhir'}</div></section>`;
      else if (messageType === 'call_event') content = `<div class="rich-message">${svgIcon('phone',15)} ${safe(p.event || 'Peristiwa panggilan')}</div>`;
      else if (messageType === 'system') content = `<div class="meta">${safe(p.event || m.text || 'Peristiwa sistem')}</div>`;
      else if (['button_reply','list_reply'].includes(messageType)) content = `<section class="rich-message"><small class="meta">${messageType==='button_reply'?'Balasan tombol':'Pilihan daftar'}</small><b>${safe(p.title||p.prompt||p.selectedTitle||'Pilihan diterima')}</b><div>${safe(p.selectedLabel||p.title||p.text||p.id||'')}</div></section>`;
      else if (['message_edit','message_revoke'].includes(messageType)) content = `<div class="meta">${messageType==='message_edit'?'Pesan diperbarui':'Pesan ditarik'}${p.targetMessageId?` · ${safe(p.targetMessageId)}`:''}</div>`;
      else if (['poll_result','poll_end'].includes(messageType)) content = `<section class="rich-message"><b>${safe(p.title||p.question||'Hasil polling')}</b>${(Array.isArray(p.options)?p.options:[]).slice(0,12).map((o,i)=>`<div class="poll-option">${safe(typeof o==='string'?o:(o.text||o.title||`Opsi ${i+1}`))}<span>${Number(o.votes||o.count||0)} suara</span></div>`).join('')}<div class="meta">${messageType==='poll_end'?'Polling ditutup':'Ringkasan hasil'}</div></section>`;
      else if (['group_invite','community_invite'].includes(messageType)) { const code=String(p.inviteCode||p.code||'');let url=String(p.inviteUrl||p.url||'');if(!url&&code)url=`${location.origin}/web/#/join/${encodeURIComponent(code)}`;try{const u=new URL(url,location.href);if(u.protocol==='https:'||u.origin===location.origin)url=u.toString();else url='';}catch(_){url='';}content=`<section class="rich-message"><b>${safe(p.title||'Undangan grup')}</b><p>${safe(p.description||p.groupName||'Kamu diundang untuk bergabung.')}</p>${url?`<a href="${safe(url)}" target="_blank" rel="noopener noreferrer">Lihat undangan</a>`:'<span class="meta">Tautan undangan tidak tersedia.</span>'}</section>`; }
      else if (messageType === 'channel_invite') content = `<section class="rich-message"><b>${safe(p.title||p.channelName||'Undangan channel')}</b><p>${safe(p.description||'Undangan untuk mengikuti channel.')}</p><div class="meta">${safe(p.username||p.channelId||'Channel RKA')}</div></section>`;
      else if (['story_reply','status_mention'].includes(messageType)) content = `<section class="rich-message"><small class="meta">${messageType==='story_reply'?'Balasan status':'Mention status'}</small><div>${safe(p.text||p.body||p.caption||'')}</div>${p.storyId?`<div class="meta">Status: ${safe(p.storyId)}</div>`:''}</section>`;
      else if (['thread_info','forward_info'].includes(messageType)) content = `<section class="rich-message"><b>${messageType==='thread_info'?'Percakapan berutas':'Info pesan diteruskan'}</b><div>${safe(p.title||p.text||p.originName||p.sourceName||'')}</div>${p.replyCount!==undefined?`<div class="meta">${Number(p.replyCount)} balasan</div>`:''}${p.originalMessageId?`<div class="meta">Pesan asal: ${safe(p.originalMessageId)}</div>`:''}</section>`;
      else if (messageType === 'link_preview') {let url='';try{const u=new URL(String(p.url||''));if(u.protocol==='https:'&&!u.username&&!u.password)url=u.toString();}catch(_){}content=`<section class="rich-message link-preview"><small class="meta">${safe(p.siteName||p.domain||'LINK')}</small><b>${safe(p.title||p.domain||'Pratinjau tautan')}</b><p>${safe(p.description||'')}</p>${url?`<a href="${safe(url)}" target="_blank" rel="noopener noreferrer">Buka tautan</a>`:''}</section>`; }
      else if (['rich_text','bot_command','bot_progress'].includes(messageType)) {const progress=Math.max(0,Math.min(100,Number(p.progress||p.percent||0)));content=`<section class="rich-message"><b>${safe(p.title||p.command||p.name||(messageType==='bot_progress'?'Proses bot':'Teks kaya'))}</b><div>${safe(p.body||p.text||p.description||p.commandText||'')}</div>${messageType==='bot_progress'?`<progress max="100" value="${progress}"></progress><div class="meta">${progress}%</div>`:''}</section>`;}
      else if (['channel_post','group_announcement','community_event'].includes(messageType)) content = `<section class="rich-message"><small class="meta">${messageType==='channel_post'?'Posting channel':messageType==='group_announcement'?'Pengumuman grup':'Acara komunitas'}</small><b>${safe(p.title||p.name||'')}</b><p>${safe(p.body||p.text||p.description||'')}</p>${p.startsAt?`<div class="meta">${safe(p.startsAt)}</div>`:''}</section>`;
      else if (['bot_app_card','bot_inline_result','bot_menu'].includes(messageType)) {const rows=Array.isArray(p.items)?p.items:Array.isArray(p.results)?p.results:Array.isArray(p.commands)?p.commands:[];content=`<section class="rich-message"><b>${safe(p.title||p.name||(messageType==='bot_menu'?'Menu bot':'Aplikasi bot'))}</b><p>${safe(p.description||p.body||'')}</p>${rows.slice(0,20).map((x,i)=>`<div class="poll-option">${safe(typeof x==='string'?x:(x.title||x.label||x.name||x.command||`Item ${i+1}`))}</div>`).join('')}</section>`;}
      else if (['user_profile_card','shared_profile','business_profile'].includes(messageType)) content = `<section class="rich-message"><b>${safe(p.displayName||p.name||p.businessName||'Profil')}</b><div>${safe(p.bio||p.description||p.about||'')}</div>${p.username?`<div class="meta">@${safe(p.username)}</div>`:''}${p.website?`<div>${safe(p.website)}</div>`:''}${p.phone?`<div>${safe(p.phone)}</div>`:''}</section>`;
      else if (['shipping_update','invoice','payment_receipt'].includes(messageType)) content = `<section class="rich-message"><small class="meta">${messageType==='shipping_update'?'Pembaruan pengiriman':messageType==='invoice'?'Invoice':'Informasi pembayaran'}</small><b>${safe(p.title||p.trackingNumber||p.invoiceNumber||'Rincian transaksi')}</b><div>${safe(p.description||p.status||p.providerStatus||'')}</div>${p.total!==undefined||p.amount!==undefined?`<strong>${safe(p.currency||'IDR')} ${Number(p.total??p.amount).toLocaleString('id-ID')}</strong>`:''}<div class="meta">Informasi ini bukan pemrosesan atau konfirmasi pembayaran otomatis.</div></section>`;
      else if (messageType === 'form_response') {const answers=p.answers&&typeof p.answers==='object'?Object.entries(p.answers).slice(0,20):[];content=`<section class="rich-message"><b>${safe(p.title||'Jawaban formulir')}</b>${answers.map(([k,v])=>`<div class="poll-option"><b>${safe(k)}</b><span>${safe(Array.isArray(v)?v.join(', '):v)}</span></div>`).join('')}</section>`;}
      else if (['location_request','location_share_end'].includes(messageType)) content = `<section class="rich-message"><b>${messageType==='location_request'?'Permintaan lokasi':'Berbagi lokasi dihentikan'}</b><div>${safe(p.title||p.message||p.description||'')}</div><div class="meta">Berbagi lokasi memerlukan persetujuan eksplisit dari penerima.</div></section>`;
      else if (messageType === 'reaction_summary') content = `<section class="rich-message"><b>Ringkasan reaksi</b>${(Array.isArray(p.reactions)?p.reactions:[]).slice(0,12).map(x=>`<div class="poll-option">${safe(x.emoji||'')} <span>${Number(x.count||0)}</span></div>`).join('')}</section>`;
      else if (messageType === 'generic_extension') {
        const components = Array.isArray(p.components) ? p.components.slice(0, 24) : [];
        const renderComponent = (item) => {
          const kind = String(item?.kind || item?.type || 'text');
          if (kind === 'heading') return `<h4>${safe(item.text || '')}</h4>`;
          if (kind === 'badge') return `<span class="meta">${safe(item.text || '')}</span>`;
          if (kind === 'key_value') return `<div class="poll-option"><b>${safe(item.label || '')}</b><span>${safe(item.value || '')}</span></div>`;
          if (kind === 'list') return `<ul>${(Array.isArray(item.items) ? item.items.slice(0,12) : []).map(x => `<li>${safe(x)}</li>`).join('')}</ul>`;
          if (kind === 'code') return `<pre><code>${safe(item.code || '')}</code></pre>`;
          if (kind === 'quote') return `<blockquote>${safe(item.text || '')}</blockquote>`;
          if (kind === 'divider') return '<hr>';
          return `<p>${safe(item.text || item.value || '')}</p>`;
        };
        content = `<section class="rich-message"><small class="meta">${safe(p.namespace || 'DEVELOPER EXTENSION')}</small><b>${safe(p.title || p.name || 'Ekstensi RKA')}</b>${components.map(renderComponent).join('') || `<p>${safe(p.body || p.text || p.description || '')}</p>`}<div class="meta">${safe(p.schemaVersion || '1.0.0')} · Komponen deklaratif tervalidasi</div></section>`;
      }
      else if (messageType === 'call_log_message') {
        const status = String(p.outcome || 'unknown').replaceAll('_',' ');
        const participants = Array.isArray(p.participants) ? p.participants.slice(0,20) : [];
        content = `<section class="rich-message"><small class="meta">${p.isVideo ? 'PANGGILAN VIDEO' : 'PANGGILAN SUARA'}</small><b>${safe(status)}</b><p>${Math.max(0,Number(p.durationSeconds||0))} detik · ${safe(String(p.callType||'regular').replaceAll('_',' '))}</p>${participants.map(x=>`<div class="poll-option">${safe(x.name||'Peserta')} <span>${safe(x.outcome||'')}</span></div>`).join('')}<div class="meta">Ringkasan riwayat · tidak memulai panggilan</div></section>`;
      }
      else if (messageType === 'status_add_yours_message') content = `<section class="rich-message"><small class="meta">ADD YOURS</small><b>${safe(p.title||'Tambahkan milikmu')}</b><p>${safe(p.prompt||'')}</p>${p.hashtag?`<div class="meta">${safe(p.hashtag)}</div>`:''}<div class="meta">Kontribusi status bersifat pilihan</div></section>`;
      else if (messageType === 'status_notification_message') content = `<section class="rich-message"><small class="meta">AKTIVITAS STATUS</small><b>${safe(String(p.notificationType||'status update').replaceAll('_',' '))}</b><p>${safe(p.text||p.actorName||'Aktivitas pada status')}</p><div class="meta">Status asal · ${safe(p.originalStatusId||'')}</div></section>`;
      else if (messageType === 'status_sticker_interaction_message') content = `<section class="rich-message"><small class="meta">REAKSI STIKER STATUS</small><b>${safe(p.actorName||'Seseorang')} memberi reaksi stiker</b><div>${safe(p.stickerKey||'Stiker')}</div><div class="meta">Status · ${safe(p.statusMessageId||'')}</div></section>`;
      else if (messageType === 'request_location_update_message') content = `<section class="rich-message"><small class="meta">PEMBARUAN PERMINTAAN LOKASI</small><b>Permintaan lokasi dibatalkan</b><p>${safe(p.reason||'Berbagi lokasi tidak dilanjutkan.')}</p><div class="meta">Permintaan · ${safe(p.requestMessageId||'')} · Tidak ada koordinat yang dibagikan</div></section>`;
      else if (messageType === 'video_end_card') {
        let profileUrl=''; try { const u=new URL(String(p.profileUrl||'')); if(u.protocol==='https:'&&!u.username&&!u.password)profileUrl=u.toString(); } catch(_) {}
        const thumbSrc = p.thumbnailMediaId ? await getMediaUrl(String(p.thumbnailMediaId)).catch(() => null) : null;
        const avatarSrc = p.profilePictureMediaId ? await getMediaUrl(String(p.profilePictureMediaId)).catch(() => null) : null;
        content = `<section class="rich-message"><small class="meta">VIDEO SELESAI</small>${thumbSrc ? `<img src="${safe(thumbSrc)}" alt="Thumbnail video" loading="lazy" style="width:100%;max-height:180px;object-fit:cover;border-radius:12px">` : ''}<div style="display:flex;align-items:center;gap:10px;margin-top:9px">${avatarSrc ? `<img src="${safe(avatarSrc)}" alt="Profil kreator" loading="lazy" style="width:36px;height:36px;border-radius:50%;object-fit:cover">` : ''}<b>@${safe(p.username||'creator')}</b></div><p>${safe(p.caption||'')}</p>${profileUrl?`<a href="${safe(profileUrl)}" target="_blank" rel="noopener noreferrer">Lihat profil kreator</a>`:''}<div class="meta">Kartu penutup video</div></section>`;
      }
      else if (messageType === 'group_mention_card') {
        const mentions = Array.isArray(p.mentions) ? p.mentions.slice(0, 30) : [];
        content = `<section class="rich-message"><small class="meta">GROUP MENTIONS · VISUAL</small><b>${safe(p.groupName || p.title || 'Mention grup')}</b><p>${safe(p.message || '')}</p><div class="rich-poll-options">${mentions.map(x => `<div class="poll-option"><b>@${safe(x.displayName || 'anggota')}</b><small class="meta">Mention visual · tidak memicu ping</small></div>`).join('')}</div><div class="meta">Kartu referensi anggota; tidak mengubah peran atau keanggotaan</div></section>`;
      }
      else if (messageType === 'bot_forwarded_card') {
        let sourceUrl = ''; try { const u = new URL(String(p.sourceUrl || '')); if (u.protocol === 'https:' && !u.username && !u.password) sourceUrl = u.toString(); } catch (_) {}
        content = `<section class="rich-message"><small class="meta">RINGKASAN TERUSAN BOT</small><b>${safe(p.title || 'Konten diteruskan')}</b><p>${safe(p.summary || '')}</p><div class="meta">Dibagikan oleh ${safe(p.botName || 'Bot')} · ${safe(p.sourceLabel || 'Sumber tidak dicantumkan')}</div>${sourceUrl ? `<a href="${safe(sourceUrl)}" target="_blank" rel="noopener noreferrer">Buka sumber</a>` : ''}</section>`;
      }
      else if (messageType === 'newsletter_admin_profile_card') {
        const avatar = p.avatarMediaId ? await getMediaUrl(String(p.avatarMediaId)).catch(() => null) : null;
        let channelUrl = ''; try { const u = new URL(String(p.channelUrl || '')); if (u.protocol === 'https:' && !u.username && !u.password) channelUrl = u.toString(); } catch (_) {}
        content = `<section class="rich-message"><small class="meta">PROFIL ADMIN CHANNEL</small><div style="display:flex;align-items:center;gap:10px">${avatar ? `<img src="${safe(avatar)}" alt="Avatar admin" style="width:44px;height:44px;border-radius:50%;object-fit:cover">` : ''}<div><b>${safe(p.adminDisplayName || 'Admin')}</b><div class="meta">${safe(p.channelName || 'Channel')}</div></div></div>${p.about ? `<p>${safe(p.about)}</p>` : ''}<div class="meta">ID channel · ${safe(p.channelId || '')}</div>${channelUrl ? `<a href="${safe(channelUrl)}" target="_blank" rel="noopener noreferrer">Buka channel</a>` : ''}<div class="meta">Kartu profil publik · tidak memberikan hak admin</div></section>`;
      }
      else if (['newsletter_admin_invite_card', 'newsletter_admin_invite'].includes(messageType)) {
        content = `<section class="rich-message"><small class="meta">UNDANGAN TINJAUAN ADMIN</small><b>${safe(p.channelName || 'Channel')}</b><p>${safe(p.message || 'Undangan untuk meninjau akses admin channel.')}</p><div class="meta">Pengundang: ${safe(p.inviterName || 'Admin')} · Berlaku sampai ${safe(p.expiresAt || '—')}</div><div class="meta">Undangan informatif. Hak admin tidak berubah sampai konfirmasi melalui alur izin channel.</div></section>`;
      }
      else if (messageType === 'scheduled_call_update_card') {
        const cancel = String(p.updateType || '').toLowerCase() === 'cancel';
        content = `<section class="rich-message"><small class="meta">PEMBARUAN JADWAL PANGGILAN</small><b>${cancel ? 'Jadwal panggilan dibatalkan' : 'Jadwal panggilan diubah'}</b>${p.scheduledAt ? `<p>Waktu baru: ${safe(p.scheduledAt)}</p>` : ''}${p.note ? `<p>${safe(p.note)}</p>` : ''}<div class="meta">Acara terjadwal · ${safe(p.scheduledCallMessageId || '')} · Tidak memulai panggilan otomatis</div></section>`;
      }
      else if (messageType === 'event_cover_card') {
        const cover = p.coverMediaId ? await getMediaUrl(String(p.coverMediaId)).catch(() => null) : null;
        content = `<section class="rich-message"><small class="meta">COVER ACARA</small><b>${safe(p.title || 'Acara')}</b>${cover ? `<img src="${safe(cover)}" alt="${safe(p.altText || p.title || 'Cover acara')}" loading="lazy" style="width:100%;max-height:190px;object-fit:cover;border-radius:12px">` : ''}${p.caption ? `<p>${safe(p.caption)}</p>` : ''}<div class="meta">Terkait acara · ${safe(p.eventMessageId || '')}</div></section>`;
      }
      else if (messageType === 'bot_workflow_card' || messageType === 'automation_recipe_card') {
        const rows = Array.isArray(p.steps) ? p.steps.slice(0, 12) : [];
        const statusLabel = (value) => ({ queued: 'Menunggu', running: 'Berjalan', done: 'Selesai', failed: 'Gagal', skipped: 'Dilewati' }[String(value || '').toLowerCase()] || 'Menunggu');
        content = `<section class="rich-message"><small class="meta">${messageType === 'bot_workflow_card' ? 'BOT WORKFLOW' : 'AUTOMATION RECIPE'}</small><b>${safe(p.title || 'Workflow')}</b><p>${safe(p.description || p.trigger || '')}</p><ol>${rows.map((step, i) => `<li>${safe(step.label || step.description || `Langkah ${i+1}`)} <small class="meta">${safe(statusLabel(step.status))}</small></li>`).join('')}</ol><div class="meta">Kartu deskriptif · tidak menjalankan kode atau shell</div></section>`;
      }
      else if (messageType === 'approval_request') {
        const choices = Array.isArray(p.choices) ? p.choices.slice(0, 4) : [];
        content = `<section class="rich-message"><small class="meta">PERMINTAAN PERSETUJUAN</small><b>${safe(p.title || 'Memerlukan keputusan')}</b><p>${safe(p.details || '')}</p>${choices.map(c => `<div class="poll-option">${safe(c.label || c.id || '')}</div>`).join('')}<div class="meta">Respons harus diproses dan diotorisasi oleh bot/server yang membuat permintaan</div></section>`;
      }
      else if (messageType === 'approval_response') content = `<section class="rich-message"><small class="meta">RESPONS PERSETUJUAN</small><b>${safe(p.choiceId || 'Respons diterima')}</b><p>${safe(p.note || '')}</p><div class="meta">Request · ${safe(p.requestMessageId || '')}</div></section>`;
      else if (messageType === 'workflow_step_update') content = `<section class="rich-message"><small class="meta">WORKFLOW UPDATE</small><b>${safe(p.stepId || 'Langkah diperbarui')} · ${safe(p.status || '')}</b><p>${safe(p.summary || '')}</p><div class="meta">Workflow · ${safe(p.workflowId || '')}</div></section>`;
      else if (messageType === 'code_diff_card') content = `<section class="rich-message"><b>${safe(p.title || 'Perubahan kode')}</b><div class="meta">${safe(p.language || 'diff')} · pratinjau statis, tidak dieksekusi</div><pre><code>${safe(p.diff || '')}</code></pre></section>`;
      else if (messageType === 'voice_transcription_card') {
        const segments = Array.isArray(p.segments) ? p.segments.slice(0, 120) : [];
        content = `<section class="rich-message"><small class="meta">TRANSKRIPSI AUDIO</small><b>${safe(p.title || 'Transkripsi')}</b><p>${safe(p.transcript || '')}</p>${segments.length ? `<details><summary>${segments.length} segmen bertimestamp</summary>${segments.map(x => `<div class="poll-option"><span>${safe(x.text || '')}</span><small>${Math.max(0, Number(x.startMs || 0))} ms</small></div>`).join('')}</details>` : ''}</section>`;
      }
      else if (messageType === 'collaborative_canvas_snapshot') {
        const elements = Array.isArray(p.elements) ? p.elements.slice(0, 100) : [];
        content = `<section class="rich-message"><small class="meta">CANVAS SNAPSHOT</small><b>${safe(p.title || 'Canvas kolaboratif')}</b>${elements.map((x,i) => `<div class="poll-option"><small>${safe(x.kind || 'elemen')} ${i+1}</small><span>${safe(x.content || x.mediaId || '')}</span></div>`).join('')}<div class="meta">Snapshot tampilan · bukan eksekusi konten</div></section>`;
      }
      else if (messageType === 'spoiler_message') content = `<section class="rich-message"><b>${safe(p.title || 'Pesan tersembunyi')}</b><details><summary>${safe(p.revealLabel || 'Buka pesan')} · ${safe(p.preview || 'Konten disembunyikan')}</summary><div>${safe(p.content || p.text || '')}</div></details><div class="meta">Spoiler tampilan, bukan enkripsi</div></section>`;
      else if (messageType === 'request_phone_number_message') content = `<section class="rich-message"><b>${safe(p.title || 'Permintaan nomor telepon')}</b><p>${safe(p.message || p.purpose || '')}</p><div class="meta">Berbagi bersifat sukarela. Aplikasi tidak mengambil kontak atau nomor secara otomatis.</div></section>`;
      else if (messageType === 'request_location_message') content = `<section class="rich-message"><b>${safe(p.title || 'Permintaan lokasi')}</b><p>${safe(p.purpose || '')}</p><div class="meta">Lokasi hanya dibagikan setelah persetujuan eksplisit · ${Math.max(30, Math.min(3600, Number(p.expiresInSeconds || 300)))} detik</div></section>`;
      else if (messageType === 'newsletter_follower_invite_message') {
        let joinUrl = ''; try { const u = new URL(String(p.joinUrl || '')); if (u.protocol === 'https:' && !u.username && !u.password) joinUrl = u.toString(); } catch (_) {}
        content = `<section class="rich-message"><small class="meta">UNDANGAN CHANNEL</small><b>${safe(p.channelName || 'Ikuti channel')}</b><p>${safe(p.description || '')}</p>${joinUrl ? `<a href="${safe(joinUrl)}" target="_blank" rel="noopener noreferrer">Buka undangan channel</a>` : `<div class="meta">${safe(p.channelId || 'Tautan belum tersedia')}</div>`}</section>`;
      }
      else if (messageType === 'payment_request') { const amount = String(p.amount_minor ?? p.amountMinor ?? ''); content = `<section class="rich-message payment-request-card"><small class="meta">PERMINTAAN PEMBAYARAN · INFORMASI</small><b>${safe(p.description || 'Permintaan pembayaran')}</b><strong>${safe(p.currency || 'IDR')} ${safe(amount)}</strong><div class="meta">Provider ${safe(p.provider || '-')} · Referensi ${safe(p.reference || '-')}</div><div class="meta">RKA tidak memproses atau memverifikasi transaksi. Pastikan detail kepada penerima secara terpisah.</div></section>`; }
      else if (messageType === 'payment_reminder_message') content = `<section class="rich-message"><small class="meta">PENGINGAT TAGIHAN</small><b>${safe(p.title || 'Pengingat tagihan')}</b><p>${safe(p.description || '')}</p><strong>${safe(p.currency || 'IDR')} ${Number(p.amount || 0).toLocaleString('id-ID')}</strong><div class="meta">Referensi ${safe(p.reference || '-')} · Tenggat ${safe(p.dueAt || '-')} · Informasi saja, bukan pembayaran</div></section>`;
      else if (messageType === 'split_payment_summary_message') {
        const participants = Array.isArray(p.participants) ? p.participants.slice(0, 20) : [];
        content = `<section class="rich-message"><small class="meta">RINGKASAN PEMBAGIAN BIAYA</small><b>${safe(p.title || 'Pembagian biaya')}</b><strong>${safe(p.currency || 'IDR')} ${Number(p.totalAmount || 0).toLocaleString('id-ID')}</strong>${participants.map(x => `<div class="poll-option"><span>${safe(x.name || '')}</span><b>${safe(p.currency || 'IDR')} ${Number(x.amount || 0).toLocaleString('id-ID')}</b></div>`).join('')}<div class="meta">Ringkasan informatif, bukan pemrosesan transaksi</div></section>`;
      }
      else {
        const rows = Array.isArray(p.options) ? p.options.slice(0, 12) : Array.isArray(p.items) ? p.items.slice(0, 12) : [];
        content = `<section class="rich-message"><b>${safe(p.title || p.question || String(messageType || 'message').replaceAll('_',' '))}</b><div>${safe(p.body || p.text || p.description || '')}</div>${rows.map((item, i) => `<div class="poll-option">${i + 1}. ${safe(typeof item === 'string' ? item : item.text || item.title || '')}</div>`).join('')}<div class="meta">Konten terstruktur RKA</div></section>`;
      }
    }
    if (m.replyTo) { const parent=state.messages.find(x=>x.id===m.replyTo); if(parent)content+=`<aside class="message-reply"><small>Membalas ${escapeHtml(parent.senderName || 'pesan')}</small><span>${escapeHtml((parent.text||'Lampiran').slice(0,150))}</span></aside>`; }
    if (m.text && !m.deletedForEveryone) {
      const urls = String(m.text).match(/https?:\/\/[^\s]+/g) || [];
      if (urls.length) {
        try {
          const parsed = new URL(urls[0]); let preview = state.linkPreviewCache.get(urls[0]);
          if (preview === undefined) { preview = api(`/link-preview?url=${encodeURIComponent(urls[0])}`).then(r => r.preview).catch(() => null); state.linkPreviewCache.set(urls[0], preview); }
          preview = await preview;
          if (preview) content += `<aside class="link-preview"><small>LINK PREVIEW · ${escapeHtml(preview.siteName || parsed.hostname)}</small><b>${escapeHtml(preview.title || parsed.hostname)}</b>${preview.description ? `<span>${escapeHtml(preview.description)}</span>` : ''}<a href="${escapeHtml(urls[0])}" target="_blank" rel="noopener noreferrer">Buka tautan ${svgIcon('forward',13)}</a></aside>`;
          else content += `<aside class="link-preview"><small>LINK</small><b>${escapeHtml(parsed.hostname)}</b><a href="${escapeHtml(urls[0])}" target="_blank" rel="noopener noreferrer">Buka tautan ${svgIcon('forward',13)}</a></aside>`;
        } catch (_) {}
      }
      content += content ? `<div class="rich-message-caption rich-text-body">${richTextBlocks(m.text)}</div>` : `<section class="rich-message rich-plain-text"><div class="rich-text-body">${richTextBlocks(m.text)}</div></section>`;
    }
    if (content && !content.includes('class="rich-message')) {
      content = `<section class="rich-message rich-envelope-card rich-render-${escapeHtml(renderer)}" data-rich-kind="${escapeHtml(messageType)}">${content}</section>`;
    }
    const readCount=Array.isArray(m.readBy)?m.readBy.filter(uid=>uid!==state.me.id).length:0;
    const tick=m.senderId===state.me.id?(readCount?` · ${svgIcon('check',11)}${svgIcon('check',11)} Dibaca (${readCount})`:` · ${svgIcon('check',11)} Terkirim`):'';
    const reactions=Array.isArray(m.reactions)?m.reactions:[];
    const reactionMarkup = await Promise.all(reactions.map(async reaction => {
      if (reaction.type === 'sticker' && reaction.mediaId) {
        const src = await getMediaUrl(reaction.mediaId).catch(() => null);
        return src ? `<button type="button" class="sticker-reaction" data-sticker-reaction="${escapeHtml(reaction.id)}" title="${escapeHtml(reaction.username || 'Reaksi stiker')}"><img src="${escapeHtml(src)}" alt="Reaksi stiker" loading="lazy"></button>` : '';
      }
      return reaction.emoji ? `<span class="emoji-reaction">${escapeHtml(reaction.emoji)}</span>` : '';
    }));
    const reactionHtml = reactionMarkup.some(Boolean) ? `<div class="message-reactions">${reactionMarkup.join('')}</div>` : '';
    const kindLabel = messageKindLabel(messageType, m);
    const kindHeader = `<div class="message-kind"><span class="message-kind-dot"></span><span>RKA · ${escapeHtml(kindLabel)}</span></div>`;
    el.innerHTML = `${kindHeader}${m.senderId === state.me.id ? '' : `<div class="sender">${escapeHtml(sender)}</div>`}${content}<div class="meta">${time}${m.editedAt ? ' · diedit' : ''}${tick}</div>${reactionHtml}`;
    el.querySelectorAll('[data-poll-vote]').forEach(button => button.addEventListener('click', async () => {
      const inputs=[...el.querySelectorAll('.rich-poll-option input:checked')];
      const optionIndexes=inputs.map(x=>Number(x.value));
      if(!optionIndexes.length)return toast('Pilih minimal satu jawaban.');
      button.disabled=true;
      try{await api(`/messages/${encodeURIComponent(m.id)}/poll-votes`,{method:'POST',body:{optionIndexes}});await loadMessages();}
      catch(error){toast(error.message);button.disabled=false;}
    }));
    el.querySelectorAll('[data-poll-close]').forEach(button => button.addEventListener('click', async () => {
      if(!confirm('Tutup polling ini untuk semua peserta?'))return;
      button.disabled=true;
      try{await api(`/messages/${encodeURIComponent(m.id)}/poll-close`,{method:'POST',body:{}});await loadMessages();}
      catch(error){toast(error.message);button.disabled=false;}
    }));
    el.querySelectorAll('[data-event-rsvp]').forEach(button => button.addEventListener('click', async () => {
      button.disabled=true;
      try{await api(`/messages/${encodeURIComponent(m.id)}/event-rsvp`,{method:'POST',body:{status:button.dataset.eventRsvp}});await loadMessages();}
      catch(error){toast(error.message);button.disabled=false;}
    }));
    el.querySelectorAll('[data-rich-form]').forEach(form => form.addEventListener('submit', async event => {
      event.preventDefault(); const answers={};
      for(const [key,value] of new FormData(form).entries()) { if(Object.prototype.hasOwnProperty.call(answers,key)){ if(!Array.isArray(answers[key]))answers[key]=[answers[key]]; answers[key].push(value); } else answers[key]=value; }
      form.querySelectorAll('input[type="checkbox"][name]').forEach(input=>{if(input.closest('.rich-flow-boolean'))answers[input.name]=!!input.checked;});
      const submit=form.querySelector('button[type="submit"]'); if(submit)submit.disabled=true;
      try{await api(`/messages/${encodeURIComponent(m.id)}/form-responses`,{method:'POST',body:{answers}});await loadMessages();}
      catch(error){toast(error.message);if(submit)submit.disabled=false;}
    }));
    el.querySelectorAll('[data-copy-contact]').forEach(button => button.addEventListener('click', async () => {
      try{await navigator.clipboard.writeText(button.dataset.copyContact);toast('Nomor kontak disalin.');}
      catch(_){toast('Clipboard tidak tersedia di browser ini.');}
    }));
    el.querySelectorAll('[data-rich-action]').forEach(button => button.addEventListener('click', async event => {
      event.preventDefault(); event.stopPropagation();
      const promptSelect = button.dataset.richAction === 'prompt_select';
      const popup = promptSelect ? null : window.open('about:blank', '_blank', 'noopener,noreferrer');
      button.disabled = true;
      try {
        const result = await api(`/messages/${encodeURIComponent(m.id)}/actions`, { method: 'POST', body: promptSelect
          ? { action: 'prompt_select', promptId: button.dataset.promptId || '' }
          : { action: 'button', actionId: button.dataset.richAction, cardId: button.dataset.cardId || '' } });
        const action = result.actionResult;
        if (action?.type === 'open_url' && action.url) { if (popup) popup.location.href = action.url; else window.location.href = action.url; }
        else { if (popup) popup.close(); if (action?.type === 'copy_text') { await navigator.clipboard.writeText(action.text || ''); toast('Teks disalin.'); } else if (promptSelect) toast('Prompt dikirim ke chat.'); else toast('Aksi kartu berhasil.'); }
        await loadMessages();
      } catch (error) { if (popup) popup.close(); toast(error.message); button.disabled = false; }
    }));
    el.querySelectorAll('[data-card-select]').forEach(button => button.addEventListener('click', async () => {
      button.disabled = true; try { await api(`/messages/${encodeURIComponent(m.id)}/actions`, { method: 'POST', body: { action: 'select_card', cardId: button.dataset.cardSelect } }); await loadMessages(); } catch(error) { toast(error.message); button.disabled = false; }
    }));
    el.querySelectorAll('[data-study-quiz-form]').forEach(form => form.addEventListener('submit', async event => {
      event.preventDefault();
      const selected = [...form.querySelectorAll('input[name="studyQuizOption"]:checked')].map(input => input.value);
      if (!selected.length) return toast('Pilih minimal satu jawaban.');
      const submit = form.querySelector('button[type="submit"]'); if (submit) submit.disabled = true;
      try { await api(`/messages/${encodeURIComponent(m.id)}/actions`, { method: 'POST', body: { action: 'study_quiz_answer', ...(payloadData?.answerMode === 'multiple' ? { optionIds: selected } : { optionId: selected[0] }) } }); await loadMessages(); }
      catch (error) { toast(error.message); if (submit) submit.disabled = false; }
    }));
    el.querySelectorAll('[data-ai-copy-code]').forEach(button => button.addEventListener('click', async () => {
      const code = (Array.isArray(payloadData?.codeBlocks) ? payloadData.codeBlocks : []).map(block => block.codeContent || block.code || '').join('\n\n');
      try { await navigator.clipboard.writeText(code); toast('Kode disalin.'); } catch (_) { toast('Clipboard tidak tersedia.'); }
    }));
    el.querySelectorAll('[data-quiz-form]').forEach(form => form.addEventListener('submit', async event => {
      event.preventDefault(); const questions = Array.isArray(payloadData?.questions) ? payloadData.questions : [];
      const answers = questions.map((q,i) => { const chosen=form.querySelector(`input[name="q_${i}"]:checked`); return chosen ? Number(chosen.value) : -1; });
      if (answers.some(x=>x<0)) return toast('Jawab semua pertanyaan terlebih dahulu.');
      const submit=form.querySelector('button[type="submit"]'); if(submit)submit.disabled=true;
      try { await api(`/messages/${encodeURIComponent(m.id)}/actions`, { method:'POST', body:{ action:'quiz_submit', answers } }); await loadMessages(); }
      catch(error) { toast(error.message); if(submit)submit.disabled=false; }
    }));
    el.querySelectorAll('[data-survey-form]').forEach(form=>form.addEventListener('submit',async event=>{
      event.preventDefault();const questions=Array.isArray(payloadData?.questions)?payloadData.questions.slice(0,20):[];const answers={};
      for(let i=0;i<questions.length;i++){const q=questions[i]||{},key=String(q.id||`q_${i+1}`),kind=String(q.type||'single').toLowerCase();if(kind==='multiple')answers[key]=[...form.querySelectorAll(`input[name="s_${i}"]:checked`)].map(x=>x.value);else if(kind==='text'||kind==='textarea')answers[key]=String(form.querySelector(`[name="s_${i}"]`)?.value||'').trim();else answers[key]=form.querySelector(`input[name="s_${i}"]:checked`)?.value||'';}
      const submit=form.querySelector('button[type="submit"]');if(submit)submit.disabled=true;try{await api(`/messages/${encodeURIComponent(m.id)}/actions`,{method:'POST',body:{action:'survey_submit',answers}});await loadMessages();}catch(error){toast(error.message);if(submit)submit.disabled=false;}
    }));
    el.querySelectorAll('[data-feedback-score]').forEach(button=>button.addEventListener('click',()=>{const form=button.closest('form');const input=form?.querySelector('[name="score"]');if(input)input.value=button.dataset.feedbackScore;form?.querySelectorAll('[data-feedback-score]').forEach(x=>x.classList.toggle('active',x===button));}));
    el.querySelectorAll('[data-feedback-form]').forEach(form=>form.addEventListener('submit',async event=>{event.preventDefault();const score=Number(form.querySelector('[name="score"]')?.value||0);if(score<1||score>5)return toast('Pilih nilai 1 sampai 5.');const submit=form.querySelector('button[type="submit"]');if(submit)submit.disabled=true;try{await api(`/messages/${encodeURIComponent(m.id)}/actions`,{method:'POST',body:{action:'feedback_submit',score,comment:form.querySelector('[name="comment"]')?.value||''}});await loadMessages();}catch(error){toast(error.message);if(submit)submit.disabled=false;}}));
    el.querySelector('[data-reminder-ack]')?.addEventListener('click',async()=>{try{await api(`/messages/${encodeURIComponent(m.id)}/actions`,{method:'POST',body:{action:'reminder_ack'}});await loadMessages();}catch(error){toast(error.message);}});
    el.querySelectorAll('[data-reminder-snooze]').forEach(button=>button.addEventListener('click',async()=>{button.disabled=true;try{await api(`/messages/${encodeURIComponent(m.id)}/actions`,{method:'POST',body:{action:'reminder_snooze',duration:button.dataset.reminderSnooze}});await loadMessages();}catch(error){toast(error.message);button.disabled=false;}}));
    el.querySelectorAll('[data-task-toggle]').forEach(input => input.addEventListener('change', async () => {
      input.disabled=true; try { await api(`/messages/${encodeURIComponent(m.id)}/actions`,{method:'POST',body:{action:'task_toggle',index:Number(input.dataset.taskToggle)}}); await loadMessages(); }
      catch(error){toast(error.message);input.disabled=false;input.checked=!input.checked;}
    }));
    el.querySelectorAll('[data-task-add]').forEach(form=>form.addEventListener('submit',async event=>{
      event.preventDefault();const field=form.elements.text;const text=String(field?.value||'').trim();if(!text)return;
      try{await api(`/messages/${encodeURIComponent(m.id)}/actions`,{method:'POST',body:{action:'task_add',text}});await loadMessages();}catch(error){toast(error.message);}
    }));
    el.querySelectorAll('[data-cart-add]').forEach(button=>button.addEventListener('click',async()=>{
      button.disabled=true;try{await api(`/messages/${encodeURIComponent(m.id)}/actions`,{method:'POST',body:{action:'cart_add',productId:button.dataset.cartAdd,quantity:1}});await loadMessages();toast('Produk masuk keranjang.');}catch(error){toast(error.message);button.disabled=false;}
    }));
    el.querySelectorAll('[data-cart-remove]').forEach(button=>button.addEventListener('click',async()=>{
      try{await api(`/messages/${encodeURIComponent(m.id)}/actions`,{method:'POST',body:{action:'cart_remove',productId:button.dataset.cartRemove}});await loadMessages();}catch(error){toast(error.message);}
    }));
    el.querySelector('[data-order-create]')?.addEventListener('click',async event=>{
      const button=event.currentTarget;button.disabled=true;try{const order=await api(`/messages/${encodeURIComponent(m.id)}/actions`,{method:'POST',body:{action:'order_create'}});await loadMessages();toast(`Permintaan pesanan dibuat: ${order.order?.id||''}`);}catch(error){toast(error.message);button.disabled=false;}
    });
    el.querySelectorAll('[data-order-status]').forEach(button=>button.addEventListener('click',async()=>{button.disabled=true;try{await api(`/messages/${encodeURIComponent(m.id)}/actions`,{method:'POST',body:{action:'order_status',status:button.dataset.orderStatus,orderId:button.dataset.orderId||''}});await loadMessages();}catch(error){toast(error.message);button.disabled=false;}}));
    el.querySelectorAll('[data-sticker-reaction]').forEach(button => button.addEventListener('click', async event => {
      event.stopPropagation();
      const reaction = reactions.find(item => item.id === button.dataset.stickerReaction);
      if (!reaction || reaction.userId !== state.me.id) return toast('Kamu hanya bisa menghapus reaksi stiker milikmu sendiri.');
      try { await api(`/messages/${encodeURIComponent(m.id)}/sticker-reactions`, { method: 'POST', body: { reactionId: reaction.id } }); await loadMessages(); }
      catch (error) { toast(error.message); }
    }));
    el.addEventListener('click', (event) => { const mention = event.target.closest('[data-mention]'); if (mention) { event.preventDefault(); lookupExact(mention.dataset.mention); } });
    if (m.viewOnceAvailable) {
      const openButton = el.querySelector('.view-once-open');
      openButton?.addEventListener('click', async () => {
        openButton.disabled = true;
        try {
          const result = await api(`/messages/${encodeURIComponent(m.id)}/open-once-text`, { method: 'POST', body: {} });
          m.text = result.text; m.viewOnceAvailable = false; m.viewOnceOpened = true; m.viewOnceRevealed = true;
          await renderLoadedMessages();
          toast('Teks hanya ditampilkan pada sesi ini.');
        } catch (error) { openButton.disabled = false; toast(error.message); }
      });
    }
    if (!m.deletedForEveryone) {
      const actions=document.createElement('div'); actions.className='message-actions';
      const isStarred = state.starredMessageIds.has(m.id);
      actions.append(actionButton('reply','Balas',()=>messageAction(m,'reply')),actionButton('smile','Reaksi',()=>messageAction(m,'react')),actionButton('sticker','Reaksi stiker',()=>messageAction(m,'sticker-react')),actionButton('star',isStarred ? 'Hapus dari pesan berbintang' : 'Simpan',()=>messageAction(m,'star')),actionButton('pin',m.pinned?'Lepas sematan':'Sematkan',()=>messageAction(m,'pin')),actionButton('forward','Teruskan',()=>messageAction(m,'forward')),actionButton('inbox','Simpan ke Inbox',()=>messageAction(m,'inbox')),actionButton('thread','Buka thread',()=>messageAction(m,'thread')),actionButton('info','Info pesan',()=>messageAction(m,'info')));
      if ((m.editedAt || Number(m.revisionCount)>0) && !m.viewOnce && !m.encryption) actions.append(actionButton('history','Riwayat edit',()=>messageAction(m,'history')));
      const messageKind = String(m.type || m.messageType || m.presentation?.kind || '').toLowerCase();
      if (['audio','ptv','audio_message'].includes(messageKind)) actions.append(actionButton('transcript','Transkripsi audio',()=>messageAction(m,'transcript')));
      if (['album','file_bundle'].includes(messageKind)) actions.append(actionButton('album','Kelola album',()=>messageAction(m,'album')));
      if(m.senderId===state.me.id){actions.append(actionButton('edit','Edit pesan',()=>messageAction(m,'edit')),actionButton('delete','Hapus untuk semua',()=>messageAction(m,'delete'),'danger'));}
      el.append(actions);
    }
    return el;
  }
  async function loadPersonalInbox() {
    const list = $('#personalInboxList'); if (!list) return;
    list.replaceChildren();
    const result = await api('/personal-inbox'); const items = result.items || [];
    if (!items.length) { const empty=document.createElement('p'); empty.className='muted'; empty.textContent='Inbox masih kosong. Simpan catatan, tautan, atau pesan dari percakapan.'; list.append(empty); return; }
    for (const item of items) {
      const card=document.createElement('article'); card.className='v283-inbox-item';
      const head=document.createElement('div'); head.className='v283-inbox-item-head';
      const title=document.createElement('b'); title.textContent=item.title || ({note:'Catatan',link:'Tautan',message:'Pesan tersimpan',file:'File tersimpan'}[item.kind] || 'Item Inbox');
      const collection=document.createElement('small'); collection.textContent=item.collection || 'Tersimpan'; head.append(title,collection); card.append(head);
      const body=document.createElement('p'); body.textContent=item.text || item.message?.text || item.file?.name || ''; if (body.textContent) card.append(body);
      if (item.url) { const link=document.createElement('a'); link.href=item.url; link.target='_blank'; link.rel='noopener noreferrer'; link.textContent=item.url; card.append(link); }
      if (item.message) { const meta=document.createElement('small'); meta.className='muted'; meta.textContent=`${item.message.senderName || 'Pesan'} · ${new Date(item.message.createdAt).toLocaleString()}`; card.append(meta); }
      const actions=document.createElement('div'); actions.className='v283-inbox-actions';
      const done=document.createElement('button'); done.type='button'; done.className='secondary'; done.textContent=item.done ? 'Tandai belum selesai' : 'Selesai'; done.addEventListener('click',async()=>{try{await api(`/personal-inbox/${encodeURIComponent(item.id)}`,{method:'PATCH',body:{done:!item.done}});await loadPersonalInbox();}catch(e){toast(e.message);}});
      const remove=document.createElement('button'); remove.type='button'; remove.className='danger-button'; remove.textContent='Hapus'; remove.addEventListener('click',async()=>{if(!confirm('Hapus item Inbox ini?'))return;try{await api(`/personal-inbox/${encodeURIComponent(item.id)}`,{method:'DELETE'});await loadPersonalInbox();}catch(e){toast(e.message);}});
      actions.append(done,remove); card.append(actions); if(item.done)card.classList.add('is-done'); list.append(card);
    }
  }
  $('#inboxOpen')?.addEventListener('click', async()=>{ $('#personalInboxDialog').showModal(); try{await loadPersonalInbox();}catch(e){toast(e.message);} });
  $('#inboxRefresh')?.addEventListener('click',()=>loadPersonalInbox().catch(e=>toast(e.message)));
  $('#personalInboxForm')?.elements.kind?.addEventListener('change',e=>$('#inboxUrlWrap').classList.toggle('hidden',e.target.value!=='link'));
  $('#personalInboxForm')?.addEventListener('submit',async e=>{
    e.preventDefault(); const form=e.currentTarget, data=new FormData(form), kind=String(data.get('kind')||'note');
    const body={kind,title:String(data.get('title')||''),text:String(data.get('text')||''),collection:String(data.get('collection')||'Tersimpan')}; if(kind==='link')body.url=String(data.get('url')||'');
    try{await api('/personal-inbox',{method:'POST',body});form.reset();form.elements.collection.value='Tersimpan';$('#inboxUrlWrap').classList.add('hidden');await loadPersonalInbox();toast('Disimpan ke RKA Inbox.');}catch(error){toast(error.message);}
  });
  document.querySelectorAll('[data-close-v283]').forEach(button=>button.addEventListener('click',()=>document.getElementById(button.dataset.closeV283)?.close()));
  async function openThread(message) { state.threadRoot=message; $('#threadRoot').textContent=''; const title=document.createElement('b');title.textContent=message.senderName||'Pesan'; const body=document.createElement('p');body.textContent=message.text||`[${message.type||'Lampiran'}]`;$('#threadRoot').replaceChildren(title,body);$('#threadDialog').showModal();await loadThread(message.id); }
  async function loadThread(messageId) {
    const result=await api(`/messages/${encodeURIComponent(messageId)}/thread`); $('#threadMeta').textContent=`${result.replyCount||0} balasan · hanya anggota percakapan yang dapat melihat`; const list=$('#threadReplies');list.replaceChildren();
    if(!(result.replies||[]).length){const empty=document.createElement('p');empty.className='muted';empty.textContent='Belum ada balasan. Mulai diskusi di sini.';list.append(empty);return;}
    for(const reply of result.replies){const row=document.createElement('article');row.className='thread-reply';const name=document.createElement('b');name.textContent=reply.mine?'Kamu':(reply.senderName||'Pengguna');const text=document.createElement('p');text.textContent=reply.text;const time=document.createElement('small');time.textContent=new Date(reply.createdAt).toLocaleString();row.append(name,text,time);list.append(row);}
    list.scrollTop=list.scrollHeight;
  }
  $('#threadReplyForm')?.addEventListener('submit',async e=>{e.preventDefault();if(!state.threadRoot)return;const input=e.currentTarget.elements.text,text=input.value.trim();if(!text)return;try{await api(`/messages/${encodeURIComponent(state.threadRoot.id)}/thread`,{method:'POST',body:{text}});input.value='';await loadThread(state.threadRoot.id);}catch(error){toast(error.message);}});
  async function openMessageInfo(message) {
    const result=await api(`/messages/${encodeURIComponent(message.id)}/info`);$('#messageInfoMeta').textContent=`Dikirim ${new Date(result.sentAt).toLocaleString()}`;const list=$('#messageInfoList');list.replaceChildren();
    if(!(result.members||[]).length){const empty=document.createElement('p');empty.className='muted';empty.textContent='Belum ada penerima lain.';list.append(empty);}
    for(const member of result.members||[]){const row=document.createElement('div');row.className='v283-search-result';const name=document.createElement('b');name.textContent=member.displayName;const status=document.createElement('small');status.textContent=member.state==='read'?'Dibaca':member.state==='delivered'?'Diterima':member.state==='hidden'?'Tanda dibaca dinonaktifkan':'Terkirim';const at=document.createElement('small');at.className='muted';at.textContent=member.createdAt?new Date(member.createdAt).toLocaleString():'';row.append(name,status,at);list.append(row);}
    $('#messageInfoDialog').showModal();
  }
  $('#globalSearchOpen')?.addEventListener('click',()=>{const select=$('#globalSearchForm').elements.conversationId;select.replaceChildren(new Option('Semua percakapan',''));for(const c of state.conversations)select.add(new Option(conversationName(c),c.id));$('#globalSearchDialog').showModal();$('#globalSearchForm').elements.q.focus();});
  $('#globalSearchForm')?.addEventListener('submit',async e=>{
    e.preventDefault();const f=new FormData(e.currentTarget),params=new URLSearchParams();for(const key of ['q','type','conversationId','from','to']){const value=String(f.get(key)||'').trim();if(value){params.set(key,key==='from'?new Date(`${value}T00:00:00`).toISOString():key==='to'?new Date(`${value}T23:59:59.999`).toISOString():value);}}
    const results=$('#globalSearchResults');results.replaceChildren();try{const result=await api(`/messages/search?${params.toString()}`);if(!(result.messages||[]).length){const empty=document.createElement('p');empty.className='muted';empty.textContent='Tidak ada pesan yang cocok.';results.append(empty);return;}
      for(const message of result.messages){const row=document.createElement('button');row.type='button';row.className='v283-search-result';const conv=state.conversations.find(c=>c.id===message.conversationId);const name=document.createElement('b');name.textContent=conv?conversationName(conv):'Percakapan';const snippet=document.createElement('span');snippet.textContent=message.text||message.mediaName||`[${message.messageType}]`;const meta=document.createElement('small');meta.textContent=`${message.senderName||'Pengguna'} · ${new Date(message.createdAt).toLocaleString()}`;row.append(name,snippet,meta);row.addEventListener('click',async()=>{if(conv){await openConversation(conv);toast('Percakapan dibuka. Hasil lama mungkin tidak berada dalam 100 pesan terakhir.');} });results.append(row);}
    }catch(error){const p=document.createElement('p');p.className='notice';p.textContent=error.message;results.append(p);}
  });
  $('#chatSearch').addEventListener('input', renderChatList);
  function openLookup() { $('#lookupResult').replaceChildren(); if (!$('#lookupDialog').open) $('#lookupDialog').showModal(); }
  $('#newChat').addEventListener('click', openLookup); $('#emptyNewChat').addEventListener('click', openLookup);
  $('#lookupForm').addEventListener('submit', async (e) => {
    e.preventDefault(); const q = new FormData(e.currentTarget).get('q').trim();
    await lookupExact(q);
  });
  $('#messageInput').addEventListener('input', () => {
    if(!state.active)return; const id=state.active.id, text=$('#messageInput').value;
    if(state.typingStopTimer)clearTimeout(state.typingStopTimer);
    api(`/conversations/${encodeURIComponent(id)}/typing`,{method:'POST',body:{typing:!!text.trim()}}).catch(()=>{});
    state.typingStopTimer=setTimeout(()=>api(`/conversations/${encodeURIComponent(id)}/typing`,{method:'POST',body:{typing:false}}).catch(()=>{}),1800);
    if(state.draftTimer)clearTimeout(state.draftTimer);
    state.draftTimer=setTimeout(()=>{if(state.active?.id===id)api(`/conversations/${encodeURIComponent(id)}/draft`,{method:'PUT',body:{text,replyTo:state.replyTo||null}}).catch(()=>{});},650);
  });
  $('#scheduleMessageBtn')?.addEventListener('click', () => {
    if (!state.active) return toast('Pilih percakapan terlebih dahulu.');
    const d = new Date(Date.now() + 5 * 60000); d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    $('#scheduleAt').min = d.toISOString().slice(0, 16);
    $('#scheduleAt').value = d.toISOString().slice(0, 16);
    $('#scheduleDialog').showModal(); loadScheduledMessageList();
  });
  $('#scheduleClose')?.addEventListener('click', () => $('#scheduleDialog').close());
  $('#scheduleForm')?.addEventListener('submit', async (e) => {
    e.preventDefault(); if (!state.active) return;
    const text = $('#messageInput').value.trim();
    if (!text || state.pendingFile || state.pendingFiles?.length || $('#viewOnceText')?.checked) return toast('Jadwal hanya mendukung teks biasa tanpa lampiran atau mode sekali lihat.');
    const scheduledAt = new Date($('#scheduleAt').value).toISOString();
    try {
      const frequency = $('#scheduleRepeat').value;
      const recurrence = frequency === 'none' ? null : { frequency, interval: Number($('#scheduleInterval').value || 1), occurrences: Number($('#scheduleOccurrences').value || 5) };
      const result = await api(`/conversations/${encodeURIComponent(state.active.id)}/scheduled-messages`, { method: 'POST', body: { text, scheduledAt, recurrence } });
      $('#messageInput').value = ''; api(`/conversations/${encodeURIComponent(state.active.id)}/draft`,{method:'DELETE'}).catch(()=>{});
      toast(`Pesan dijadwalkan · ${new Date(Number(result.schedule.at)).toLocaleString()}`); await loadScheduledMessageList();
    } catch (err) { toast(err.message); }
  });

  async function loadScheduledMessageList() {
    const list = $('#scheduledMessageList'); if (!list) return;
    try {
      const result = await api('/scheduled-messages'); list.replaceChildren();
      if (!(result.schedules || []).length) { list.append(node('small','muted','Tidak ada jadwal aktif.')); return; }
      for (const row of result.schedules) {
        const card = node('div','v300-schedule-row');
        const details = node('span','',`${new Date(Number(row.at)).toLocaleString()} · ${row.body || '[pesan]'}`);
        if (row.recurrence) details.textContent += ` · ${row.recurrence.frequency} × ${Number(row.runCount || 0) + Number(row.recurrence.remainingOccurrences || 0) + 1}`;
        const cancel = node('button','secondary','Batalkan'); cancel.addEventListener('click',async()=>{try{await api(`/scheduled-messages/${encodeURIComponent(row.id)}`,{method:'DELETE'});await loadScheduledMessageList();toast('Jadwal dibatalkan.');}catch(e){toast(e.message);}});
        card.append(details,cancel); list.append(card);
      }
    } catch (error) { list.textContent = error.message; }
  }
  $('#scheduleRepeat')?.addEventListener('change', e => { const enabled = e.target.value !== 'none'; $('#scheduleInterval').disabled = !enabled; $('#scheduleOccurrences').disabled = !enabled; });
  $('#composer').addEventListener('submit', async (e) => {
    e.preventDefault(); if (!state.active) return;
    const input = $('#messageInput'), text = input.value.trim(); const files = state.pendingFiles?.length ? state.pendingFiles : (state.pendingFile ? [state.pendingFile] : []);
    if (!text && !files.length) return;
    if (files.length > 10) return toast('Album dibatasi maksimal 10 media.');
    const conversationId=state.active.id, payload={};
    try {
      let mediaId = null, type = 'text';
      if (files.length > 1) {
        const mediaItems=[];
        for (let i=0;i<files.length;i++) { const file=files[i]; const id=await uploadFile(file,i,files.length); mediaItems.push({mediaId:id,name:file.name,mime:file.type||'application/octet-stream',size:file.size}); }
        type=files.every(file=>/^image\//i.test(file.type))?'album':'file_bundle'; payload.items=mediaItems;
      } else if (files.length === 1) {
        const file=files[0]; mediaId=await uploadFile(file,0,1); const mime=String(file.type||'').toLowerCase(); type=mime.startsWith('image/')?'image':mime.startsWith('video/')?'video':mime.startsWith('audio/')?'audio':'document';payload.name=file.name;payload.mime=mime;
      }
      const viewOnceText = $('#viewOnceText')?.checked && type === 'text' && !mediaId && !files.length;
      await api(`/conversations/${encodeURIComponent(conversationId)}/messages`, { method: 'POST', body: { text, type, mediaId, viewOnceText, replyTo: state.replyTo || undefined, payload: Object.keys(payload).length ? payload : undefined } });
      if ($('#viewOnceText')) $('#viewOnceText').checked = false;
      if(state.typingStopTimer)clearTimeout(state.typingStopTimer); api(`/conversations/${encodeURIComponent(conversationId)}/typing`,{method:'POST',body:{typing:false}}).catch(()=>{});
      if(state.draftTimer)clearTimeout(state.draftTimer); api(`/conversations/${encodeURIComponent(conversationId)}/draft`,{method:'DELETE'}).catch(()=>{});
      input.value = ''; state.pendingFile = null; state.pendingFiles=[]; state.replyTo=null; $('#attachmentBar').classList.add('hidden'); $('#attachmentBar').textContent = ''; $('#attachmentBar').onclick=null; await loadMessages(); await loadConversations();
    } catch (err) { toast(err.message); }
  });
  async function uploadFile(file, fileIndex=0, totalFiles=1) {
    const init=await api('/media/uploads/init',{method:'POST',body:{fileName:file.name,mime:file.type||'application/octet-stream',totalBytes:file.size}});const upload=init.upload;if(!upload?.id)throw new Error('Sesi upload tidak dibuat.');
    try{
      for(let index=0;index<upload.totalChunks;index++){
        const start=index*upload.chunkBytes,end=Math.min(file.size,start+upload.chunkBytes),chunk=await file.slice(start,end).arrayBuffer();
        const response=await fetch(`/api/media/uploads/${encodeURIComponent(upload.id)}/chunks/${index}`,{method:'PUT',headers:{Authorization:`Bearer ${state.token}`,'Content-Type':'application/octet-stream'},body:chunk});const data=await response.json().catch(()=>({}));if(!response.ok)throw new Error(data.error||`Upload chunk ${index+1} gagal.`);
        const percent=Math.min(99,Math.round(((fileIndex + end/Math.max(1,file.size))/Math.max(1,totalFiles))*100));$('#attachmentBar').textContent=`Mengunggah ${file.name} · ${percent}%`;
      }
      const complete=await api(`/media/uploads/${encodeURIComponent(upload.id)}/complete`,{method:'POST',body:{}});return complete.media.id;
    }catch(error){api(`/media/uploads/${encodeURIComponent(upload.id)}`,{method:'DELETE'}).catch(()=>{});throw error;}
  }
  $('#attachBtn').addEventListener('click', () => { if (!state.active) return toast('Pilih percakapan terlebih dahulu.'); $('#composerActionsDialog').showModal(); });
  $('#attachMediaBtn')?.addEventListener('click', () => { const input = $('#fileInput'); input.accept = 'image/*,video/*'; input.multiple = true; input.click(); });
  $('#attachDocumentBtn')?.addEventListener('click', () => { const input = $('#fileInput'); input.accept = '*/*'; input.multiple = false; input.click(); });
  $('#attachAudioBtn')?.addEventListener('click', () => { const input = $('#fileInput'); input.accept = 'audio/*'; input.multiple = false; input.click(); });
  $('#sendStickerBtn')?.addEventListener('click', async () => {
    if (!state.active) return toast('Pilih percakapan terlebih dahulu.');
    try {
      const result = await api('/stickers/packs');
      const packs = (result.packs || []).filter(pack => Array.isArray(pack.mediaIds) && pack.mediaIds.length);
      if (!packs.length) return toast('Belum ada sticker pack. Buat atau pasang paket dari Creator & Social Studio.');
      const packText = packs.slice(0, 20).map((pack, i) => `${i + 1}. ${pack.name} (${pack.mediaIds.length})`).join('\n');
      const packInput = prompt(`Pilih paket stiker:\n${packText}`, '1');
      if (packInput === null) return;
      const pack = packs[Number(packInput) - 1];
      if (!pack) return toast('Nomor paket tidak valid.');
      const stickerInput = prompt(`Pilih stiker dari ${pack.name} (1-${Math.min(pack.mediaIds.length, 30)})`, '1');
      if (stickerInput === null) return;
      const mediaId = pack.mediaIds[Number(stickerInput) - 1];
      if (!mediaId) return toast('Nomor stiker tidak valid.');
      const activeId = state.active.id;
      const sourceUrl = await getMediaUrl(mediaId);
      const response = await fetch(sourceUrl);
      if (!response.ok) throw new Error('Stiker tidak dapat diunduh.');
      const blob = await response.blob();
      const extension = blob.type.includes('webp') ? 'webp' : (blob.type.includes('png') ? 'png' : 'img');
      const file = new File([blob], `sticker-${mediaId}.${extension}`, { type: blob.type || 'image/webp' });
      const ownedMediaId = await uploadFile(file, 0, 1);
      await api(`/conversations/${encodeURIComponent(activeId)}/messages`, { method: 'POST', body: { type: 'sticker', mediaId: ownedMediaId, payload: { stickerPackName: pack.name } } });
      await loadMessages(); await loadConversations(); toast('Stiker terkirim.');
    } catch (error) { toast(error.message || 'Gagal mengirim stiker.'); }
  });
  $('#composerActionsDialog')?.addEventListener('click', (event) => { if (event.target.closest('[data-close-composer-actions]')) $('#composerActionsDialog').close(); else if (event.target.closest('button')) $('#composerActionsDialog').close(); });
  const richDialog = $('#richComposerDialog');
  const richKind = $('#richComposerKind');
  const richFields = $('#richComposerFields');
  const richInput = (name, label, options = {}) => {
    const wrap = document.createElement('label'); wrap.textContent = label;
    const node = document.createElement(options.multiline ? 'textarea' : 'input');
    node.name = name; node.required = !!options.required; node.maxLength = options.max || 2000;
    if (options.multiline) { node.rows = options.rows || 3; node.placeholder = options.placeholder || ''; }
    else { node.type = options.type || 'text'; node.placeholder = options.placeholder || ''; }
    if (options.value) node.value = options.value;
    wrap.append(node); return wrap;
  };
  function renderRichComposerFields() {
    richFields.replaceChildren();
    const kind = richKind.value;
    const field = (name, label, options) => richFields.append(richInput(name, label, options));
    if (kind === 'poll') {
      field('title','Pertanyaan polling',{required:true,max:180,placeholder:'Kamu pilih yang mana?'});
      field('options','Pilihan · satu per baris',{required:true,multiline:true,rows:4,max:1200,placeholder:'Pilihan A\nPilihan B'});
      const wrap=document.createElement('label');const check=document.createElement('input');check.type='checkbox';check.name='allowMultiple';wrap.append(check,document.createTextNode(' Izinkan memilih beberapa jawaban'));richFields.append(wrap);
    } else if (kind === 'event') {
      field('title','Nama acara',{required:true,max:160});field('description','Deskripsi',{multiline:true,max:1000});field('startsAt','Waktu mulai',{type:'datetime-local'});field('location','Lokasi',{max:180});
    } else if (kind === 'form') {
      field('title','Judul formulir',{required:true,max:160});field('fields','Kolom · satu per baris',{required:true,multiline:true,rows:5,max:1200,placeholder:'Nama lengkap\nEmail\nCatatan'});
    } else if (kind === 'rich_card') {
      field('title','Judul kartu',{required:true,max:160});field('body','Isi kartu',{multiline:true,max:1200});field('replyText','Teks balasan otomatis tombol',{required:true,max:300,placeholder:'Saya tertarik'});
    } else if (kind === 'carousel') {
      field('title','Judul carousel',{required:true,max:160});field('cards','Kartu · satu per baris: judul | deskripsi | balasan',{required:true,multiline:true,rows:6,max:3000,placeholder:'Produk A | Detail produk A | Saya pilih A\nProduk B | Detail produk B | Saya pilih B'});
    } else if (kind === 'quiz') {
      field('title','Judul kuis',{required:true,max:160});field('prompt','Pertanyaan',{required:true,max:300});field('options','Pilihan · satu per baris',{required:true,multiline:true,rows:4,max:1000});field('correctIndex','Nomor jawaban benar (mulai 1)',{required:true,type:'number',value:'1'});
    } else if (kind === 'checklist') {
      field('title','Judul checklist',{required:true,max:160});field('items','Tugas · satu per baris',{required:true,multiline:true,rows:5,max:2000});
    } else if (kind === 'survey') {
      field('title','Judul survei',{required:true,max:160});field('questions','Pertanyaan · satu per baris',{required:true,multiline:true,rows:5,max:2000});
    } else if (kind === 'reminder') {
      field('title','Isi pengingat',{required:true,max:180});field('dueAt','Waktu pengingat',{type:'datetime-local'});
    } else if (kind === 'bot_feedback') {
      field('title','Pertanyaan penilaian',{required:true,max:180,value:'Seberapa membantu pesan ini?'});
    } else if (kind === 'product_catalog') {
      field('title','Judul katalog',{required:true,max:160});field('product','Nama produk',{required:true,max:140});field('price','Harga (IDR)',{required:true,type:'number',value:'0'});field('description','Deskripsi produk',{multiline:true,max:500});
    } else if (kind === 'contact') {
      field('displayName','Nama kontak',{required:true,max:100});field('phone','Nomor telepon',{max:40});field('email','Email',{type:'email',max:180});
    } else if (kind === 'code_block') {
      field('title','Judul kode',{required:true,max:160});field('language','Bahasa',{max:32,value:'text'});field('code','Kode',{required:true,multiline:true,rows:8,max:24000});
    } else if (kind === 'table') {
      field('title','Judul tabel',{required:true,max:160});field('columns','Header kolom · pisahkan dengan |',{required:true,max:500,placeholder:'Nama | Status'});field('rows','Baris · satu per baris, pisahkan sel dengan |',{required:true,multiline:true,rows:6,max:5000,placeholder:'RKA | Aktif\nChat | Siap'});
    } else if (kind === 'map') {
      field('title','Judul lokasi',{required:true,max:160});field('address','Alamat atau nama tempat',{required:true,max:240});field('coordinates','Koordinat · latitude,longitude (opsional)',{max:80,placeholder:'-6.2,106.8'});
    } else if (kind === 'rich_text') {
      field('title','Judul teks',{required:true,max:160});field('body','Isi teks',{required:true,multiline:true,rows:6,max:4000});
    } else if (kind === 'link_preview') {
      field('title','Judul tautan',{required:true,max:160});field('url','URL HTTPS',{required:true,type:'url',max:1000});field('description','Deskripsi',{multiline:true,max:1000});
    }
  }
  richKind.addEventListener('change', renderRichComposerFields);
  $('#richCreateBtn')?.addEventListener('click', () => { if(!state.active)return toast('Pilih percakapan terlebih dahulu.');renderRichComposerFields();richDialog.showModal(); });
  $('#richComposerClose')?.addEventListener('click', () => richDialog.close());
  renderRichComposerFields();
  $('#richComposerForm')?.addEventListener('submit', async event => {
    event.preventDefault(); if(!state.active)return toast('Pilih percakapan terlebih dahulu.');
    const form=event.currentTarget, val=name=>String(form.elements.namedItem(name)?.value||'').trim();
    const lines=name=>val(name).split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
    const kind=richKind.value; let payload={k:kind};
    try {
      if(kind==='poll') { const options=lines('options').slice(0,12);if(options.length<2)return toast('Polling perlu minimal dua pilihan.');payload={...payload,question:val('title'),options,allowMultiple:!!form.elements.allowMultiple?.checked}; }
      else if(kind==='event') { payload={...payload,title:val('title'),description:val('description'),location:val('location')};if(val('startsAt'))payload.startsAt=new Date(val('startsAt')).toISOString(); }
      else if(kind==='form') { const rows=lines('fields').slice(0,20);if(!rows.length)return toast('Isi minimal satu kolom.');payload={...payload,title:val('title'),fields:rows.map((label,i)=>({id:`field_${i+1}`,label,type:'text',required:false}))}; }
      else if(kind==='rich_card') { payload={...payload,title:val('title'),body:val('body'),actions:[{id:'reply_1',type:'reply',label:'Balas',text:val('replyText')}]}; }
      else if(kind==='carousel') { const cards=lines('cards').slice(0,10).map((line,i)=>{const [title,description,replyText]=line.split('|').map(x=>x.trim());return{id:`card_${i+1}`,title:title||`Pilihan ${i+1}`,description:description||'',actions:replyText?[{id:`reply_${i+1}`,type:'reply',label:'Pilih',text:replyText}]:[]};});if(!cards.length)return toast('Isi minimal satu kartu.');payload={...payload,title:val('title'),cards}; }
      else if(kind==='quiz') { const options=lines('options').slice(0,8),correctIndex=Number(val('correctIndex'))-1;if(options.length<2||!Number.isInteger(correctIndex)||correctIndex<0||correctIndex>=options.length)return toast('Pilihan kuis atau nomor jawaban benar tidak valid.');payload={...payload,title:val('title'),questions:[{prompt:val('prompt'),options,correctIndex}]}; }
      else if(kind==='checklist') { const items=lines('items').slice(0,50);if(!items.length)return toast('Isi minimal satu tugas.');payload={...payload,title:val('title'),items}; }
      else if(kind==='survey') { const questions=lines('questions').slice(0,20);if(!questions.length)return toast('Isi minimal satu pertanyaan.');payload={...payload,title:val('title'),questions:questions.map((prompt,i)=>({id:`q_${i+1}`,prompt,type:'text',required:false}))}; }
      else if(kind==='reminder') { payload={...payload,title:val('title')};if(val('dueAt'))payload.dueAt=new Date(val('dueAt')).toISOString(); }
      else if(kind==='bot_feedback') payload={...payload,title:val('title')};
      else if(kind==='product_catalog') { const price=Number(val('price'));if(!Number.isFinite(price)||price<0)return toast('Harga produk tidak valid.');payload={...payload,title:val('title'),currency:'IDR',products:[{id:`sku_${Date.now()}`,title:val('product'),price,currency:'IDR',description:val('description')}]}; }
      else if(kind==='contact') { if(!val('phone')&&!val('email'))return toast('Isi nomor telepon atau email.');payload={...payload,displayName:val('displayName'),phone:val('phone'),email:val('email')}; }
      else if(kind==='code_block') { if(!val('code'))return toast('Kode tidak boleh kosong.');payload={...payload,title:val('title'),language:val('language')||'text',code:val('code')}; }
      else if(kind==='table') { const columns=val('columns').split('|').map(x=>x.trim()).filter(Boolean).slice(0,12);const rows=lines('rows').slice(0,30).map(line=>line.split('|').map(x=>x.trim()).slice(0,12));if(!columns.length||!rows.length||rows.some(row=>!row.length))return toast('Isi header dan baris tabel dengan pemisah |.');payload={...payload,title:val('title'),columns,rows}; }
      else if(kind==='map') { const address=val('address'), coords=val('coordinates');payload={...payload,title:val('title'),address};if(coords){const pair=coords.split(',').map(x=>Number(x.trim()));if(pair.length!==2||!Number.isFinite(pair[0])||!Number.isFinite(pair[1])||pair[0]<-90||pair[0]>90||pair[1]<-180||pair[1]>180)return toast('Koordinat latitude,longitude tidak valid.');payload.latitude=pair[0];payload.longitude=pair[1];} }
      else if(kind==='rich_text') payload={...payload,title:val('title'),body:val('body')};
      else if(kind==='link_preview') { let url;try{url=new URL(val('url'));}catch(_){return toast('URL tidak valid.');}if(url.protocol!=='https:'||url.username||url.password)return toast('Pratinjau tautan hanya menerima URL HTTPS.');payload={...payload,title:val('title'),url:url.toString(),description:val('description')}; }
      const send=$('#richComposerForm').querySelector('button[type="submit"]');send.disabled=true;
      await api(`/conversations/${encodeURIComponent(state.active.id)}/messages`,{method:'POST',body:{type:'rich',text:JSON.stringify(payload),payload}});
      richDialog.close();form.reset();renderRichComposerFields();await loadMessages();await loadConversations();toast('Pesan interaktif terkirim.');
      send.disabled=false;
    } catch(error) { toast(error.message||'Pesan interaktif gagal dikirim.');const send=$('#richComposerForm').querySelector('button[type="submit"]');if(send)send.disabled=false; }
  });
  $('#fileInput').addEventListener('change', (e) => { const files=Array.from(e.target.files||[]); if(!files.length)return; if(files.length>10){toast('Maksimal 10 file untuk satu album.');e.target.value='';return;} state.pendingFiles=files;state.pendingFile=files[0]||null;const total=files.reduce((sum,file)=>sum+file.size,0);$('#attachmentBar').textContent=files.length>1?`Album: ${files.length} media · ${(total/1024/1024).toFixed(2)} MB`:`Lampiran: ${files[0].name} · ${(files[0].size/1024/1024).toFixed(2)} MB`;$('#attachmentBar').classList.remove('hidden');e.target.value=''; });
  $('#locationBtn').addEventListener('click', () => {
    if (!state.active) return toast('Pilih percakapan terlebih dahulu.');
    if (!confirm('Bagikan lokasi perangkat ini satu kali ke percakapan yang sedang terbuka?')) return;
    if (!navigator.geolocation) return toast('Browser tidak mendukung geolokasi.');
    navigator.geolocation.getCurrentPosition(async (pos) => {
      try { await api(`/conversations/${encodeURIComponent(state.active.id)}/messages`, { method: 'POST', body: { type: 'location', text: 'Lokasi saya', payload: { latitude: pos.coords.latitude, longitude: pos.coords.longitude, accuracy: pos.coords.accuracy } } }); await loadMessages(); }
      catch (err) { toast(err.message); }
    }, (err) => toast(err.code === 1 ? 'Izin lokasi ditolak.' : 'Lokasi tidak tersedia.'), { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
  });
  async function stopLiveLocation() {
    if (state.locationWatchId !== null && navigator.geolocation) navigator.geolocation.clearWatch(state.locationWatchId);
    state.locationWatchId = null;
    const id = state.liveLocationId; state.liveLocationId = null; state.liveConversationId = null;
    $('#liveLocationBtn').innerHTML = svgIcon('map',15); $('#liveLocationBtn').title = 'Bagikan live location'; $('#liveLocationBtn').setAttribute('aria-label','Bagikan live location');
    if (id && state.token) { try { await api(`/live-locations/${encodeURIComponent(id)}/stop`, { method: 'POST', body: {} }); } catch (_) {} }
  }
  $('#liveLocationBtn').addEventListener('click', async () => {
    if (state.liveLocationId) { await stopLiveLocation(); toast('Live location dihentikan.'); await loadMessages(); return; }
    if (!state.active) return toast('Pilih percakapan terlebih dahulu.');
    if (!navigator.geolocation) return toast('Browser tidak mendukung geolokasi.');
    const conversationId = state.active.id;
    if (!confirm('Bagikan lokasi langsung selama 1 jam ke percakapan ini? Penerima dapat melihat pembaruan lokasi sampai dihentikan atau kedaluwarsa.')) return;
    navigator.geolocation.getCurrentPosition(async (pos) => {
      try {
        const started = await api(`/conversations/${encodeURIComponent(conversationId)}/live-locations`, { method: 'POST', body: { durationMinutes: 60, payload: { latitude: pos.coords.latitude, longitude: pos.coords.longitude, accuracy: pos.coords.accuracy } } });
        state.liveLocationId = started.location.id; state.liveConversationId = conversationId; $('#liveLocationBtn').innerHTML = svgIcon('map',16); $('#liveLocationBtn').title = 'Hentikan live location';
        state.lastLocationSentAt = Date.now(); await loadMessages();
        state.locationWatchId = navigator.geolocation.watchPosition(async (next) => {
          if (!state.liveLocationId || Date.now() - state.lastLocationSentAt < 5000) return;
          state.lastLocationSentAt = Date.now();
          try { await api(`/live-locations/${encodeURIComponent(state.liveLocationId)}`, { method: 'PATCH', body: { latitude: next.coords.latitude, longitude: next.coords.longitude, accuracy: next.coords.accuracy } }); }
          catch (err) { toast(`Pembaruan lokasi gagal: ${err.message}`); await stopLiveLocation(); }
        }, async (err) => { toast(err.code === 1 ? 'Izin lokasi dicabut.' : 'Pembaruan lokasi terhenti.'); await stopLiveLocation(); }, { enableHighAccuracy: true, maximumAge: 3000, timeout: 20000 });
        toast('Live location aktif selama maksimal 1 jam.');
      } catch (err) { toast(err.message); }
    }, (err) => toast(err.code === 1 ? 'Izin lokasi ditolak.' : 'Lokasi tidak tersedia.'), { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
  });
  function openReport(userId) { $('#reportForm').dataset.targetUserId = userId; $('#reportDialog').showModal(); }
  $('#reportForm').addEventListener('submit', async (e) => {
    e.preventDefault(); const f = new FormData(e.currentTarget);
    try { const last = [...state.messages].reverse().find(m => m.senderId === $('#reportForm').dataset.targetUserId); await api('/reports', { method: 'POST', body: { targetUserId: $('#reportForm').dataset.targetUserId, messageId: last?.id, category: f.get('category'), reason: f.get('reason') } }); $('#reportMessage').textContent = 'Laporan terkirim untuk ditinjau moderator.'; setTimeout(() => $('#reportDialog').close(), 1200); }
    catch (err) { $('#reportMessage').textContent = err.message; }
  });
  async function loadAccountSessions() {
    const list = $('#sessionList');
    list.innerHTML = '<p class="muted">Memuat sesi…</p>';
    try {
      const result = await api('/sessions');
      const sessions = result.sessions || [], devices = result.devices || [];
      const sessionMarkup = sessions.length ? `<h3 class="v290-session-section-title">Sesi Web</h3>${sessions.map(session => `<article class="v290-session-item"><div class="v290-session-copy"><b>${escapeHtml(session.deviceName || 'Perangkat')}</b><small>${escapeHtml(session.platform || 'unknown')} · Terakhir aktif ${escapeHtml(new Date(session.lastSeenAt || session.createdAt).toLocaleString())}</small><small>Kedaluwarsa ${escapeHtml(new Date(session.expiresAt).toLocaleString())}</small></div><div class="v290-session-actions">${session.current ? '<span class="v290-session-current">Sesi ini</span>' : `<button type="button" class="danger-button" data-revoke-session="${escapeHtml(session.id)}">Cabut</button>`}</div></article>`).join('')}` : '<p class="muted">Tidak ada sesi Web lain yang tercatat.</p>';
      const deviceMarkup = devices.length ? `<h3 class="v290-session-section-title">Perangkat tertaut</h3>${devices.map(device => `<article class="v290-session-item"><div class="v290-session-copy"><b>${escapeHtml(device.name || 'Perangkat')}</b><small>${device.native ? 'Android native' : 'Perangkat Web'} · ${device.active ? 'Aktif' : 'Dicabut'}</small><small>Terakhir aktif ${escapeHtml(device.lastSeenAt ? new Date(device.lastSeenAt).toLocaleString() : 'Belum diketahui')}</small></div><div class="v290-session-actions">${device.active ? `<button type="button" class="danger-button" data-revoke-device="${escapeHtml(device.id)}">Cabut</button>` : '<span class="v290-session-current">Tidak aktif</span>'}</div></article>`).join('')}` : '<p class="muted">Belum ada perangkat tertaut.</p>';
      list.innerHTML = sessionMarkup + deviceMarkup;
    } catch (error) { list.innerHTML = `<p class="notice">${escapeHtml(error.message)}</p>`; }
  }
  $('#sessionsOpen').addEventListener('click', async () => { $('#sessionsDialog').showModal(); await loadAccountSessions(); });
  $('#sessionsClose').addEventListener('click', () => $('#sessionsDialog').close());
  $('#sessionList').addEventListener('click', async event => {
    const sessionButton = event.target.closest('[data-revoke-session]');
    const deviceButton = event.target.closest('[data-revoke-device]');
    if (!sessionButton && !deviceButton) return;
    const button = sessionButton || deviceButton;
    if (!confirm(deviceButton ? 'Cabut perangkat ini? Aplikasi pada perangkat tersebut harus login kembali.' : 'Cabut sesi ini? Perangkat tersebut akan diminta login kembali.')) return;
    button.disabled = true;
    try {
      if (sessionButton) await api(`/sessions/${encodeURIComponent(sessionButton.dataset.revokeSession)}`, { method: 'DELETE' });
      else await api(`/devices/${encodeURIComponent(deviceButton.dataset.revokeDevice)}`, { method: 'DELETE' });
      toast('Akses perangkat berhasil dicabut.'); await loadAccountSessions();
    } catch (error) { toast(error.message); button.disabled = false; }
  });
  $('#logoutAllSessions').addEventListener('click', async () => {
    if (!confirm('Keluar dari semua perangkat, termasuk aplikasi Android yang tertaut? Kamu perlu login kembali.')) return;
    try {
      await api('/auth/logout-all', { method: 'POST' });
      $('#sessionsDialog').close(); state.socket?.disconnect(); stopLiveLocation().catch(() => {}); setToken(''); state.me = null; state.active = null; authView.classList.remove('hidden'); appView.classList.add('hidden'); switchAuth('login'); toast('Semua sesi telah dicabut.');
    } catch (error) { toast(error.message); }
  });

  $('#profileOpen').addEventListener('click', async () => {
    const r = await api('/auth/account'); state.me = r.account; const f = $('#profileForm');
    for (const key of ['displayName','bio','statusEmoji','profileTheme','profileEffect','avatarDecoration']) f.elements[key].value = state.me[key] || (key === 'profileTheme' ? 'default' : key === 'profileEffect' || key === 'avatarDecoration' ? 'none' : '');
    f.elements.readReceipts.value = state.me.settings?.readReceipts === false ? 'false' : 'true';
    try { const pub = await api('/me/public-profile'); f.elements.publicHandle.value = pub.profile?.handle || ''; f.elements.publicProfileVisible.checked = pub.profile?.visible !== false; f.elements.showMutualContacts.checked = pub.profile?.showMutualContacts !== false; } catch (_) {}
    const notificationPrefs = state.me.settings?.notificationPreferences || {};
    f.elements.pushEnabled.checked = notificationPrefs.enabled !== false;
    f.elements.pushMessages.checked = notificationPrefs.messages !== false;
    f.elements.pushCalls.checked = notificationPrefs.calls !== false;
    f.elements.pushReminders.checked = notificationPrefs.reminders !== false;
    f.elements.pushPreview.checked = notificationPrefs.showPreview === true;
    $('#profileName').textContent = state.me.displayName; $('#profileEmail').textContent = state.me.email || 'Email belum ditautkan'; $('#bigAvatar').textContent = initials(state.me.displayName); $('#profilePreview').dataset.theme = state.me.profileTheme || 'default'; $('#profilePreview').dataset.effect = state.me.profileEffect || 'none'; $('#profileDialog').showModal();
  });
  $('#profileForm').addEventListener('change', (e) => { if (e.target.name === 'profileTheme') $('#profilePreview').dataset.theme = e.target.value; if (e.target.name === 'profileEffect') $('#profilePreview').dataset.effect = e.target.value; });
  $('#profileForm').addEventListener('submit', async (e) => {
    e.preventDefault(); const f = new FormData(e.currentTarget); const body = {};
    for (const key of ['displayName','bio','statusEmoji','profileTheme','profileEffect','avatarDecoration']) body[key] = f.get(key);
    try {
      const r = await api('/me', { method: 'PATCH', body });
      const notificationPreferences = {
        enabled: f.get('pushEnabled') === 'on', messages: f.get('pushMessages') === 'on',
        calls: f.get('pushCalls') === 'on', reminders: f.get('pushReminders') === 'on',
        showPreview: f.get('pushPreview') === 'on'
      };
      await api('/me/settings',{method:'PATCH',body:{readReceipts:f.get('readReceipts')==='true',notificationPreferences}});
      await api('/me/public-profile',{method:'PATCH',body:{handle:f.get('publicHandle'),visible:f.get('publicProfileVisible')==='on',showMutualContacts:f.get('showMutualContacts')==='on'}});
      state.me = r.user;
      state.me.settings={...(state.me.settings||{}),readReceipts:f.get('readReceipts')==='true',notificationPreferences};
      $('#profileMessage').textContent = 'Profil, @ID publik, privasi, dan notifikasi tersimpan.'; $('#profileName').textContent = state.me.displayName; $('#profileOpen').textContent = initials(state.me.displayName); await loadConversations();
    }
    catch (err) { $('#profileMessage').textContent = err.message; }
  });

  document.querySelectorAll('[data-chat-filter]').forEach(button => button.addEventListener('click', () => {
    state.chatFilter = button.dataset.chatFilter || 'all';
    renderChatList();
  }));
  $('#chatFolderSelect').addEventListener('change', (e) => { state.activeFolder=e.target.value;renderChatList(); });
  $('#chatFolderManage').addEventListener('click', async () => {
    const name=prompt('Nama folder baru');if(!name)return;
    const kinds=(prompt('Jenis chat: direct,group,bot (pisahkan koma)','direct,group')||'direct,group').split(',').map(x=>x.trim()).filter(x=>['direct','group','bot'].includes(x));
    if(!kinds.length)return toast('Pilih minimal satu jenis chat.');
    const folders=[...state.chatFolders,{id:`folder_${crypto.randomUUID().replaceAll('-','')}`,name,types:kinds,conversationIds:[],includeArchived:false}];
    try{const result=await api('/chat-folders',{method:'PUT',body:{folders}});state.chatFolders=result.folders||[];state.activeFolder=state.chatFolders.at(-1)?.id||'all';renderChatFolderSelect();renderChatList();toast('Folder tersimpan');}catch(e){toast(e.message);}
  });

  $('#chatMenu').addEventListener('click', async () => {
    if (!state.active) return;
    const other = state.active.other;
    const isAdmin = state.active.ownerId === state.me.id || (state.active.admins || []).includes(state.me.id);
    const actions = state.active.type === 'group' ? '1 buat invite link (khusus admin), 2 salin ID grup, 3 timer pesan hilang, 4 sematkan pesan terakhir, 5 lihat pesan disematkan, 6 tema bersama' : '2 salin ID pengguna, 3 timer pesan hilang, 4 sematkan pesan terakhir, 5 lihat pesan disematkan, 6 tema bersama';
    const choice = prompt(actions);
    if (choice === '1' && state.active.type === 'group' && isAdmin) {
      try { const r = await api(`/groups/${encodeURIComponent(state.active.id)}/invites`, { method: 'POST', body: { expiresHours: 168, maxUses: 0 } }); await navigator.clipboard?.writeText(r.invite.url); toast('Invite link dibuat dan disalin'); } catch (err) { toast(err.message); }
    } else if (choice === '2') {
      navigator.clipboard?.writeText(state.active.type === 'group' ? state.active.id : (other?.id || '')).then(() => toast('ID disalin')).catch(() => {});
    } else if (choice === '3') {
      const labels=['0 Nonaktif','3600 1 jam','86400 1 hari','604800 7 hari','2592000 30 hari'];
      const value=prompt(`Timer pesan hilang (detik):\n${labels.join('\n')}`,'0');if(value===null)return;
      try{const seconds=Number(value);await api(`/conversations/${encodeURIComponent(state.active.id)}/settings`,{method:'PATCH',body:{disappearingSeconds:seconds}});toast(seconds===0?'Timer pesan hilang dimatikan':'Timer pesan hilang diperbarui');}catch(err){toast(err.message);}
    } else if (choice === '4') {
      const latest=[...state.messages].reverse().find(m=>!m.deletedForEveryone);if(!latest)return toast('Belum ada pesan untuk disematkan.');
      try{await api(`/messages/${encodeURIComponent(latest.id)}/pin`,{method:'POST',body:{}});toast('Pesan disematkan');}catch(err){toast(err.message);}
    } else if (choice === '5') {
      try{const r=await api(`/conversations/${encodeURIComponent(state.active.id)}/pins`);const summary=(r.messages||[]).map(m=>`${new Date(m.createdAt).toLocaleString()} · ${m.text||'Lampiran'}`).join('\n\n')||'Belum ada pesan disematkan.';alert(summary);}catch(err){toast(err.message);}
    } else if (choice === '6') {
      $('#chatThemeBtn')?.click();
    }
  });

  // Stories expire in 24 hours. Music uses licensed provider links; no track audio is re-hosted.
  const storyDialog=$('#storyDialog');
  $('#storiesOpen').addEventListener('click',async()=>{storyDialog.showModal();await loadStories();});
  $('#storyClose').addEventListener('click',()=>storyDialog.close());
  let storyViewerTimer = null;
  function closeStoryViewer() { if (storyViewerTimer) clearTimeout(storyViewerTimer); storyViewerTimer = null; $('#storyViewerDialog')?.close(); }
  $('#storyViewerClose')?.addEventListener('click', closeStoryViewer);
  $('#storyViewerDialog')?.addEventListener('close', () => { if (storyViewerTimer) clearTimeout(storyViewerTimer); storyViewerTimer = null; });
  function openStoryViewer(story) {
    const dialog = $('#storyViewerDialog'), content = $('#storyViewerContent'); if (!dialog || !content) return;
    content.replaceChildren();
    const stage = dialog.querySelector('.story-viewer-stage'); stage.style.background = String(story.color || '#128C7E');
    $('#storyViewerName').textContent = story.displayName || story.username || 'Status';
    $('#storyViewerTime').textContent = new Date(story.createdAt).toLocaleString();
    $('#storyViewerCaption').textContent = story.text || story.music?.title || '';
    const progress = dialog.querySelector('.story-viewer-progress i'); progress.style.animation = 'none'; void progress.offsetWidth; progress.style.animation = 'story-progress 15s linear forwards';
    if (story.mediaId) getMediaUrl(story.mediaId).then(src => {
      if (!src || !dialog.open) return;
      if (story.kind === 'video') { const media = document.createElement('video'); media.src = src; media.controls = true; media.autoplay = true; media.playsInline = true; media.addEventListener('ended', closeStoryViewer, { once: true }); content.append(media); }
      else { const media = document.createElement('img'); media.src = src; media.alt = 'Media status'; content.append(media); }
    }).catch(() => {});
    else { const text = document.createElement('div'); text.className = 'story-viewer-text'; text.textContent = story.text || 'Status'; content.append(text); }
    dialog.showModal(); if (storyViewerTimer) clearTimeout(storyViewerTimer); storyViewerTimer = setTimeout(closeStoryViewer, 15000);
  }
  async function loadStories(){
    const box=$('#storyList');box.replaceChildren();
    try{
      const result=await api('/statuses');const rows=result.statuses||[];
      if(!rows.length){box.append(node('p','muted','Belum ada status. Jadilah yang pertama membagikan cerita.'));return;}
      for(const story of rows){
        const card=node('article','story-card');card.style.setProperty('--story-color',story.color||'#128C7E');card.tabIndex=0;card.setAttribute('role','button');card.setAttribute('aria-label',`Lihat status ${story.displayName||story.username||'pengguna'}`);card.addEventListener('click',event=>{if(event.target.closest('button,a,input,form'))return;openStoryViewer(story);});card.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();openStoryViewer(story);}});
        const header=node('div','story-card-head');header.append(node('b','',story.displayName||story.username||'Pengguna'),node('small','muted',new Date(story.createdAt).toLocaleString()));card.append(header);
        if(story.text)card.append(node('p','story-text',story.text));
        if(story.mediaId){try{const src=await getMediaUrl(story.mediaId);if(src){if(story.kind==='video'){const video=node('video','story-image');video.src=src;video.controls=true;video.playsInline=true;card.append(video);}else{const img=node('img','story-image');img.src=src;img.alt='Media status';card.append(img);}}}catch(_){}}
        if(story.music?.url){const link=node('a','story-music','');link.innerHTML=`${svgIcon('voice',14)}<span>${escapeHtml(story.music.title)} — ${escapeHtml(story.music.artist)} <small>${escapeHtml(new URL(story.music.url).hostname)}</small></span>`;link.href=story.music.url;link.target='_blank';link.rel='noopener noreferrer';card.append(link);}
        const actions=node('div','story-actions');
        if(!story.mine){
          actions.append(actionButton('heart',story.liked?'Hapus suka':'Beri suka',async()=>{await api(`/statuses/${encodeURIComponent(story.id)}/like`,{method:'POST',body:{}});await loadStories();}));
          const replyForm=node('form','story-reply-form');const replyInput=node('input');replyInput.type='text';replyInput.maxLength=500;replyInput.placeholder='Balas status…';replyInput.required=true;const replySend=node('button','secondary','Kirim');replySend.type='submit';replyForm.append(replyInput,replySend);
          replyForm.addEventListener('submit',async event=>{event.preventDefault();const value=replyInput.value.trim();if(!value)return;replySend.disabled=true;try{await api(`/statuses/${encodeURIComponent(story.id)}/replies`,{method:'POST',body:{text:value}});replyInput.value='';toast('Balasan dikirim ke chat pribadi.');}catch(error){toast(error.message);}finally{replySend.disabled=false;}});actions.append(replyForm);
        }
        if(story.mine){actions.append(node('small','muted',`${story.views||0} dilihat · ${story.likes||0} suka · ${story.audience?.mode||'everyone'}`),actionButton('delete','Hapus status ini',async()=>{if(!confirm('Hapus status ini?'))return;await api(`/statuses/${encodeURIComponent(story.id)}`,{method:'DELETE'});await loadStories();}));}
        else if(!story.viewed){await api(`/statuses/${encodeURIComponent(story.id)}/view`,{method:'POST',body:{}}).catch(()=>{});}
        card.append(actions);box.append(card);
      }
    }catch(e){box.append(node('p','muted',e.message));}
  }
  $('#storyComposer').addEventListener('submit',async e=>{
    e.preventDefault();const form=new FormData(e.currentTarget);const text=String(form.get('text')||'').trim();const file=$('#storyFile').files?.[0];
    if(!text&&!file)return toast('Isi teks atau pilih foto untuk status.');
    try{let mediaId=null;if(file)mediaId=await uploadFile(file);const kind=file?(file.type.startsWith('video/')?'video':'image'):'text';await api('/statuses',{method:'POST',body:{text,mediaId,kind,audience:form.get('audience')||'everyone',color:form.get('color'),musicTitle:form.get('musicTitle'),musicArtist:form.get('musicArtist'),musicUrl:form.get('musicUrl')}});e.currentTarget.reset();await loadStories();toast('Status dibagikan dan akan berakhir dalam 24 jam.');}
    catch(err){$('#storyMessage').textContent=err.message;}
  });

  // Community workspaces: Discord-style server list, role-managed channels, threads and polls.
  const workspaceDialog = $('#workspaceDialog');
  function node(tag, cls, text) { const el=document.createElement(tag); if(cls)el.className=cls; if(text!==undefined)el.textContent=text; return el; }
  async function loadWorkspaces() {
    const result=await api('/workspaces'); state.workspaces=result.workspaces||[]; renderWorkspaceList();
    if(state.activeWorkspace) { const still=state.workspaces.find(w=>w.id===state.activeWorkspace.id); if(!still)state.activeWorkspace=null; }
  }
  function renderWorkspaceList() {
    const box=$('#workspaceList'); box.replaceChildren();
    for(const w of state.workspaces) {
      const b=node('button',`workspace-item ${state.activeWorkspace?.id===w.id?'active':''}`);
      b.append(node('span','workspace-icon',initials(w.name).slice(0,2)),node('span','workspace-item-copy',w.name),node('small','',`${w.memberCount} anggota`));
      b.addEventListener('click',async()=>{if(!w.joined){try{const joined=await api(`/workspaces/${encodeURIComponent(w.id)}/join`,{method:'POST',body:{}});await loadWorkspaces();if(joined.status==='pending'){toast('Permintaan bergabung dikirim. Tunggu persetujuan moderator.');return;}toast('Berhasil bergabung ke server publik');}catch(e){return toast(e.message);}}await openWorkspace(w.id);});box.append(b);
    }
    if(!box.children.length)box.append(node('p','muted','Belum ada server. Buat server pertama atau minta invite link.'));
  }
  function activeWorkspaceCan(permission) { return !!state.activeWorkspace?.myPermissions?.includes(permission); }
  async function openWorkspace(id) {
    try {
      const r=await api(`/workspaces/${encodeURIComponent(id)}`);state.activeWorkspace=r.workspace;state.activeWorkspaceChannel=null;state.workspaceMessages=[];
      $('#workspaceName').textContent=r.workspace.name;$('#workspaceMeta').textContent=`${r.workspace.memberCount} anggota · ${r.workspace.visibility==='public'?'Publik':'Undangan'}`;
      $('#workspaceInvite').disabled=!activeWorkspaceCan('createInvite');$('#workspaceChannelCreate').disabled=!activeWorkspaceCan('manageChannels');$('#workspaceRoleCreate').disabled=!activeWorkspaceCan('manageRoles');$('#workspaceEvents').disabled=!activeWorkspaceCan('manageEvents');$('#workspaceAutoMod').disabled=!activeWorkspaceCan('manageAutomod');
      const membersButton=$('#workspaceMembers'); if(membersButton) membersButton.disabled=!activeWorkspaceCan('manageMembers');
      renderWorkspaceList();renderWorkspaceChannels();$('#workspaceMessages').replaceChildren(node('p','muted','Pilih channel untuk melihat percakapan.'));
    } catch(e){toast(e.message);}
  }
  function renderWorkspaceChannels() {
    const box=$('#workspaceChannels');box.replaceChildren();const channels=state.activeWorkspace?.channels||[];
    for(const c of channels) {
      const typeIcon=c.type==='voice'?'voice':c.type==='stage'?'mic':c.type==='forum'?'forum':c.type==='announcement'?'announcement':'hash';const b=node('button',`workspace-channel ${state.activeWorkspaceChannel?.id===c.id?'active':''}`,'');b.innerHTML=`${svgIcon(typeIcon,15)}<span>${escapeHtml(c.name)}</span>`;
      b.addEventListener('click',()=>openWorkspaceChannel(c));box.append(b);
    }
    if(!channels.length)box.append(node('p','muted','Tidak ada channel yang dapat dilihat.'));
  }
  async function openWorkspaceChannel(channel) {
    const workspaceId=state.activeWorkspace?.id;
    const previous=state.activeWorkspaceChannel;
    if(previous&&workspaceId)state.socket?.emit('workspace:leave',{workspaceId,channelId:previous.id});
    state.activeWorkspaceChannel=channel;
    if(workspaceId)state.socket?.emit('workspace:join',{workspaceId,channelId:channel.id});
    renderWorkspaceChannels();await loadWorkspaceMessages();
  }
  function workspaceVoiceTargetId(workspaceId, channelId) {
    const bytes = new TextEncoder().encode(JSON.stringify({ workspaceId, channelId }));
    let binary = ''; for (const byte of bytes) binary += String.fromCharCode(byte);
    return `wsvoice_${btoa(binary).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_')}`;
  }
  async function loadWorkspaceMessages() {
    if(!state.activeWorkspace||!state.activeWorkspaceChannel)return;
    if(['voice','stage'].includes(state.activeWorkspaceChannel.type)) {
      const isStage=state.activeWorkspaceChannel.type==='stage';
      const box=$('#workspaceMessages');const heading=node('h3','workspace-voice-heading','');heading.innerHTML=`${svgIcon(isStage?'mic':'voice',18)}<span>${escapeHtml(state.activeWorkspaceChannel.name)}</span>`;box.replaceChildren(heading,node('p','muted',isStage?'Stage komunitas: anggota dapat mendengar; mikrofon hanya aktif setelah mendapat izin atau persetujuan moderator.':'Ruang suara komunitas. Izin connectVoice dan speak dikelola oleh role dan channel.'));
      const voiceId=workspaceVoiceTargetId(state.activeWorkspace.id,state.activeWorkspaceChannel.id);
      const audio=node('button','primary',isStage?'Dengar panggung':'Gabung suara');audio.addEventListener('click',()=>startGroupCall(voiceId,'audio'));
      box.append(audio);
      if(!isStage){const video=node('button','secondary','Gabung video');video.addEventListener('click',()=>startGroupCall(voiceId,'video'));box.append(video);}
      if(isStage){
        try{
          const r=await api(`/workspaces/${encodeURIComponent(state.activeWorkspace.id)}/channels/${encodeURIComponent(state.activeWorkspaceChannel.id)}/stage`);
          const stage=r.stage||{};box.append(node('p','muted',`Status kamu: ${stage.myStatus||'audience'} · ${stage.speakers?.length||0} pembicara`));
          const request=node('button','secondary','Minta menjadi pembicara');request.addEventListener('click',async()=>{try{const x=await api(`/workspaces/${state.activeWorkspace.id}/channels/${state.activeWorkspaceChannel.id}/stage/request`,{method:'POST',body:{}});toast(`Permintaan: ${x.request.status}`);await loadWorkspaceMessages();}catch(e){toast(e.message);}});box.append(request);
          const leave=node('button','secondary','Lepas status pembicara');leave.addEventListener('click',async()=>{try{await api(`/workspaces/${state.activeWorkspace.id}/channels/${state.activeWorkspaceChannel.id}/stage/speaker`,{method:'DELETE'});await loadWorkspaceMessages();}catch(e){toast(e.message);}});box.append(leave);
          if(stage.canModerate){const heading=node('h4','','Permintaan bicara');box.append(heading);for(const row of stage.requests||[]){const wrap=node('div','stage-request-row');wrap.append(node('span','',row.user?.displayName||row.userId));const approve=node('button','secondary','Izinkan');approve.addEventListener('click',async()=>{try{await api(`/workspaces/${state.activeWorkspace.id}/channels/${state.activeWorkspaceChannel.id}/stage/requests/${row.id}/approve`,{method:'POST',body:{}});await loadWorkspaceMessages();}catch(e){toast(e.message);}});const deny=node('button','secondary','Tolak');deny.addEventListener('click',async()=>{try{await api(`/workspaces/${state.activeWorkspace.id}/channels/${state.activeWorkspaceChannel.id}/stage/requests/${row.id}/deny`,{method:'POST',body:{}});await loadWorkspaceMessages();}catch(e){toast(e.message);}});wrap.append(approve,deny);box.append(wrap);}}
        }catch(e){if(e.status!==403)toast(e.message);}
      }
      return;
    }
    if(state.activeWorkspaceChannel.type==='category') { $('#workspaceMessages').replaceChildren(node('p','muted','Kategori hanya untuk mengelompokkan channel.'));return; }
    try {const r=await api(`/workspaces/${encodeURIComponent(state.activeWorkspace.id)}/channels/${encodeURIComponent(state.activeWorkspaceChannel.id)}/messages?limit=100`);state.workspaceMessages=r.messages||[];renderWorkspaceMessages();}
    catch(e){toast(e.message);}
  }
  function renderWorkspaceMessages() {
    const box=$('#workspaceMessages');box.replaceChildren();
    for(const m of state.workspaceMessages) {
      const card=node('article','workspace-message');const meta=node('div','workspace-message-meta',`${m.senderName||'Anggota'} · ${new Date(m.createdAt).toLocaleString()}`);card.append(meta);
      if(m.title)card.append(node('b','workspace-thread-title',m.title));
      if(m.text)card.append(node('p','',m.text));
      if(m.poll) {
        const poll=node('section','workspace-poll');poll.append(node('b','',m.poll.question));
        const counts=m.poll.counts||m.poll.options.map(()=>0);
        m.poll.options.forEach((option,i)=>{const b=node('button','poll-option',`${option} · ${counts[i]} suara`);b.addEventListener('click',async()=>{try{await api(`/workspaces/${state.activeWorkspace.id}/channels/${state.activeWorkspaceChannel.id}/messages/${m.id}/vote`,{method:'POST',body:{option:i}});await loadWorkspaceMessages();}catch(e){toast(e.message);}});poll.append(b);});card.append(poll);
      }
      if(m.replyCount||m.threadId===m.id){const b=node('button','text-link','');b.innerHTML=`${svgIcon('thread',13)}<span>${m.replyCount||0} balasan</span>`;b.addEventListener('click',()=>openWorkspaceThread(m));card.append(b);}
      const actions=node('div','workspace-message-actions');const react=node('button','text-link','');react.innerHTML=`${svgIcon('thumbsup',13)}<span>Apresiasi</span>`;react.title='Beri reaksi positif';react.setAttribute('aria-label','Beri reaksi positif');react.addEventListener('click',async()=>{try{await api(`/workspaces/${state.activeWorkspace.id}/channels/${state.activeWorkspaceChannel.id}/messages/${m.id}/reactions`,{method:'POST',body:{emoji:'👍'}});await loadWorkspaceMessages();}catch(e){toast(e.message);}});actions.append(react);
      const thread=node('button','text-link','Buat thread');thread.addEventListener('click',()=>createWorkspaceThread());actions.append(thread);
      if(m.senderId===state.me.id||activeWorkspaceCan('manageMessages')){const del=node('button','text-link danger-text','Hapus');del.addEventListener('click',async()=>{if(!confirm('Hapus pesan ini?'))return;try{await api(`/workspaces/${state.activeWorkspace.id}/channels/${state.activeWorkspaceChannel.id}/messages/${m.id}`,{method:'DELETE'});await loadWorkspaceMessages();}catch(e){toast(e.message);}});actions.append(del);}
      card.append(actions);box.append(card);
    }
    if(!box.children.length)box.append(node('p','muted','Belum ada pesan di channel ini.'));
    box.scrollTop=box.scrollHeight;
  }
  async function createWorkspaceThread() {
    if(!state.activeWorkspace||!state.activeWorkspaceChannel)return toast('Pilih channel terlebih dahulu.');
    const title=prompt('Judul thread baru');if(!title)return;const text=prompt('Pesan pembuka thread');if(!text)return;
    try{const r=await api(`/workspaces/${state.activeWorkspace.id}/channels/${state.activeWorkspaceChannel.id}/threads`,{method:'POST',body:{title,text}});toast('Thread dibuat');await loadWorkspaceMessages();await openWorkspaceThread(r.thread);}catch(e){toast(e.message);}
  }
  async function openWorkspaceThread(thread) {
    try {
      const r=await api(`/workspaces/${state.activeWorkspace.id}/channels/${state.activeWorkspaceChannel.id}/threads/${thread.id}`);
      const answer=prompt(`Thread: ${r.thread.title||r.thread.text}\n${r.replies.length} balasan. Tulis balasan baru:`);if(!answer)return;
      await api(`/workspaces/${state.activeWorkspace.id}/channels/${state.activeWorkspaceChannel.id}/threads/${thread.id}/messages`,{method:'POST',body:{text:answer}});await loadWorkspaceMessages();toast('Balasan thread terkirim');
    }catch(e){toast(e.message);}
  }
  $('#workspaceOpen').addEventListener('click',async()=>{workspaceDialog.showModal();try{await loadWorkspaces();}catch(e){toast(e.message);}});
  $('#workspaceClose').addEventListener('click',()=>workspaceDialog.close());
  $('#workspaceCreate').addEventListener('click',async()=>{const name=prompt('Nama server komunitas');if(!name)return;const description=prompt('Deskripsi server (opsional)')||'';try{const r=await api('/workspaces',{method:'POST',body:{name,description,visibility:'invite'}});await loadWorkspaces();await openWorkspace(r.workspace.id);toast('Server dibuat');}catch(e){toast(e.message);}});
  $('#workspaceChannelCreate').addEventListener('click',async()=>{if(!state.activeWorkspace)return;const name=prompt('Nama channel (misalnya general, announcements, forum)');if(!name)return;const type=(prompt('Tipe: text / announcement / forum / voice / stage','text')||'text').toLowerCase();const topic=prompt('Topik channel (opsional)')||'';try{await api(`/workspaces/${state.activeWorkspace.id}/channels`,{method:'POST',body:{name,type,topic}});await openWorkspace(state.activeWorkspace.id);toast('Channel dibuat');}catch(e){toast(e.message);}});
  $('#workspaceRoleCreate').addEventListener('click',async()=>{if(!state.activeWorkspace)return;const name=prompt('Nama role baru');if(!name)return;try{await api(`/workspaces/${state.activeWorkspace.id}/roles`,{method:'POST',body:{name,color:'blue',permissions:['viewChannel','readMessageHistory','sendMessages','addReactions','createThreads','sendInThreads']}});await openWorkspace(state.activeWorkspace.id);toast('Role dibuat');}catch(e){toast(e.message);}});
  $('#workspaceInvite').addEventListener('click',async()=>{if(!state.activeWorkspace)return;try{const r=await api(`/workspaces/${state.activeWorkspace.id}/invites`,{method:'POST',body:{expiresHours:168,maxUses:0}});await navigator.clipboard?.writeText(r.invite.url);toast('Invite link dibuat dan disalin');}catch(e){toast(e.message);}});
  const workspaceMembersButton = $('#workspaceMembers');
  workspaceMembersButton?.addEventListener('click', async () => {
    const ws=state.activeWorkspace; if(!ws||!activeWorkspaceCan('manageMembers'))return;
    try {
      const result=await api(`/workspaces/${encodeURIComponent(ws.id)}/membership-requests`);
      const requests=result.requests||[];
      if(!requests.length)return toast('Belum ada permintaan bergabung.');
      for(const row of requests){
        const who=row.user?.displayName||row.user?.username||row.userId;
        const decision=prompt(`Permintaan dari ${who}. Ketik approve atau reject. Kosongkan untuk melewati.`, 'approve');
        if(!decision)continue;
        const value=decision.trim().toLowerCase(); if(!['approve','reject'].includes(value)){toast('Pilihan tidak valid; gunakan approve atau reject.');continue;}
        await api(`/workspaces/${encodeURIComponent(ws.id)}/membership-requests/${encodeURIComponent(row.id)}/decision`,{method:'POST',body:{decision:value}});
      }
      await loadWorkspaces(); await openWorkspace(ws.id); toast('Daftar permintaan diperbarui.');
    } catch(e){toast(e.message);}
  });

  const eventDialog=$('#workspaceEventsDialog');
  function localDateTimeValue(date){const d=new Date(date);const off=d.getTimezoneOffset();return new Date(d.getTime()-off*60000).toISOString().slice(0,16);}
  async function loadWorkspaceEvents(){
    const ws=state.activeWorkspace;if(!ws)return;
    const r=await api(`/workspaces/${encodeURIComponent(ws.id)}/events`);const list=$('#workspaceEventList');list.replaceChildren();
    if(!r.events?.length){list.append(node('p','muted','Belum ada event yang dijadwalkan.'));return;}
    for(const ev of r.events){
      const card=node('article','community-event-card');card.append(node('h3','',ev.title),node('p','',ev.description||'Tanpa deskripsi'),node('p','muted',`${new Date(ev.startAt).toLocaleString()} – ${new Date(ev.endAt).toLocaleString()} · ${ev.location||'Online'}`),node('p','muted',`${ev.goingCount} akan hadir · ${ev.interestedCount} tertarik · Status: ${ev.status}`));
      const actions=node('div','community-event-actions');
      for(const [status,label] of [['going','Hadir'],['interested','Tertarik'],['not_going','Tidak hadir']]){const b=node('button',ev.myRsvp===status?'primary':'secondary',label);b.addEventListener('click',async()=>{try{await api(`/workspaces/${ws.id}/events/${ev.id}/rsvp`,{method:'POST',body:{status}});await loadWorkspaceEvents();}catch(e){toast(e.message);}});actions.append(b);}
      if(ev.createdBy===state.me?.id||activeWorkspaceCan('manageEvents')){const cancel=node('button','danger-button','Batalkan');cancel.addEventListener('click',async()=>{if(!confirm(`Batalkan event “${ev.title}”?`))return;try{await api(`/workspaces/${ws.id}/events/${ev.id}`,{method:'PATCH',body:{status:'cancelled'}});await loadWorkspaceEvents();}catch(e){toast(e.message);}});actions.append(cancel);}
      card.append(actions);list.append(card);
    }
  }
  $('#workspaceEvents').addEventListener('click',async()=>{
    if(!state.activeWorkspace)return;const select=$('#workspaceEventChannel');select.replaceChildren(new Option('Tanpa channel',''));
    for(const channel of state.activeWorkspace.channels||[])if(!['category','voice','stage'].includes(channel.type))select.add(new Option(`# ${channel.name}`,channel.id));
    const start=new Date(Date.now()+60*60*1000);const end=new Date(Date.now()+2*60*60*1000);$('#workspaceEventForm').elements.startAt.value=localDateTimeValue(start);$('#workspaceEventForm').elements.endAt.value=localDateTimeValue(end);
    $('#workspaceEventForm').querySelector('button[type="submit"]').disabled=!activeWorkspaceCan('manageEvents');
    eventDialog.showModal();try{await loadWorkspaceEvents();}catch(e){toast(e.message);}
  });
  $('#workspaceEventsClose').addEventListener('click',()=>eventDialog.close());
  $('#workspaceEventForm').addEventListener('submit',async e=>{
    e.preventDefault();const ws=state.activeWorkspace;if(!ws)return;const f=new FormData(e.currentTarget);
    try{await api(`/workspaces/${ws.id}/events`,{method:'POST',body:{title:f.get('title'),description:f.get('description'),channelId:f.get('channelId'),location:f.get('location'),startAt:new Date(f.get('startAt')).toISOString(),endAt:new Date(f.get('endAt')).toISOString(),timezone:Intl.DateTimeFormat().resolvedOptions().timeZone||'Asia/Jakarta'}});e.currentTarget.reset();await loadWorkspaceEvents();toast('Event berhasil dibuat.');}
    catch(err){toast(err.message);}
  });

  const automodDialog=$('#workspaceAutoModDialog');
  async function loadWorkspaceAutoMod(){
    const ws=state.activeWorkspace;if(!ws)return;
    const [rulesResult,queueResult]=await Promise.all([api(`/workspaces/${ws.id}/automod/rules`),api(`/workspaces/${ws.id}/automod/queue`)]);
    const rules=$('#workspaceAutoModRules');rules.replaceChildren();
    if(!rulesResult.rules?.length)rules.append(node('p','muted','Belum ada rule AutoMod.'));
    for(const rule of rulesResult.rules){const card=node('article','community-rule-card');card.append(node('b','',rule.name||rule.type),node('p','',`${rule.type} · ${rule.action} · ${rule.enabled?'Aktif':'Nonaktif'}${rule.keyword?` · ${rule.keyword}`:''}`));const actions=node('div','community-rule-actions');const toggle=node('button','secondary',rule.enabled?'Nonaktifkan':'Aktifkan');toggle.addEventListener('click',async()=>{try{await api(`/workspaces/${ws.id}/automod/rules/${rule.id}`,{method:'PATCH',body:{enabled:!rule.enabled}});await loadWorkspaceAutoMod();}catch(e){toast(e.message);}});const del=node('button','secondary','Hapus');del.addEventListener('click',async()=>{try{await api(`/workspaces/${ws.id}/automod/rules/${rule.id}`,{method:'DELETE'});await loadWorkspaceAutoMod();}catch(e){toast(e.message);}});actions.append(toggle,del);card.append(actions);rules.append(card);}
    const queue=$('#workspaceAutoModQueue');queue.replaceChildren();
    if(!queueResult.items?.length)queue.append(node('p','muted','Tidak ada item yang perlu ditinjau.'));
    for(const item of queueResult.items){const card=node('article','community-rule-card');card.append(node('b','',item.ruleName||'AutoMod'),node('p','',item.reason||'Terdeteksi konten yang melanggar aturan.'),node('p','',item.contentSnippet||'[Tidak ada cuplikan]'));const actions=node('div','community-rule-actions');for(const [decision,label] of [['dismiss','Abaikan'],['remove','Hapus pesan']]){const b=node('button','secondary',label);b.addEventListener('click',async()=>{try{await api(`/workspaces/${ws.id}/automod/queue/${item.id}`,{method:'PATCH',body:{decision}});await loadWorkspaceAutoMod();}catch(e){toast(e.message);}});actions.append(b);}card.append(actions);queue.append(card);}
  }
  $('#workspaceAutoMod').addEventListener('click',async()=>{if(!state.activeWorkspace)return;automodDialog.showModal();try{await loadWorkspaceAutoMod();}catch(e){toast(e.message);}});
  $('#workspaceAutoModClose').addEventListener('click',()=>automodDialog.close());
  $('#workspaceAutoModForm').addEventListener('submit',async e=>{
    e.preventDefault();const ws=state.activeWorkspace;if(!ws)return;const f=new FormData(e.currentTarget);const type=String(f.get('type'));const payload={type,action:f.get('action'),name:({keyword:'Kata/frasa',links:'Filter tautan',mention_spam:'Spam mention',caps_ratio:'Huruf kapital',repeated_message:'Pesan berulang'})[type]||type};if(type==='keyword')payload.keyword=f.get('keyword');
    try{await api(`/workspaces/${ws.id}/automod/rules`,{method:'POST',body:payload});e.currentTarget.elements.keyword.value='';await loadWorkspaceAutoMod();toast('Rule AutoMod ditambahkan.');}catch(err){toast(err.message);}
  });
  $('#workspaceComposer').addEventListener('submit',async(e)=>{e.preventDefault();if(!state.activeWorkspace||!state.activeWorkspaceChannel)return toast('Pilih channel.');const input=$('#workspaceInput'),text=input.value.trim();if(!text)return;try{await api(`/workspaces/${state.activeWorkspace.id}/channels/${state.activeWorkspaceChannel.id}/messages`,{method:'POST',body:{text}});input.value='';await loadWorkspaceMessages();}catch(err){toast(err.message);}});
  $('#workspacePoll').addEventListener('click',async()=>{if(!state.activeWorkspace||!state.activeWorkspaceChannel)return toast('Pilih channel.');const question=prompt('Pertanyaan polling');if(!question)return;const options=(prompt('Pilihan, pisahkan dengan koma','Ya,Tidak')||'').split(',').map(x=>x.trim()).filter(Boolean);try{await api(`/workspaces/${state.activeWorkspace.id}/channels/${state.activeWorkspaceChannel.id}/messages`,{method:'POST',body:{poll:{question,options,anonymous:true}}});await loadWorkspaceMessages();}catch(e){toast(e.message);}});
  $('#workspaceThread').addEventListener('click',createWorkspaceThread);
  if(state.socket){state.socket.on('workspace:message:new',(m)=>{if(state.activeWorkspace?.id===m.workspaceId&&state.activeWorkspaceChannel?.id===m.channelId)loadWorkspaceMessages().catch(()=>{});});state.socket.on('workspace:thread:new',(m)=>{if(state.activeWorkspace?.id===m.workspaceId&&state.activeWorkspaceChannel?.id===m.channelId)loadWorkspaceMessages().catch(()=>{});});}

  // v3.0 Creator & Social Studio, backed by authenticated platform APIs.
  const platformDialog = $('#platformStudioDialog');
  $('#platformStudioOpen')?.addEventListener('click', async()=>{platformDialog.showModal();await Promise.allSettled([loadChannelDiscovery(),loadStickerDiscovery(),loadCommunityEvents(),loadMediaToolCapability()]);});
  $('[data-close-v300]')?.addEventListener('click',()=>platformDialog.close());
  async function loadChannelDiscovery(q='') { const r=await api(`/channels/discover?q=${encodeURIComponent(q)}`);const list=$('#channelDiscoverResults');list.replaceChildren();if(!r.channels?.length)list.append(node('small','muted','Tidak ada channel publik ditemukan.'));for(const ch of r.channels){const card=node('article','v300-result-card');card.append(node('b','',ch.name),node('small','muted',`${ch.category} · ${ch.memberCount} anggota`),node('p','',ch.description||'Channel publik'));if(!ch.joined){const join=node('button','secondary','Gabung');join.addEventListener('click',async()=>{try{await api(`/channels/${ch.id}/join`,{method:'POST',body:{}});await loadChannelDiscovery($('#channelDiscoverForm').elements.q.value);toast('Berhasil bergabung.');}catch(e){toast(e.message);}});card.append(join);}list.append(card);} }
  $('#channelDiscoverForm')?.addEventListener('submit',e=>{e.preventDefault();loadChannelDiscovery(new FormData(e.currentTarget).get('q')||'').catch(x=>toast(x.message));});
  async function loadCommunityEvents(){const r=await api('/community/events');const list=$('#communityEventResults');list.replaceChildren();if(!r.events?.length)list.append(node('small','muted','Belum ada event publik atau event yang dapat kamu lihat.'));for(const ev of r.events){const card=node('article','v300-result-card');card.append(node('b','',ev.title),node('small','muted',`${new Date(ev.startsAt).toLocaleString()} – ${new Date(ev.endsAt).toLocaleString()}`),node('p','',ev.description||ev.location||'Event komunitas'),node('small','muted',`${ev.attendees?.going||0} hadir · ${ev.attendees?.maybe||0} mungkin`));const actions=node('div','v300-result-actions');for(const [status,label] of [['going','Hadir'],['maybe','Mungkin'],['declined','Tidak hadir']]){const btn=node('button',ev.myStatus===status?'primary':'secondary',label);btn.addEventListener('click',async()=>{try{await api(`/community/events/${ev.id}/rsvp`,{method:'POST',body:{status}});await loadCommunityEvents();}catch(e){toast(e.message);}});actions.append(btn);}card.append(actions);list.append(card);} }
  $('#communityEventForm')?.addEventListener('submit',async e=>{e.preventDefault();const f=new FormData(e.currentTarget);try{await api('/community/events',{method:'POST',body:{title:f.get('title'),description:f.get('description'),startsAt:new Date(f.get('startsAt')).toISOString(),endsAt:new Date(f.get('endsAt')).toISOString(),location:f.get('location'),visibility:f.get('visibility')}});e.currentTarget.reset();await loadCommunityEvents();toast('Event komunitas dibuat.');}catch(x){toast(x.message);}});
  $('#creatorMediaUploadForm')?.addEventListener('submit',async e=>{e.preventDefault();const file=new FormData(e.currentTarget).get('file');if(!(file instanceof File))return;try{const sourceId=await uploadFile(file,0,1);const converted=await api(`/media/${encodeURIComponent(sourceId)}/make-sticker`,{method:'POST',body:{}});const mediaId=converted.media.id;$('#creatorMediaUploadResult').textContent=`Stiker WebP tersimpan. ID: ${mediaId}`;$('#stickerPackCreateForm').elements.mediaIds.value=mediaId;}catch(x){toast(x.message);}});
  $('#stickerPackCreateForm')?.addEventListener('submit',async e=>{e.preventDefault();const f=new FormData(e.currentTarget),mediaIds=String(f.get('mediaIds')||'').split(',').map(x=>x.trim()).filter(Boolean);try{const r=await api('/stickers/packs',{method:'POST',body:{name:f.get('name'),mediaIds,visibility:f.get('visibility')}});toast(`Paket ${r.pack.name} dibuat.`);await loadStickerDiscovery('');}catch(x){toast(x.message);}});
  async function loadStickerDiscovery(q=''){const r=await api(`/stickers/discover?q=${encodeURIComponent(q)}`);const list=$('#stickerDiscoverResults');list.replaceChildren();if(!r.packs?.length)list.append(node('small','muted','Belum ada sticker pack publik.'));for(const pack of r.packs){const card=node('article','v300-result-card');card.append(node('b','',pack.name),node('small','muted',`${pack.stickerCount} stiker`));const install=node('button','secondary','Pasang paket');install.addEventListener('click',async()=>{try{await api(`/stickers/packs/${pack.id}/install`,{method:'POST',body:{}});toast('Sticker pack terpasang.');install.disabled=true;install.textContent='Terpasang';}catch(e){toast(e.message);}});card.append(install);list.append(card);} }
  $('#stickerDiscoverForm')?.addEventListener('submit',e=>{e.preventDefault();loadStickerDiscovery(new FormData(e.currentTarget).get('q')||'').catch(x=>toast(x.message));});
  $('#gifSearchForm')?.addEventListener('submit',async e=>{e.preventDefault();const q=new FormData(e.currentTarget).get('q');const list=$('#gifSearchResults');list.textContent='Mencari…';try{const r=await api(`/media/gifs/search?q=${encodeURIComponent(q)}`);list.replaceChildren();for(const gif of r.gifs||[]){const link=document.createElement('a');link.href=gif.url;link.target='_blank';link.rel='noopener noreferrer';link.className='v300-gif-item';const img=document.createElement('img');img.src=gif.previewUrl;img.alt=gif.title||'GIF';img.loading='lazy';link.append(img);link.title=gif.title||'Buka GIF';list.append(link);}if(!list.children.length)list.append(node('small','muted','Tidak ada GIF ditemukan.'));}catch(x){list.textContent=x.message;}});
  async function loadMediaToolCapability(){try{const r=await api('/media/tools/capabilities');$('#mediaToolCapability').textContent=r.ffmpeg?'FFmpeg tersedia · pemotongan video/audio, GIF, dan konversi stiker WebP aktif.':r.reason;}catch(e){$('#mediaToolCapability').textContent=e.message;}}
  $('#mediaEditForm')?.addEventListener('submit',async e=>{e.preventDefault();const f=new FormData(e.currentTarget),kind=f.get('kind'),id=String(f.get('mediaId'));try{const r=kind==='gif'?await api(`/media/${encodeURIComponent(id)}/make-gif`,{method:'POST',body:{start:Number(f.get('start')),duration:Number(f.get('duration'))}}):await api(`/media/${encodeURIComponent(id)}/trim`,{method:'POST',body:{kind,start:Number(f.get('start')),duration:Number(f.get('duration'))}});$('#mediaEditResult').replaceChildren(node('b','',`Hasil media ID: ${r.media.id}`),node('small','muted',`${r.media.originalName} · ${r.media.mime} · ${r.media.size} bytes`));$('#documentPreviewForm').elements.mediaId.value=r.media.id;}catch(x){toast(x.message);}});
  $('#documentPreviewForm')?.addEventListener('submit',async e=>{e.preventDefault();const id=String(new FormData(e.currentTarget).get('mediaId'));try{const r=await api(`/media/${encodeURIComponent(id)}/preview`),p=r.preview;const area=$('#documentPreviewResult');area.replaceChildren(node('b','',p.name),node('small','muted',`${p.mime} · ${p.size} bytes · ${p.previewType}`));if(p.text)area.append(node('pre','v300-document-text',p.text));else{const url=await getMediaUrl(id);const a=node('a','', 'Buka preview / unduh dokumen');a.href=url;a.target='_blank';a.rel='noopener noreferrer';area.append(a);}e.currentTarget.dataset.rootMediaId=id;}catch(x){toast(x.message);}});
  $('#documentVersionsLoad')?.addEventListener('click',async()=>{const id=$('#documentPreviewForm').elements.mediaId.value.trim();if(!id)return toast('Masukkan media ID dokumen.');try{const r=await api(`/media/${encodeURIComponent(id)}/versions`);const list=$('#documentVersionsResult');list.replaceChildren();for(const v of r.versions){list.append(node('p','',`v${v.version} · ${v.name} · ${v.size} bytes${v.current?' · TERKINI':''}`));}$('#documentVersionForm').dataset.rootMediaId=id;}catch(e){toast(e.message);}});
  $('#documentVersionForm')?.addEventListener('submit',async e=>{e.preventDefault();const root=e.currentTarget.dataset.rootMediaId;if(!root)return toast('Muat daftar versi dokumen terlebih dahulu.');const f=new FormData(e.currentTarget);try{await api(`/media/${encodeURIComponent(root)}/versions`,{method:'POST',body:{mediaId:f.get('mediaId'),note:f.get('note')}});toast('Versi dokumen tercatat.');$('#documentVersionsLoad').click();}catch(x){toast(x.message);}});
  $('#mutualLookupForm')?.addEventListener('submit',async e=>{e.preventDefault();const handle=String(new FormData(e.currentTarget).get('handle')||'').replace(/^@/,'');const box=$('#mutualLookupResults');try{const profile=await api(`/public/profiles/${encodeURIComponent(handle)}`);const r=await api(`/users/${encodeURIComponent(profile.profile.id)}/mutual`);box.replaceChildren(node('b','',profile.profile.displayName),node('p','',`${r.mutualGroupCount} mutual groups · ${r.mutualContactCount===null?'jumlah mutual contacts disembunyikan':`${r.mutualContactCount} mutual contacts`}`));for(const group of r.mutualGroups||[])box.append(node('small','',group.name));for(const contact of r.mutualContacts||[])box.append(node('small','',`@${contact.handle} · ${contact.displayName}`));}catch(x){box.textContent=x.message;}});
  $('#studioAudioRoomBtn')?.addEventListener('click',()=>{platformDialog.close();if(state.active?.type==='group')startGroupCall(state.active.id,'audio');else{const groups=state.conversations.filter(c=>c.type==='group');if(!groups.length)return toast('Belum ada grup.');const raw=prompt(`Pilih grup:\n${groups.map((g,i)=>`${i+1}. ${conversationName(g)}`).join('\n')}`,'1');if(raw===null)return;const group=groups[Number(raw)-1];if(group)startGroupCall(group.id,'audio');}});

  $('#logout').addEventListener('click', async () => { if (!confirm('Keluar dari R,K,A CHAT Web?')) return; try { await api('/auth/logout', { method: 'POST' }); } catch (_) {} stopLiveLocation().catch(() => {}); state.socket?.disconnect(); setToken(''); state.me = null; state.active = null; authView.classList.remove('hidden'); appView.classList.add('hidden'); switchAuth('login'); });
  // Refresh a focused chat periodically as a resilient fallback for sleeping browser tabs.
  setInterval(() => { if (state.token && document.visibilityState === 'visible') { loadConversations().catch(() => {}); if (state.active) loadMessages().catch(() => {}); } }, 15000);
  window.addEventListener('pagehide', () => {
    if (state.locationWatchId !== null && navigator.geolocation) navigator.geolocation.clearWatch(state.locationWatchId);
    if (state.liveLocationId && state.token) {
      fetch(`/api/live-locations/${encodeURIComponent(state.liveLocationId)}/stop`, { method: 'POST', headers: { Authorization: `Bearer ${state.token}`, 'Content-Type': 'application/json' }, body: '{}', keepalive: true }).catch(() => {});
    }
    if (state.call?.id) { state.socket?.emit('call:end', { callId: state.call.id }); state.call.localStream?.getTracks().forEach(t => t.stop()); state.call.pc?.close(); }
    if (state.groupRoom && state.groupCallId) { try { state.groupRoom.disconnect(); } catch (_) {} fetch(`/api/group-calls/${encodeURIComponent(state.groupCallId)}/leave`, { method: 'POST', headers: { Authorization: `Bearer ${state.token}`, 'Content-Type': 'application/json' }, body: '{}', keepalive: true }).catch(() => {}); }
  });
  boot();
})();
