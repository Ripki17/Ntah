import crypto from 'node:crypto';
const WebSocket = globalThis.WebSocket;
if (!WebSocket) throw new Error('Node.js WebSocket global tidak tersedia; gunakan Node.js 22+.');

const base = (process.env.TEST_BASE_URL || 'http://127.0.0.1:3000').replace(/\/$/, '');
if (process.env.ALLOW_NATIVE_INTEGRATION_TESTS !== 'yes') {
  console.error('Refusing to create test users/data. Use a staging server and set ALLOW_NATIVE_INTEGRATION_TESTS=yes.');
  process.exit(2);
}
const parsed = new URL(base);
const wsBase = `${parsed.protocol === 'https:' ? 'wss:' : 'ws:'}//${parsed.host}`;
const suffix = crypto.randomBytes(5).toString('hex');
const results = [];
const stamp = Date.now();
const waitMs = Number(process.env.TEST_TIMEOUT_MS || 10000);

function check(name, fn) {
  return (async () => {
    try { await fn(); results.push({ name, status: 'PASS' }); }
    catch (e) { results.push({ name, status: 'FAIL', detail: String(e?.message || e) }); }
  })();
}
function waitFor(client, predicate, label, timeoutMs = waitMs) {
  const old = client.history.find(predicate);
  if (old) return Promise.resolve(old);
  return new Promise((resolve, reject) => {
    const waiter = { predicate, resolve: value => { clearTimeout(timer); resolve(value); }, reject };
    const timer = setTimeout(() => {
      client.waiters = client.waiters.filter(x => x !== waiter);
      reject(new Error(`timeout: ${label}`));
    }, timeoutMs);
    client.waiters.push(waiter);
  });
}
function send(client, payload) {
  if (client.ws.readyState !== WebSocket.OPEN) throw new Error(`${client.id} WebSocket is not open`);
  client.ws.send(JSON.stringify(payload));
}
async function rpc(client, payload, expected, label) {
  const rid = `test_${crypto.randomBytes(6).toString('hex')}`;
  const response = waitFor(client, m => m.rid === rid && (!expected || m.t === expected || m.t === 'err'), label || expected);
  send(client, { ...payload, rid });
  const frame = await response;
  if (frame.t === 'err') throw new Error(`${label || payload.t}: ${frame.error || frame.msg || frame.code}`);
  return frame;
}
async function connectNative(id, deviceId, name) {
  const ws = new WebSocket(`${wsBase}/native`);
  const client = { id, deviceId, name, token: '', ws, history: [], waiters: [] };
  ws.addEventListener('message', event => {
    let frame;
    try { const raw = event.data; frame = JSON.parse(typeof raw === 'string' ? raw : Buffer.from(raw).toString('utf8')); } catch { return; }
    client.history.push(frame);
    if (client.history.length > 1000) client.history.splice(0, client.history.length - 1000);
    for (const waiter of [...client.waiters]) {
      if (waiter.predicate(frame)) {
        client.waiters = client.waiters.filter(x => x !== waiter);
        waiter.resolve(frame);
      }
    }
  });
  const opened = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timeout opening WebSocket for ${id}`)), waitMs);
    timer.unref?.();
    ws.addEventListener('open', () => { clearTimeout(timer); resolve(); }, { once: true });
    ws.addEventListener('error', event => { clearTimeout(timer); reject(event.error || new Error(`WebSocket error for ${id}`)); }, { once: true });
  });
  await opened;
  const auth = waitFor(client, m => m.t === 'authok' || m.t === 'err' || m.t === 'banned', `native auth for ${id}`);
  send(client, { t: 'auth', id, did: deviceId, device: name, v: 1, active: true, name, about: 'Integration smoke test' });
  const frame = await auth;
  if (frame.t !== 'authok') throw new Error(`auth ${id} failed: ${frame.error || frame.msg || frame.t}`);
  client.token = frame.token;
  client.deviceId = frame.did || deviceId;
  return client;
}
const authHeader = c => `Bearer ${c.id}:${c.token}:${c.deviceId}`;
async function close(c) { try { c?.ws?.close(); } catch {} }
function waitForClose(client, label) {
  if (!client?.ws || client.ws.readyState === WebSocket.CLOSED) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timeout: ${label}`)), waitMs);
    client.ws.addEventListener('close', () => { clearTimeout(timer); resolve(); }, { once: true });
  });
}
function socketWaitFor(client, predicate, label, timeoutMs = waitMs) {
  const old = client.history.find(predicate);
  if (old) return Promise.resolve(old);
  return new Promise((resolve, reject) => {
    const waiter = { predicate, resolve: value => { clearTimeout(timer); resolve(value); } };
    const timer = setTimeout(() => { client.waiters = client.waiters.filter(x => x !== waiter); reject(new Error(`timeout: ${label}`)); }, timeoutMs);
    client.waiters.push(waiter);
  });
}
async function connectWebSession(token, conversationId) {
  const ws = new WebSocket(`${wsBase}/socket.io/?EIO=4&transport=websocket`);
  const client = { ws, history: [], waiters: [] };
  ws.addEventListener('message', event => {
    const raw = typeof event.data === 'string' ? event.data : Buffer.from(event.data).toString('utf8');
    if (raw === '2') { try { ws.send('3'); } catch {} return; }
    let frame;
    if (raw.startsWith('42')) {
      try { const [name, data] = JSON.parse(raw.slice(2)); frame = { event: name, data }; } catch { return; }
    } else frame = { packet: raw };
    client.history.push(frame);
    if (client.history.length > 1000) client.history.splice(0, client.history.length - 1000);
    for (const waiter of [...client.waiters]) if (waiter.predicate(frame)) {
      client.waiters = client.waiters.filter(x => x !== waiter); waiter.resolve(frame);
    }
  });
  const opened = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout opening Web Socket.IO session')), waitMs);
    ws.addEventListener('open', () => { clearTimeout(timer); resolve(); }, { once: true });
    ws.addEventListener('error', () => { clearTimeout(timer); reject(new Error('Web Socket.IO transport error')); }, { once: true });
  });
  await opened;
  await socketWaitFor(client, f => typeof f.packet === 'string' && f.packet.startsWith('0{'), 'Engine.IO open packet');
  ws.send(`40${JSON.stringify({ token })}`);
  await socketWaitFor(client, f => typeof f.packet === 'string' && f.packet.startsWith('40{'), 'Socket.IO namespace auth');
  ws.send(`42${JSON.stringify(['join', conversationId])}`);
  client.conversationId = conversationId;
  return client;
}
async function webApi(token, method, endpoint, body) {
  const response = await fetch(`${base}${endpoint}`, { method, headers: { Authorization: `Bearer ${token}`, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) }, body: body === undefined ? undefined : JSON.stringify(body) });
  let data = {}; try { data = await response.json(); } catch {}
  if (!response.ok) throw new Error(`${method} ${endpoint} -> HTTP ${response.status}: ${data.error || 'request failed'}`);
  return data;
}

let a, b, webSocket, webToken, conversationId;
try {
  const health = await fetch(`${base}/api/health`).then(r => r.json());
  if (!health.ok) throw new Error('health endpoint is not healthy');
  a = await connectNative(`it_a_${suffix}`, `it_dev_a_${suffix}`, `RKA integration device A`);
  b = await connectNative(`it_b_${suffix}`, `it_dev_b_${suffix}`, `RKA integration device B`);
} catch (e) {
  await close(a); await close(b); try { webSocket?.ws?.close(); } catch {}
  console.error(JSON.stringify({ base, fatal: String(e?.message || e), results }, null, 2));
  process.exit(1);
}

const messageId = `itmsg${suffix}`;
const mediaId = `itmed${suffix}`;
const groupId = `itgrp${suffix}`;
const statusId = `itsts${suffix}`;
const callId = `itcall${suffix}`;
const botId = `it${suffix}_bot`;
let channelId = '';

await check('Two native accounts authenticate on separate devices', async () => {
  if (!a.token || !b.token || a.id === b.id || a.deviceId === b.deviceId) throw new Error('account/device identities are not distinct');
});
await check('Accounts are not auto-discovered; exact ID lookup adds one contact', async () => {
  const aAuth = a.history.find(m => m.t === 'authok');
  const bAuth = b.history.find(m => m.t === 'authok');
  const aKnown = (aAuth?.users || []).some(u => u.id === b.id);
  const bKnown = (bAuth?.users || []).some(u => u.id === a.id);
  if (aKnown || bKnown) throw new Error('a new account appeared in another account profile list automatically');
  const added = waitFor(a, m => m.t === 'user' && m.added === true && m.u?.id === b.id, 'lookup result for exact account ID');
  send(a, { t: 'lookup', id: b.id });
  await added;
  const repeated = a.history.find(m => m.t === 'user' && m.added === true && m.u?.id === b.id);
  if (!repeated) throw new Error('explicit ID lookup did not return the requested contact');
});
await check('Direct text message A -> B and sender acknowledgement', async () => {
  const received = waitFor(b, m => m.t === 'msg' && m.m?.id === messageId, 'direct message delivered to B');
  const ack = waitFor(a, m => m.t === 'ack' && m.id === messageId && Number(m.s) >= 1, 'sender acknowledged on A');
  send(a, { t: 'send', m: { id: messageId, to: b.id, g: false, k: 0, body: 'RKA integration smoke test', ts: Date.now() } });
  await Promise.all([received, ack]);
});
await check('Web session for account B authenticates and joins the same direct conversation', async () => {
  const exchange = await fetch(`${base}/api/auth/native-exchange`, { method: 'POST', headers: { Authorization: authHeader(b), 'Content-Type': 'application/json' }, body: JSON.stringify({ deviceName: 'RKA Web integration test' }) });
  const exchangeData = await exchange.json();
  if (!exchange.ok || !exchangeData.token) throw new Error(`native-to-Web exchange failed: ${exchangeData.error || exchange.status}`);
  webToken = exchangeData.token;
  const sessions = await webApi(webToken, 'GET', '/api/sessions');
  if (!(sessions.sessions || []).some(session => session.current) || !(sessions.devices || []).some(device => device.deviceId === b.deviceId && device.native && device.active)) throw new Error('account sessions page did not list the current Web session and native Android device');
  const list = await webApi(webToken, 'GET', '/api/conversations');
  const conversation = (list.conversations || []).find(c => c.other?.id === a.id);
  if (!conversation) throw new Error('Web account B cannot see the direct conversation with A');
  conversationId = conversation.id;
  webSocket = await connectWebSession(webToken, conversationId);
});
await check('Web Socket.IO receives native message:new from account A', async () => {
  const richId = `itweb${suffix}`;
  const received = socketWaitFor(webSocket, f => f.event === 'message:new' && f.data?.id === richId, 'Web receives Android/native message:new');
  send(a, { t: 'send', m: { id: richId, to: b.id, g: false, k: 0, body: 'Cross-client realtime smoke test', ts: Date.now() } });
  await received;
});

await check('Rich carousel action is shared from account B to account A', async () => {
  const richId = `itrc${suffix}`;
  const receivedNative = waitFor(b, m => m.t === 'msg' && m.m?.id === richId && (() => { try { return JSON.parse(m.m.body || '{}')._rkaType === 'carousel'; } catch { return false; } })(), 'carousel message with type metadata on native B');
  const receivedWeb = socketWaitFor(webSocket, f => f.event === 'message:new' && f.data?.id === richId, 'carousel message reaches Web B');
  send(a, { t: 'send', m: { id: richId, to: b.id, g: false, k: 7, body: JSON.stringify({ _rkaType: 'carousel', title: 'Pilihan', cards: [{ id: 'c1', title: 'Kartu satu', actions: [{ id: 'confirm', type: 'callback', label: 'Pilih' }] }] }), ts: Date.now() } });
  await Promise.all([receivedNative, receivedWeb]);
  const reflected = waitFor(a, m => m.t === 'rich' && m.id === richId && Number(m.st?.actionCounts?.confirm || 0) === 1, 'carousel action reflected on Android/native A');
  const socketEvent = socketWaitFor(webSocket, f => f.event === 'message:interaction' && f.data?.id === richId, 'Web receives realtime message:interaction');
  await webApi(webToken, 'POST', `/api/messages/${encodeURIComponent(richId)}/actions`, { action: 'button', cardId: 'c1', actionId: 'confirm' });
  await Promise.all([reflected, socketEvent]);
  const state = await webApi(webToken, 'GET', `/api/messages/${encodeURIComponent(richId)}/interaction`);
  if (Number(state.actionCounts?.confirm || 0) !== 1) throw new Error('Web REST did not read back the shared carousel action count');
});
await check('Quiz score is private while participant count is shared', async () => {
  const quizId = `itqz${suffix}`;
  const received = waitFor(b, m => m.t === 'msg' && m.m?.id === quizId && (() => { try { return JSON.parse(m.m.body || '{}')._rkaType === 'quiz'; } catch { return false; } })(), 'quiz message with type metadata on B');
  send(a, { t: 'send', m: { id: quizId, to: b.id, g: false, k: 7, body: JSON.stringify({ _rkaType: 'quiz', title: 'Uji singkat', questions: [{ prompt: '2 + 2?', options: ['3', '4'], correctIndex: 1 }] }), ts: Date.now() } });
  await received;
  const sellerSummary = waitFor(a, m => m.t === 'rich' && m.id === quizId && m.st?.participants === 1 && (m.st?.quizMine === null || m.st?.quizMine === undefined), 'private quiz participant count on Android A');
  const socketEvent = socketWaitFor(webSocket, f => f.event === 'message:interaction' && f.data?.id === quizId, 'Web receives quiz submission update');
  await webApi(webToken, 'POST', `/api/messages/${encodeURIComponent(quizId)}/actions`, { action: 'quiz_submit', answers: [1] });
  await Promise.all([sellerSummary, socketEvent]);
  const state = await webApi(webToken, 'GET', `/api/messages/${encodeURIComponent(quizId)}/interaction`);
  if (state.mySubmission?.score !== 1) throw new Error('Web participant did not receive their own quiz score');
});
await check('Shared checklist update is delivered to both accounts', async () => {
  const taskId = `ittk${suffix}`;
  const received = waitFor(b, m => m.t === 'msg' && m.m?.id === taskId && (() => { try { return JSON.parse(m.m.body || '{}')._rkaType === 'checklist'; } catch { return false; } })(), 'checklist message with type metadata on B');
  send(a, { t: 'send', m: { id: taskId, to: b.id, g: false, k: 7, body: JSON.stringify({ _rkaType: 'checklist', title: 'Daftar', items: ['Satu', 'Dua'] }), ts: Date.now() } });
  await received;
  const reflected = waitFor(a, m => m.t === 'rich' && m.id === taskId && Number(m.st?.items?.[0]?.d || 0) === 1, 'checklist state on A');
  send(b, { t: 'rich_act', id: taskId, act: 'task_toggle', index: 0 });
  await reflected;
});
await check('Catalog cart and order status synchronize buyer and seller', async () => {
  const catalogId = `itca${suffix}`;
  const received = waitFor(b, m => m.t === 'msg' && m.m?.id === catalogId && (() => { try { return JSON.parse(m.m.body || '{}')._rkaType === 'product_catalog'; } catch { return false; } })(), 'catalog message with type metadata on B');
  send(a, { t: 'send', m: { id: catalogId, to: b.id, g: false, k: 7, body: JSON.stringify({ _rkaType: 'product_catalog', title: 'Test catalog', currency: 'IDR', products: [{ id: 'sku1', title: 'Produk uji', price: 12500, currency: 'IDR' }] }), ts: Date.now() } });
  await received;
  const orderOnSeller = waitFor(a, m => m.t === 'rich' && m.id === catalogId && Array.isArray(m.st?.orders) && m.st.orders.length === 1, 'new order on seller Android A');
  const socketEvent = socketWaitFor(webSocket, f => f.event === 'message:interaction' && f.data?.id === catalogId, 'Web receives cart/order state update');
  await webApi(webToken, 'POST', `/api/messages/${encodeURIComponent(catalogId)}/actions`, { action: 'cart_add', productId: 'sku1', quantity: 2, price: 1 });
  const sellerCartState = waitFor(a, m => m.t === 'rich' && m.id === catalogId && Array.isArray(m.st?.cartMine) && m.st.cartMine.length === 0, 'seller cannot see buyer private cart');
  await sellerCartState;
  await webApi(webToken, 'POST', `/api/messages/${encodeURIComponent(catalogId)}/actions`, { action: 'order_create' });
  await Promise.all([orderOnSeller, socketEvent]);
  const sellerState = a.history.find(m => m.t === 'rich' && m.id === catalogId && Array.isArray(m.st?.orders) && m.st.orders.length === 1);
  const order = sellerState.st.orders[0];
  if (Number(order.total) !== 25000) throw new Error('server did not use catalogue price for order total');
  const buyerAccepted = waitFor(b, m => m.t === 'rich' && m.id === catalogId && m.st?.orders?.[0]?.status === 'diterima', 'accepted order on buyer B');
  send(a, { t: 'rich_act', id: catalogId, act: 'order_status', orderId: order.id, status: 'diterima' });
  await buyerAccepted;
});
await check('Native resumable media upload resumes chunks and downloads on the other account', async () => {
  const chunkMediaId = `itchunk${suffix}`;
  const chunkMessageId = `itchunkmsg${suffix}`;
  const bytes = Buffer.alloc(2 * 1024 * 1024 + 37);
  bytes.set([137, 80, 78, 71, 13, 10, 26, 10], 0);
  for (let i = 8; i < bytes.length; i++) bytes[i] = (i * 31) % 251;
  const initResponse = await fetch(`${base}/media/uploads/init`, { method: 'POST', headers: { Authorization: authHeader(a), 'Content-Type': 'application/json' }, body: JSON.stringify({ mediaId: chunkMediaId, fileName: 'chunk-test.bin', size: bytes.length }) });
  const init = await initResponse.json();
  if (!initResponse.ok || !init.uploadId || init.totalChunks !== 2) throw new Error(`native chunk init failed: ${init.error || initResponse.status}`);
  const firstChunk = bytes.subarray(0, init.chunkBytes);
  const first = await fetch(`${base}/media/uploads/${init.uploadId}/chunks/0`, { method: 'PUT', headers: { Authorization: authHeader(a), 'Content-Type': 'application/octet-stream' }, body: firstChunk });
  if (!first.ok) throw new Error(`first chunk failed: ${first.status}`);
  const retry = await fetch(`${base}/media/uploads/${init.uploadId}/chunks/0`, { method: 'PUT', headers: { Authorization: authHeader(a), 'Content-Type': 'application/octet-stream' }, body: firstChunk });
  const retryData = await retry.json();
  if (!retry.ok || !retryData.replayed) throw new Error('same chunk retry was not treated idempotently');
  const second = await fetch(`${base}/media/uploads/${init.uploadId}/chunks/1`, { method: 'PUT', headers: { Authorization: authHeader(a), 'Content-Type': 'application/octet-stream' }, body: bytes.subarray(init.chunkBytes) });
  if (!second.ok) throw new Error(`second chunk failed: ${second.status}`);
  const complete = await fetch(`${base}/media/uploads/${init.uploadId}/complete`, { method: 'POST', headers: { Authorization: authHeader(a), 'Content-Type': 'application/json' }, body: '{}' });
  if (!complete.ok) throw new Error(`native chunk completion failed: ${complete.status}`);
  const received = waitFor(b, m => m.t === 'msg' && m.m?.id === chunkMessageId, 'resumable media message delivered to B');
  send(a, { t: 'send', m: { id: chunkMessageId, to: b.id, g: false, k: 1, body: '', media: chunkMediaId, ts: Date.now() } });
  await received;
  const down = await fetch(`${base}/media/${chunkMediaId}`, { headers: { Authorization: authHeader(b) } });
  if (!down.ok) throw new Error(`recipient resumable media download returned HTTP ${down.status}`);
  if (!Buffer.from(await down.arrayBuffer()).equals(bytes)) throw new Error('resumable media bytes differ from original bytes');
});

await check('Album/file bundle media can be downloaded by the recipient', async () => {
  const bundleId = `itfb${suffix}`;
  const embeddedMediaId = `itmb${suffix}`;
  const bytes = Buffer.from('RKA structured file bundle integration');
  const up = await fetch(`${base}/media/${embeddedMediaId}`, { method: 'PUT', headers: { Authorization: authHeader(a), 'Content-Type': 'application/octet-stream' }, body: bytes });
  if (!up.ok) throw new Error(`bundle upload returned HTTP ${up.status}`);
  const received = waitFor(b, m => m.t === 'msg' && m.m?.id === bundleId && (() => { try { return JSON.parse(m.m.body || '{}')._rkaType === 'file_bundle'; } catch { return false; } })(), 'file bundle message with type metadata on B');
  send(a, { t: 'send', m: { id: bundleId, to: b.id, g: false, k: 7, body: JSON.stringify({ _rkaType: 'file_bundle', title: 'Dokumen', items: [{ mediaId: embeddedMediaId, name: 'test.txt' }] }), ts: Date.now() } });
  await received;
  const down = await fetch(`${base}/media/${embeddedMediaId}`, { headers: { Authorization: authHeader(b) } });
  if (!down.ok) throw new Error(`embedded media recipient download returned HTTP ${down.status}`);
  const got = Buffer.from(await down.arrayBuffer());
  if (!got.equals(bytes)) throw new Error('embedded media bytes differ from uploaded bytes');
});

await check('Native media upload, message delivery and recipient download', async () => {
  // Signature-only tiny PNG fixture is enough to test byte transport; it is not a visual image fixture.
  const bytes = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3, 4]);
  const up = await fetch(`${base}/media/${mediaId}`, { method: 'PUT', headers: { Authorization: authHeader(a), 'Content-Type': 'application/octet-stream' }, body: bytes });
  if (!up.ok) throw new Error(`upload returned HTTP ${up.status}: ${(await up.text()).slice(0, 180)}`);
  const received = waitFor(b, m => m.t === 'msg' && m.m?.id === mediaId, 'media message delivered to B');
  send(a, { t: 'send', m: { id: mediaId, to: b.id, g: false, k: 1, body: '', media: mediaId, ts: Date.now() } });
  await received;
  const down = await fetch(`${base}/media/${mediaId}`, { headers: { Authorization: authHeader(b) } });
  if (!down.ok) throw new Error(`recipient download returned HTTP ${down.status}`);
  const got = Buffer.from(await down.arrayBuffer());
  if (!got.equals(bytes)) throw new Error('downloaded media bytes differ from uploaded bytes');
});
await check('Group create, membership event and group message', async () => {
  const groupEvent = waitFor(b, m => m.t === 'group' && m.g?.id === groupId, 'group membership on B');
  send(a, { t: 'group_create', id: groupId, name: 'RKA Test Group', color: 4279383126, members: [b.id] });
  await groupEvent;
  const groupMessageId = `itgm${suffix}`;
  const groupMsg = waitFor(b, m => m.t === 'msg' && m.m?.id === groupMessageId && m.m?.chat === groupId, 'group message on B');
  send(a, { t: 'send', m: { id: groupMessageId, to: groupId, g: true, k: 0, body: 'Group test', ts: Date.now() } });
  await groupMsg;
});
await check('Status publish and fan-out', async () => {
  const received = waitFor(b, m => m.t === 'status' && m.s?.id === statusId, 'status delivered to B');
  send(a, { t: 'status_post', id: statusId, text: 'Status test', color: 4279383126, ts: Date.now(), k: 0, dur: 0 });
  await received;
});
await check('Channel create, join, post and follower event', async () => {
  const made = await rpc(a, { t: 'ch_create', name: `RKA Test ${suffix}`, about: 'Integration test channel', cat: 'testing', open: false, photo: '' }, 'ch_ok', 'channel create');
  channelId = made.c?.id || '';
  if (!channelId) throw new Error('channel create response did not contain c.id');
  await rpc(b, { t: 'ch_join', id: channelId }, 'ch_ok', 'channel join');
  const postId = `itpost${suffix}`;
  const received = waitFor(b, m => m.t === 'ch_post' && m.p?.id === postId, 'channel post on follower B');
  await rpc(a, { t: 'ch_post', cid: channelId, id: postId, body: 'Channel post test', k: 0 }, 'ch_ok', 'channel post');
  await received;
});
await check('Call signaling invite, ring, accept, SDP, ICE and end', async () => {
  const invite = waitFor(b, m => m.t === 'call_invite' && m.cid === callId, 'call invite on B');
  send(a, { t: 'call_invite', to: b.id, cid: callId, video: false });
  await invite;
  const ringing = waitFor(a, m => m.t === 'call_ringing' && m.cid === callId, 'call ringing on A');
  send(b, { t: 'call_ringing', to: a.id, cid: callId }); await ringing;
  const accepted = waitFor(a, m => m.t === 'call_accept' && m.cid === callId, 'call accept on A');
  send(b, { t: 'call_accept', to: a.id, cid: callId }); await accepted;
  const sdp = waitFor(b, m => m.t === 'call_sdp' && m.cid === callId, 'SDP signal on B');
  send(a, { t: 'call_sdp', to: b.id, cid: callId, type: 'offer', sdp: 'v=0\r\no=integration 0 0 IN IP4 127.0.0.1\r\ns=-\r\nt=0 0\r\n' }); await sdp;
  const ice = waitFor(b, m => m.t === 'call_ice' && m.cid === callId, 'ICE signal on B');
  send(a, { t: 'call_ice', to: b.id, cid: callId, cand: { sdpMid: '0', sdpMLineIndex: 0, candidate: 'candidate:1 1 udp 1 127.0.0.1 9 typ host' } }); await ice;
  const ended = waitFor(b, m => m.t === 'call_end' && m.cid === callId, 'call end on B');
  send(a, { t: 'call_end', to: b.id, cid: callId }); await ended;
});
await check('Bot create and token return', async () => {
  const frame = await rpc(a, { t: 'bot_create', name: 'RKA Integration Bot', username: botId, about: 'Temporary integration bot' }, 'bot_create_ok', 'bot create');
  if (!frame.bot?.token || frame.bot?.id !== botId) throw new Error('bot response is missing bot id/token');
});
await check('Admin panel REST APIs (optional credentials)', async () => {
  const username = process.env.TEST_ADMIN_USERNAME;
  const password = process.env.TEST_ADMIN_PASSWORD;
  if (!username || !password) { results.push({ name: 'Admin panel REST APIs', status: 'SKIP', detail: 'Set TEST_ADMIN_USERNAME and TEST_ADMIN_PASSWORD to run this check.' }); return; }
  const r = await fetch(`${base}/api/admin/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password }) });
  if (!r.ok) throw new Error(`admin login returned HTTP ${r.status}`);
  const data = await r.json();
  if (!data.token) throw new Error('admin login did not return a token');
  for (const path of ['/api/admin/overview', '/api/admin/users', '/api/admin/groups', '/api/admin/settings', '/api/admin/reports']) {
    const res = await fetch(`${base}${path}`, { headers: { Authorization: `Bearer ${data.token}` } });
    if (!res.ok) throw new Error(`${path} returned HTTP ${res.status}`);
  }
});
await check('Revoking a registered Android device closes its native socket immediately', async () => {
  const current = await webApi(webToken, 'GET', '/api/sessions');
  const device = (current.devices || []).find(row => row.deviceId === b.deviceId && row.native && row.active);
  if (!device) throw new Error('native Android device was not listed in account security');
  const closed = waitForClose(b, 'native B device disconnect');
  await webApi(webToken, 'DELETE', `/api/devices/${encodeURIComponent(device.id)}`);
  await closed;
  const updated = await webApi(webToken, 'GET', '/api/sessions');
  if ((updated.devices || []).some(row => row.deviceId === b.deviceId && row.active)) throw new Error('revoked Android device still appears active');
});
await check('Logout-all revokes the browser JWT and all remaining sessions', async () => {
  const result = await webApi(webToken, 'POST', '/api/auth/logout-all', {});
  if (!Number.isInteger(result.revokedSessions)) throw new Error('logout-all did not return revocation count');
  const protectedRequest = await fetch(`${base}/api/conversations`, { headers: { Authorization: `Bearer ${webToken}` } });
  if (protectedRequest.status !== 401) throw new Error(`revoked Web JWT still authorized HTTP ${protectedRequest.status}`);
});

await close(a); await close(b); try { webSocket?.ws?.close(); } catch {}
const summary = { base, startedAt: new Date(stamp).toISOString(), finishedAt: new Date().toISOString(), testAccounts: [a.id, b.id], testDeviceIds: [a.deviceId, b.deviceId], results,
  note: 'This harness combines two native protocol accounts with a browser-style Socket.IO + REST session for account B. A PASS for call signaling does not prove real microphone/camera WebRTC media flow; that requires two physical/emulated Android devices and suitable network/TURN configuration.' };
console.log(JSON.stringify(summary, null, 2));
if (results.some(x => x.status === 'FAIL')) process.exitCode = 1;
