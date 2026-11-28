'use strict';

const crypto = require('node:crypto');

function payloadOf(message) {
  if (message?.payload && typeof message.payload === 'object' && !Array.isArray(message.payload)) return message.payload;
  for (const candidate of [message?.nativeBody, message?.text]) {
    if (typeof candidate !== 'string' || !candidate.trim()) continue;
    try { const parsed = JSON.parse(candidate); if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed; } catch (_) {}
  }
  return {};
}

function resolveRichType(message) {
  const raw = String(message?.messageType || message?.type || '').toLowerCase();
  const payload = payloadOf(message);
  const resolved = raw === 'rich' ? String(payload._rkaType || payload.k || payload.type || 'rich').toLowerCase() : raw;
  const aliases = { carousel_message: 'carousel', flow_message: 'form', event_invitation: 'event', question_message: 'interactive' };
  return aliases[resolved] || resolved;
}

function ensureState(db, message) {
  db.nativeRichStates ||= [];
  let row = db.nativeRichStates.find(x => x.id === message.id);
  if (!row) { row = { id: message.id, state: {} }; db.nativeRichStates.push(row); }
  if (!row.state || typeof row.state !== 'object' || Array.isArray(row.state)) row.state = {};
  return row.state;
}

function asItems(payload, state) {
  if (!Array.isArray(state.items)) {
    const source = Array.isArray(payload.items) ? payload.items : Array.isArray(payload.tasks) ? payload.tasks : [];
    state.items = source.slice(0, 50).map((item, index) => typeof item === 'string'
      ? { id: `item_${index + 1}`, t: item.slice(0, 120), d: 0, assignedTo: null }
      : { id: String(item?.id || `item_${index + 1}`), t: String(item?.title || item?.text || item?.t || '').slice(0, 120), d: item?.done || item?.d ? 1 : 0, assignedTo: item?.assignedTo || null });
  }
  return state.items;
}


function mergedPollVotes(db, messageId) {
  const merged = new Map();
  for (const row of (db.pollVotes || []).filter(x => x.messageId === messageId)) {
    if (row.userId) merged.set(row.userId, Array.isArray(row.optionIndexes) ? row.optionIndexes : []);
  }
  const legacy = (db.nativeRichStates || []).find(x => x.id === messageId)?.state?.votes || {};
  for (const [userId, indexes] of Object.entries(legacy)) if (!merged.has(userId)) merged.set(userId, Array.isArray(indexes) ? indexes : []);
  return merged;
}

function safeActionUrl(raw) {
  try {
    const u = new URL(String(raw || ''));
    if (u.protocol !== 'https:' || u.username || u.password) return null;
    return u.toString();
  } catch (_) { return null; }
}

function findDeclaredAction(payload, actionId, cardId) {
  const root = Array.isArray(payload.actions) ? payload.actions : [];
  const buttons = Array.isArray(payload.buttons) ? payload.buttons.map(button => ({
    ...button, id: button?.id || button?.name, label: button?.label || button?.title || button?.displayText,
    type: button?.type || button?.action || 'reply', text: button?.text || button?.replyText || button?.value
  })) : [];
  const sections = Array.isArray(payload.sections) ? payload.sections.flatMap(section => Array.isArray(section?.rows) ? section.rows.map(row => ({
    ...row, id: row?.id, label: row?.title || row?.label, type: row?.type || 'reply', text: row?.replyText || row?.value || row?.title || row?.label
  })) : []) : [];
  const options = Array.isArray(payload.options) ? payload.options.slice(0, 8).map(option => ({ id: option?.id, label: option?.label || option?.text, type: 'reply', text: option?.replyText || option?.value || option?.label || option?.text })) : [];
  const cards = Array.isArray(payload.cards) ? payload.cards.slice(0, 10) : [];
  const card = cards.find(x => String(x?.id || x?.cardId || '') === String(cardId || '')) || null;
  const actions = [...root, ...buttons, ...sections, ...options, ...(card && Array.isArray(card.actions) ? card.actions : [])];
  return actions.find(a => String(a?.id || a?.actionId || '') === String(actionId || '')) || null;
}

function catalogProducts(payload) {
  const rows = Array.isArray(payload.products) ? payload.products : Array.isArray(payload.items) ? payload.items : Array.isArray(payload.cards) ? payload.cards : (payload.id || payload.productId || payload.sku) ? [payload] : [];
  return rows.slice(0, 50).map((product, index) => ({
    id: String(product?.id || product?.productId || product?.sku || `product_${index + 1}`),
    title: String(product?.title || product?.name || product?.label || 'Produk').slice(0, 140),
    description: String(product?.description || '').slice(0, 500),
    price: Number(product?.price ?? product?.unitPrice ?? product?.amount),
    currency: String(product?.currency || payload.currency || 'IDR').slice(0, 8),
    image: typeof product?.image === 'string' ? product.image.slice(0, 1000) : (typeof product?.imageUrl === 'string' ? product.imageUrl.slice(0, 1000) : '')
  }));
}

function publicState(db, message, userId) {
  const type = resolveRichType(message), payload = payloadOf(message);
  const state = (db.nativeRichStates || []).find(x => x.id === message.id)?.state || {};
  if (type === 'quiz') {
    return { type, participants: Object.keys(state.quizSubmissions || {}).length,
      mySubmission: state.quizSubmissions?.[userId] ? { score: state.quizSubmissions[userId].score, total: state.quizSubmissions[userId].total, submittedAt: state.quizSubmissions[userId].submittedAt } : null };
  }
  if (type === 'study_quiz') {
    const mine = state.studyQuizResponses?.[userId] || null;
    return { type, participants: Object.keys(state.studyQuizResponses || {}).length,
      answered: !!mine, myResponse: mine ? { optionIds: [...(mine.optionIds || [])], submittedAt: mine.submittedAt } : null };
  }
  if (type === 'task' || type === 'task_update' || type === 'checklist' || type === 'tasks') {
    const items = asItems(payload, { ...state });
    return { type, items: items.map(x => ({ ...x })), closed: !!state.closed,
      done: items.filter(x => x.d).length, total: items.length };
  }
  if (['rich_card','carousel','interactive','rich_response','buttons_message','list_message','interactive_message','native_flow_message','question_message','ai_prompt_suggestions'].includes(type)) {
    const clicks = state.actionCounts || {};
    return { type, selectedCardId: state.selectedCards?.[userId] || null, actionCounts: { ...clicks } };
  }
  if (['catalog_message','product_catalog','product','product_variant','product_collection','shop_storefront'].includes(type)) {
    const products = catalogProducts(payload);
    const cart = state.carts?.[userId] || { items: [] };
    const cartItems = (cart.items || []).map(item => ({ ...item }));
    const orders = (state.orders || []).filter(order => order.buyerId === userId || message.senderId === userId).map(order => ({ ...order, items: order.items.map(item => ({ ...item })) }));
    return { type, products, cart: cartItems, cartTotal: cartItems.reduce((sum, x) => sum + x.price * x.quantity, 0), orders };
  }
  if (type === 'order') {
    const orders = (state.orders || []).filter(order => order.buyerId === userId || message.senderId === userId).map(order => ({ ...order, items: order.items.map(item => ({ ...item })) }));
    return { type, status: state.status || payload.status || 'baru', orders };
  }
  if (type === 'survey') {
    const submissions = state.surveySubmissions || {};
    const mine = submissions[userId] || null;
    return { type, participants: Object.keys(submissions).length,
      submitted: !!mine, submittedAt: mine?.submittedAt || null,
      myAnswers: mine ? { ...mine.answers } : null };
  }
  if (type === 'bot_feedback') {
    const submissions = state.feedbackSubmissions || {};
    const mine = submissions[userId] || null;
    const scores = Object.values(submissions).map(x => Number(x.score)).filter(x => Number.isInteger(x) && x >= 1 && x <= 5);
    const distribution = [1, 2, 3, 4, 5].map(score => ({ score, count: scores.filter(x => x === score).length }));
    return { type, total: scores.length, average: scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : 0,
      distribution, myScore: mine?.score || null, submitted: !!mine };
  }
  if (type === 'reminder') {
    const mine = state.reminderResponses?.[userId] || null;
    return { type, acknowledged: !!mine?.acknowledged, acknowledgedAt: mine?.acknowledgedAt || null,
      snoozedUntil: mine?.snoozedUntil || null };
  }
  return { type, state: { ...state } };
}

function nativeStateForMember(db, message, userId) {
  const type = resolveRichType(message), payload = payloadOf(message);
  const state = (db.nativeRichStates || []).find(x => x.id === message.id)?.state || {};
  if (type === 'poll' || type === 'poll_creation') {
    const votes = {};
    for (const row of (db.pollVotes || []).filter(x => x.messageId === message.id)) votes[row.userId] = row.optionIndexes || [];
    for (const [memberId, indexes] of Object.entries(state.votes || {})) if (!Object.prototype.hasOwnProperty.call(votes, memberId)) votes[memberId] = indexes;
    return { votes, closed: !!state.closed || !!payload.closed || !!(payload.closesAt && Date.parse(payload.closesAt) <= Date.now()) ? 1 : 0 };
  }
  if (type === 'event' || type === 'scheduled_call_creation') {
    const rows = (db.eventRsvps || []).filter(x => x.messageId === message.id);
    const mine = rows.find(x => x.userId === userId);
    return { rsvp: mine ? { [userId]: mine.status } : {}, counts: {
      going: rows.filter(x => x.status === 'going').length,
      maybe: rows.filter(x => x.status === 'maybe').length,
      declined: rows.filter(x => x.status === 'declined').length
    } };
  }
  if (type === 'form') {
    const rows = (db.formResponses || []).filter(x => x.messageId === message.id);
    return { submittedByMe: rows.some(x => x.userId === userId), responseCount: rows.length };
  }
  if (type === 'quiz') {
    const view = publicState(db, message, userId);
    return { quizMine: view.mySubmission || null, participants: view.participants || 0 };
  }
  if (type === 'study_quiz') {
    const view = publicState(db, message, userId);
    return { answered: !!view.answered, myResponse: view.myResponse || null, participants: view.participants || 0 };
  }
  if (['task', 'task_update', 'checklist', 'tasks'].includes(type)) {
    const view = publicState(db, message, userId);
    return { items: view.items || [], closed: view.closed ? 1 : 0, done: view.done || 0, total: view.total || 0 };
  }
  if (['rich_card','carousel','interactive','rich_response','buttons_message','list_message','interactive_message','native_flow_message','question_message'].includes(type)) {
    const view = publicState(db, message, userId);
    return { selectedCardId: view.selectedCardId || null, actionCounts: view.actionCounts || {} };
  }
  if (['catalog_message','product_catalog','product','product_variant','product_collection','shop_storefront'].includes(type)) {
    const view = publicState(db, message, userId);
    return { cartMine: view.cart || [], cartTotal: view.cartTotal || 0, orders: view.orders || [] };
  }
  if (type === 'order') {
    const view = publicState(db, message, userId);
    return { status: view.status || 'baru', orders: view.orders || [] };
  }
  if (type === 'survey') {
    const view = publicState(db, message, userId);
    return { submitted: !!view.submitted, participants: view.participants || 0, submittedAt: view.submittedAt || null };
  }
  if (type === 'bot_feedback') {
    const view = publicState(db, message, userId);
    return { submitted: !!view.submitted, myScore: view.myScore || null, total: view.total || 0, average: view.average || 0, distribution: view.distribution || [] };
  }
  if (type === 'reminder') {
    const view = publicState(db, message, userId);
    return { acknowledged: !!view.acknowledged, acknowledgedAt: view.acknowledgedAt || null, snoozedUntil: view.snoozedUntil || null };
  }
  return {};
}

function applyRichAction({ db, message, userId, request, now = () => new Date().toISOString() }) {
  const type = resolveRichType(message), payload = payloadOf(message), state = ensureState(db, message);
  const action = String(request?.action || request?.act || '').trim().toLowerCase();
  const fail = (error, status = 400) => ({ ok: false, status, error });
  const result = {};
  if (type === 'study_quiz') {
    if (action !== 'study_quiz_answer') return fail('Aksi kuis belajar tidak dikenal.');
    const options = Array.isArray(payload.options) ? payload.options : [];
    const rawIds = Array.isArray(request.optionIds) ? request.optionIds : [request.optionId];
    const selectedIds = [...new Set(rawIds.map(value => String(value || '').trim()).filter(Boolean))];
    const allowMultiple = String(payload.answerMode || 'single') === 'multiple';
    const max = allowMultiple ? Math.min(8, options.length) : 1;
    const validIds = new Set(options.map(option => String(option?.id || '')));
    if (!selectedIds.length || selectedIds.length > max || selectedIds.some(id => !validIds.has(id))) return fail('Pilihan jawaban kuis tidak valid.');
    state.studyQuizResponses ||= {};
    if (!payload.allowRetake && state.studyQuizResponses[userId]) return fail('Kuis belajar ini sudah dijawab.', 409);
    const response = { optionIds: selectedIds, submittedAt: now() };
    state.studyQuizResponses[userId] = response;
    result.myResponse = { ...response, optionIds: [...response.optionIds] };
    result.participants = Object.keys(state.studyQuizResponses).length;
    result.explanation = String(payload.explanation || '').slice(0, 1200);
  } else if (type === 'ai_prompt_suggestions') {
    if (action !== 'prompt_select') return fail('Aksi saran AI tidak dikenal.');
    const promptId = String(request?.promptId || request?.id || '').slice(0, 80);
    const rows = Array.isArray(payload.suggestions) ? payload.suggestions : [];
    const selected = rows.find(row => String(row?.promptId || row?.id || '') === promptId);
    if (!selected) return fail('Saran prompt tidak ditemukan.', 404);
    const text = String(selected.prompt || selected.text || '').trim().slice(0, 500);
    if (!text) return fail('Saran prompt kosong.');
    state.promptSelectedBy ||= {};
    state.promptSelectedBy[userId] = { promptId, at: now() };
    result.replyText = text;
    result.selectedPromptId = promptId;
  } else if (['rich_card','carousel','interactive','rich_response','buttons_message','list_message','interactive_message','native_flow_message','question_message'].includes(type)) {
    const cardId = String(request?.cardId || '').slice(0, 100);
    const actionId = String(request?.actionId || '').slice(0, 100);
    const declared = findDeclaredAction(payload, actionId, cardId);
    if (action === 'select_card') {
      const cards = Array.isArray(payload.cards) ? payload.cards : [];
      if (!cards.some(card => String(card?.id || card?.cardId || '') === cardId)) return fail('Kartu tidak ditemukan.');
      state.selectedCards ||= {}; state.selectedCards[userId] = cardId;
      result.selectedCardId = cardId;
    } else {
      if (!declared) return fail('Aksi kartu tidak terdaftar pada pesan ini.', 403);
      const kind = String(declared.type || declared.action || 'callback').toLowerCase();
      state.actionCounts ||= {}; state.actionUsers ||= {}; state.actionUsers[actionId] ||= [];
      if (declared.singleUse && state.actionUsers[actionId].includes(userId)) return fail('Aksi ini hanya dapat digunakan sekali.', 409);
      if (kind === 'open_url' || kind === 'url') {
        const url = safeActionUrl(declared.url || declared.value);
        if (!url) return fail('Tautan aksi harus menggunakan HTTPS.');
        result.actionResult = { type: 'open_url', url };
      } else if (kind === 'copy' || kind === 'copy_text') {
        result.actionResult = { type: 'copy_text', text: String(declared.text || declared.value || '').slice(0, 2000) };
      } else if (kind === 'reply' || kind === 'send_text') {
        const text = String(declared.text || declared.value || '').trim().slice(0, 4000);
        if (!text) return fail('Isi balasan aksi kosong.');
        result.replyText = text;
      } else {
        state.lastAction = { actionId, cardId, by: userId, at: now() };
        result.actionResult = { type: 'callback', actionId, cardId };
      }
      state.actionCounts[actionId] = Number(state.actionCounts[actionId] || 0) + 1;
      if (!state.actionUsers[actionId].includes(userId)) state.actionUsers[actionId].push(userId);
    }
  } else if ((type === 'poll' || type === 'poll_creation') && ['close', 'poll_close'].includes(action)) {
    if (message.senderId !== userId) return fail('Hanya pembuat polling yang dapat menutupnya.', 403);
    state.closed = true; state.closedAt = now(); result.closed = true;
  } else if (type === 'quiz') {
    const questions = Array.isArray(payload.questions) ? payload.questions.slice(0, 50) : [];
    const answers = Array.isArray(request.answers) ? request.answers : null;
    if (!questions.length || !answers || answers.length !== questions.length) return fail('Jawaban kuis harus lengkap.');
    if (!payload.allowRetake && state.quizSubmissions?.[userId]) return fail('Kuis ini sudah kamu kerjakan.', 409);
    const clean = [];
    let score = 0, total = 0;
    for (let i = 0; i < questions.length; i++) {
      const options = Array.isArray(questions[i]?.options) ? questions[i].options : [];
      const answer = Number(answers[i]);
      if (!Number.isInteger(answer) || answer < 0 || answer >= options.length) return fail(`Jawaban nomor ${i + 1} tidak valid.`);
      const correct = Number(questions[i]?.correctIndex ?? questions[i]?.correctAnswerIndex ?? -1);
      if (Number.isInteger(correct) && correct >= 0 && correct < options.length) { total++; if (answer === correct) score++; }
      clean.push(answer);
    }
    state.quizSubmissions ||= {};
    const submission = { answers: clean, score, total, submittedAt: now() };
    state.quizSubmissions[userId] = submission;
    result.mySubmission = { score, total, submittedAt: submission.submittedAt };
  } else if (['task', 'task_update', 'checklist', 'tasks'].includes(type)) {
    if (state.closed) return fail('Daftar tugas sudah ditutup.', 409);
    const items = asItems(payload, state);
    if (action === 'task_toggle' || action === 'toggle') {
      const index = Number(request.index ?? request.i);
      if (!Number.isInteger(index) || !items[index]) return fail('Tugas tidak ditemukan.');
      items[index].d = items[index].d ? 0 : 1; items[index].updatedBy = userId; items[index].updatedAt = now();
      result.item = { ...items[index] };
    } else if (action === 'task_add' || action === 'add') {
      const text = String(request.text || '').trim().slice(0, 120);
      if (!text) return fail('Nama tugas wajib diisi.');
      if (items.length >= 50) return fail('Maksimal 50 tugas.');
      const item = { id: `item_${crypto.randomUUID().replaceAll('-', '').slice(0, 12)}`, t: text, d: 0, assignedTo: null, createdBy: userId, createdAt: now() };
      items.push(item); result.item = { ...item };
    } else if (action === 'task_delete' || action === 'del') {
      if (message.senderId !== userId) return fail('Hanya pembuat daftar yang dapat menghapus tugas.', 403);
      const index = Number(request.index ?? request.i);
      if (!Number.isInteger(index) || !items[index]) return fail('Tugas tidak ditemukan.');
      result.removed = items.splice(index, 1)[0];
    } else if (action === 'task_assign') {
      const index = Number(request.index ?? request.i), assignee = String(request.userId || '').slice(0, 100);
      const conversation = (db.conversations || []).find(c => c.id === message.conversationId);
      if (!Number.isInteger(index) || !items[index] || !conversation?.members?.includes(assignee)) return fail('Penugasan tidak valid.');
      items[index].assignedTo = assignee; items[index].updatedBy = userId; items[index].updatedAt = now(); result.item = { ...items[index] };
    } else if (action === 'task_close' || action === 'close') {
      if (message.senderId !== userId) return fail('Hanya pembuat daftar yang dapat menutupnya.', 403);
      state.closed = true; state.closedAt = now();
    } else return fail('Aksi daftar tugas tidak dikenal.');
    result.items = items.map(x => ({ ...x })); result.done = items.filter(x => x.d).length; result.total = items.length;
  } else if (['catalog_message','product_catalog','product','product_variant','product_collection','shop_storefront'].includes(type)) {
    const products = catalogProducts(payload);
    state.carts ||= {}; state.carts[userId] ||= { items: [] };
    const cart = state.carts[userId]; cart.items ||= [];
    if (action === 'cart_add') {
      const product = products.find(p => p.id === String(request.productId || ''));
      const quantity = Math.max(1, Math.min(99, Number(request.quantity || 1)));
      if (!product || !Number.isFinite(product.price) || product.price < 0 || !Number.isInteger(quantity)) return fail('Produk atau jumlah tidak valid.');
      let line = cart.items.find(x => x.productId === product.id);
      if (!line) { line = { productId: product.id, title: product.title, price: product.price, currency: product.currency, quantity: 0 }; cart.items.push(line); }
      line.quantity = Math.min(99, line.quantity + quantity); result.cart = cart.items.map(x => ({ ...x }));
    } else if (action === 'cart_remove') {
      cart.items = cart.items.filter(x => x.productId !== String(request.productId || ''));
      result.cart = cart.items.map(x => ({ ...x }));
    } else if (action === 'order_create') {
      if (message.senderId === userId) return fail('Pemilik katalog tidak dapat memesan produknya sendiri.', 403);
      if (!cart.items.length) return fail('Keranjang masih kosong.', 409);
      state.orders ||= [];
      const items = cart.items.map(x => ({ ...x }));
      const order = { id: `ord_${crypto.randomUUID().replaceAll('-', '')}`, messageId: message.id, conversationId: message.conversationId,
        buyerId: userId, sellerId: message.senderId, items, currency: items[0]?.currency || payload.currency || 'IDR',
        total: items.reduce((sum, x) => sum + x.price * x.quantity, 0), status: 'baru', createdAt: now(), updatedAt: now() };
      if (!Number.isFinite(order.total) || order.total > 1e15) return fail('Total pesanan tidak valid.');
      state.orders.push(order); cart.items = []; result.order = { ...order, items: order.items.map(x => ({ ...x })) };
    } else if (action === 'order_status') {
      state.orders ||= [];
      const order = state.orders.find(x => x.id === String(request.orderId || ''));
      if (!order) return fail('Pesanan tidak ditemukan.', 404);
      const status = String(request.status || '').toLowerCase();
      if (order.sellerId === userId && ['diterima', 'dikirim', 'selesai', 'ditolak'].includes(status)) {
        const allowed = { baru: ['diterima', 'ditolak'], diterima: ['dikirim'], dikirim: ['selesai'] };
        if (!(allowed[order.status] || []).includes(status)) return fail('Perubahan status pesanan tidak valid.', 409);
        order.status = status;
      } else if (order.buyerId === userId && status === 'batal' && order.status === 'baru') order.status = 'batal';
      else return fail('Kamu tidak memiliki izin untuk mengubah status pesanan.', 403);
      order.updatedAt = now(); order.statusHistory ||= []; order.statusHistory.push({ status, by: userId, at: order.updatedAt });
      result.order = { ...order, items: order.items.map(x => ({ ...x })) };
    } else return fail('Aksi katalog tidak dikenal.');
    result.cart = cart.items.map(x => ({ ...x })); result.cartTotal = cart.items.reduce((sum, x) => sum + x.price * x.quantity, 0);
  } else if (type === 'order') {
    state.orders ||= [];
    const status = String(request.status || request.s || '').toLowerCase();
    const order = state.orders.find(x => x.id === String(request.orderId || ''));
    if (!order && ['status','order_status'].includes(action)) {
      const current = state.status || payload.status || 'baru';
      const seller = message.senderId !== userId;
      const allowed = { baru: seller ? ['diterima', 'ditolak'] : ['batal'], diterima: seller ? ['dikirim'] : [], dikirim: seller ? ['selesai'] : [] };
      if (!(allowed[current] || []).includes(status)) return fail('Perubahan status pesanan tidak diizinkan atau tidak valid.', 403);
      state.status = status; state.statusHistory ||= []; state.statusHistory.push({ status, by: userId, at: now() });
      result.status = status;
    } else {
      if (!order) return fail('Pesanan tidak ditemukan.', 404);
      if (order.sellerId === userId && ['diterima', 'dikirim', 'selesai', 'ditolak'].includes(status)) {
        const allowed = { baru: ['diterima', 'ditolak'], diterima: ['dikirim'], dikirim: ['selesai'] };
        if (!(allowed[order.status] || []).includes(status)) return fail('Perubahan status pesanan tidak valid.', 409);
        order.status = status;
      } else if (order.buyerId === userId && status === 'batal' && order.status === 'baru') order.status = 'batal';
      else return fail('Kamu tidak memiliki izin untuk mengubah status pesanan.', 403);
      order.updatedAt = now(); order.statusHistory ||= []; order.statusHistory.push({ status, by: userId, at: order.updatedAt });
      result.order = { ...order, items: order.items.map(x => ({ ...x })) };
    }
  } else if (type === 'survey') {
    if (action !== 'survey_submit') return fail('Aksi survei tidak dikenal.');
    const questions = Array.isArray(payload.questions) ? payload.questions.slice(0, 20) : [];
    const input = request.answers;
    if (!questions.length || !input || typeof input !== 'object' || Array.isArray(input)) return fail('Jawaban survei tidak valid.');
    state.surveySubmissions ||= {};
    if (!payload.allowRetake && state.surveySubmissions[userId]) return fail('Survei ini sudah kamu isi.', 409);
    const answers = {};
    for (let i = 0; i < questions.length; i++) {
      const q = questions[i] || {};
      const key = String(q.id || `q_${i + 1}`).slice(0, 64);
      const raw = input[key];
      const kind = String(q.type || 'single').toLowerCase();
      const options = Array.isArray(q.options) ? q.options.map(x => String(typeof x === 'object' ? (x.value ?? x.label ?? x.text ?? '') : x)) : [];
      if (q.required && (raw === undefined || raw === null || raw === '' || (Array.isArray(raw) && !raw.length))) return fail(`Pertanyaan ${i + 1} wajib dijawab.`);
      if (raw === undefined || raw === null || raw === '') continue;
      if (kind === 'text' || kind === 'textarea') {
        if (typeof raw !== 'string' || raw.length > 2000) return fail(`Jawaban pertanyaan ${i + 1} tidak valid.`);
        answers[key] = raw.trim();
      } else if (kind === 'multiple') {
        if (!Array.isArray(raw) || raw.length > 12 || raw.some(x => !options.includes(String(x)))) return fail(`Pilihan pertanyaan ${i + 1} tidak valid.`);
        answers[key] = [...new Set(raw.map(String))];
      } else {
        if (Array.isArray(raw) || !options.includes(String(raw))) return fail(`Pilihan pertanyaan ${i + 1} tidak valid.`);
        answers[key] = String(raw);
      }
    }
    const submission = { answers, submittedAt: now() };
    state.surveySubmissions[userId] = submission;
    result.submitted = true;
    result.participants = Object.keys(state.surveySubmissions).length;
  } else if (type === 'bot_feedback') {
    if (action !== 'feedback_submit') return fail('Aksi feedback tidak dikenal.');
    const score = Number(request.score);
    if (!Number.isInteger(score) || score < 1 || score > 5) return fail('Nilai feedback harus 1 sampai 5.');
    const comment = String(request.comment || '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 500);
    state.feedbackSubmissions ||= {};
    if (state.feedbackSubmissions[userId]) return fail('Penilaian ini sudah kamu kirim.', 409);
    state.feedbackSubmissions[userId] = { score, comment, submittedAt: now() };
    const scores = Object.values(state.feedbackSubmissions).map(x => Number(x.score)).filter(x => Number.isInteger(x) && x >= 1 && x <= 5);
    result.myScore = score;
    result.total = scores.length;
    result.average = scores.reduce((a, b) => a + b, 0) / Math.max(1, scores.length);
  } else if (type === 'reminder') {
    if (!['reminder_ack', 'reminder_snooze'].includes(action)) return fail('Aksi pengingat tidak dikenal.');
    state.reminderResponses ||= {};
    const current = state.reminderResponses[userId] || {};
    if (action === 'reminder_ack') {
      state.reminderResponses[userId] = { acknowledged: true, acknowledgedAt: now(), snoozedUntil: null };
      result.acknowledged = true;
    } else {
      const allowed = new Map([['5m', 5], ['15m', 15], ['1h', 60], ['1d', 1440]]);
      const minutes = allowed.get(String(request.duration || '15m'));
      if (!minutes) return fail('Durasi tunda tidak valid.');
      const until = new Date(Date.parse(now()) + minutes * 60000).toISOString();
      state.reminderResponses[userId] = { ...current, acknowledged: false, snoozedUntil: until };
      result.snoozedUntil = until;
    }
  } else return fail('Tipe pesan ini belum memiliki aksi interaktif.');
  state.updatedAt = now();
  return { ok: true, type, state, result, publicState: publicState(db, message, userId) };
}

module.exports = { payloadOf, resolveRichType, ensureState, publicState, nativeStateForMember, applyRichAction, safeActionUrl, catalogProducts, mergedPollVotes };
