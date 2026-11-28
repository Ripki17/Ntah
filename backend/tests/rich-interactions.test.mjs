import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyRichAction,
  publicState,
  nativeStateForMember,
  resolveRichType,
  safeActionUrl,
  mergedPollVotes
} from '../lib/rich-interactions.js';

const clock = () => '2026-11-25T03:00:00.000Z';
function message(type, payload, senderId = 'seller') {
  return { id: `msg_${type}`, conversationId: 'conv_ab', senderId, type, messageType: type, payload, text: '' };
}
function dbFor() {
  return { nativeRichStates: [], conversations: [{ id: 'conv_ab', members: ['seller', 'buyer'] }], messages: [] };
}

test('card action ids resolve against the card and persist shared counts', () => {
  const db = dbFor();
  const m = message('carousel', { cards: [
    { id: 'c1', title: 'Item A', actions: [{ id: 'open', type: 'callback', label: 'Buka' }] },
    { id: 'c2', title: 'Item B', actions: [{ id: 'copy', type: 'copy_text', value: 'Kode-123' }] }
  ] });
  const selected = applyRichAction({ db, message: m, userId: 'buyer', request: { action: 'select_card', cardId: 'c2' }, now: clock });
  assert.equal(selected.ok, true);
  const clicked = applyRichAction({ db, message: m, userId: 'buyer', request: { action: 'button', cardId: 'c2', actionId: 'copy' }, now: clock });
  assert.equal(clicked.ok, true);
  assert.deepEqual(clicked.result.actionResult, { type: 'copy_text', text: 'Kode-123' });
  assert.equal(publicState(db, m, 'buyer').selectedCardId, 'c2');
  assert.equal(publicState(db, m, 'seller').selectedCardId, null);
  assert.equal(publicState(db, m, 'seller').actionCounts.copy, 1);
});

test('card action rejects unknown IDs and restricts single-use action per member', () => {
  const db = dbFor();
  const m = message('rich_card', { title: 'Konfirmasi', actions: [{ id: 'accept', type: 'reply', text: 'Saya setuju', singleUse: true }] });
  assert.equal(applyRichAction({ db, message: m, userId: 'buyer', request: { action: 'button', actionId: 'fake' }, now: clock }).status, 403);
  assert.equal(applyRichAction({ db, message: m, userId: 'buyer', request: { action: 'button', actionId: 'accept' }, now: clock }).result.replyText, 'Saya setuju');
  assert.equal(applyRichAction({ db, message: m, userId: 'buyer', request: { action: 'button', actionId: 'accept' }, now: clock }).status, 409);
});

test('external card URLs must be HTTPS without embedded credentials', () => {
  assert.equal(safeActionUrl('https://example.com/path'), 'https://example.com/path');
  assert.equal(safeActionUrl('javascript:alert(1)'), null);
  assert.equal(safeActionUrl('http://example.com'), null);
  assert.equal(safeActionUrl('https://user:pass@example.com'), null);
});

test('quiz scores are server-calculated and private to each participant', () => {
  const db = dbFor();
  const m = message('quiz', { title: 'Uji pengetahuan', questions: [
    { prompt: '2 + 2?', options: ['3', '4'], correctIndex: 1 },
    { prompt: 'Ibukota Jepang?', options: ['Tokyo', 'Osaka'], correctIndex: 0 }
  ] });
  const submitted = applyRichAction({ db, message: m, userId: 'buyer', request: { action: 'quiz_submit', answers: [1, 0] }, now: clock });
  assert.equal(submitted.ok, true);
  assert.equal(submitted.result.mySubmission.score, 2);
  assert.equal(publicState(db, m, 'buyer').mySubmission.score, 2);
  assert.equal(publicState(db, m, 'seller').mySubmission, null);
  assert.equal(publicState(db, m, 'seller').participants, 1);
  assert.equal(applyRichAction({ db, message: m, userId: 'buyer', request: { action: 'quiz_submit', answers: [0, 0] }, now: clock }).status, 409);
});

test('shared checklist actions are visible to both users and creator-only controls are enforced', () => {
  const db = dbFor();
  const m = message('checklist', { title: 'Agenda', items: ['Riset', 'Review'] }, 'seller');
  const add = applyRichAction({ db, message: m, userId: 'buyer', request: { action: 'task_add', text: 'Rilis' }, now: clock });
  assert.equal(add.ok, true);
  assert.equal(add.result.total, 3);
  assert.equal(applyRichAction({ db, message: m, userId: 'buyer', request: { action: 'task_toggle', index: 1 }, now: clock }).ok, true);
  assert.equal(publicState(db, m, 'seller').done, 1);
  assert.equal(publicState(db, m, 'buyer').items.length, 3);
  assert.equal(applyRichAction({ db, message: m, userId: 'buyer', request: { action: 'task_delete', index: 0 }, now: clock }).status, 403);
  assert.equal(applyRichAction({ db, message: m, userId: 'seller', request: { action: 'task_close' }, now: clock }).ok, true);
  assert.equal(applyRichAction({ db, message: m, userId: 'buyer', request: { action: 'task_toggle', index: 0 }, now: clock }).status, 409);
});

test('catalog uses server product prices, keeps carts per user, and creates an order', () => {
  const db = dbFor();
  const m = message('product_catalog', { title: 'Katalog', currency: 'IDR', products: [
    { id: 'sku-1', title: 'Buku', price: 15000, currency: 'IDR' }
  ] }, 'seller');
  const added = applyRichAction({ db, message: m, userId: 'buyer', request: { action: 'cart_add', productId: 'sku-1', quantity: 2, price: 1 }, now: clock });
  assert.equal(added.ok, true);
  assert.equal(added.result.cartTotal, 30000);
  assert.deepEqual(publicState(db, m, 'seller').cart, []);
  const placed = applyRichAction({ db, message: m, userId: 'buyer', request: { action: 'order_create' }, now: clock });
  assert.equal(placed.ok, true);
  assert.equal(placed.result.order.total, 30000);
  assert.equal(placed.result.order.sellerId, 'seller');
  assert.equal(publicState(db, m, 'buyer').cart.length, 0);
  const accepted = applyRichAction({ db, message: m, userId: 'seller', request: { action: 'order_status', orderId: placed.result.order.id, status: 'diterima' }, now: clock });
  assert.equal(accepted.ok, true);
  assert.equal(publicState(db, m, 'buyer').orders[0].status, 'diterima');
  assert.equal(applyRichAction({ db, message: m, userId: 'buyer', request: { action: 'order_status', orderId: placed.result.order.id, status: 'dikirim' }, now: clock }).status, 403);
});

test('a seller cannot order their own catalogue and legacy order states enforce roles', () => {
  const db = dbFor();
  const catalog = message('product', { id: 'one', title: 'Satu', price: 100 });
  assert.equal(resolveRichType(catalog), 'product');
  assert.equal(applyRichAction({ db, message: catalog, userId: 'seller', request: { action: 'cart_add', productId: 'one' }, now: clock }).ok, true);
  assert.equal(applyRichAction({ db, message: catalog, userId: 'seller', request: { action: 'order_create' }, now: clock }).status, 403);
  const order = message('order', { title: 'Order', status: 'baru' }, 'buyer');
  assert.equal(applyRichAction({ db, message: order, userId: 'buyer', request: { act: 'status', s: 'diterima' }, now: clock }).status, 403);
  assert.equal(applyRichAction({ db, message: order, userId: 'seller', request: { act: 'status', s: 'diterima' }, now: clock }).ok, true);
});

test('legacy rich JSON payload resolves its nested message type', () => {
  const m = { id: 'legacy', type: 'rich', nativeBody: JSON.stringify({ k: 'quiz', questions: [{ options: ['A', 'B'], correctIndex: 0 }] }), senderId: 'seller' };
  assert.equal(resolveRichType(m), 'quiz');
  const db = dbFor();
  const result = applyRichAction({ db, message: m, userId: 'buyer', request: { action: 'quiz_submit', answers: [0] }, now: clock });
  assert.equal(result.ok, true);
  assert.equal(result.result.mySubmission.score, 1);
});


test('native per-member states do not leak other members quiz answers or catalog carts', () => {
  const db = dbFor();
  const quiz = message('quiz', { questions: [{ prompt: 'A?', options: ['x', 'y'], correctIndex: 1 }] });
  applyRichAction({ db, message: quiz, userId: 'buyer', request: { action: 'quiz_submit', answers: [1] }, now: clock });
  const sellerQuiz = nativeStateForMember(db, quiz, 'seller');
  const buyerQuiz = nativeStateForMember(db, quiz, 'buyer');
  assert.deepEqual(Object.keys(sellerQuiz).sort(), ['participants', 'quizMine']);
  assert.equal(sellerQuiz.quizMine, null);
  assert.equal(buyerQuiz.quizMine.score, 1);
  assert.equal('quizSubmissions' in sellerQuiz, false);

  const catalog = message('product_catalog', { products: [{ id: 'sku', title: 'Item', price: 99 }] });
  applyRichAction({ db, message: catalog, userId: 'buyer', request: { action: 'cart_add', productId: 'sku' }, now: clock });
  const sellerCatalog = nativeStateForMember(db, catalog, 'seller');
  const buyerCatalog = nativeStateForMember(db, catalog, 'buyer');
  assert.equal(sellerCatalog.cartMine.length, 0);
  assert.equal(buyerCatalog.cartMine.length, 1);
  assert.equal('carts' in sellerCatalog, false);
});


test('poll counters merge REST and native mirror votes by member without double counting', () => {
  const db = {
    pollVotes: [
      { messageId: 'poll-x', userId: 'alice', optionIndexes: [0] },
      { messageId: 'poll-x', userId: 'bob', optionIndexes: [1] }
    ],
    nativeRichStates: [{ id: 'poll-x', state: { votes: { alice: [0], carol: [0, 1] } } }]
  };
  const merged = mergedPollVotes(db, 'poll-x');
  assert.equal(merged.size, 3);
  assert.deepEqual([...merged.entries()].sort(), [['alice', [0]], ['bob', [1]], ['carol', [0, 1]]]);
  assert.equal([...merged.values()].filter(x => x.includes(0)).length, 2);
  assert.equal([...merged.values()].filter(x => x.includes(1)).length, 2);
});

test('survey accepts validated private answers and only exposes the submitting member own answers', () => {
  const db = dbFor();
  const m = message('survey', { title: 'Feedback fitur', questions: [
    { id: 'rating', prompt: 'Pilih nilai', type: 'single', required: true, options: ['Bagus', 'Biasa', 'Kurang'] },
    { id: 'note', prompt: 'Catatan', type: 'text' }
  ] });
  const sent = applyRichAction({ db, message: m, userId: 'buyer', request: { action: 'survey_submit', answers: { rating: 'Bagus', note: 'Cepat' } }, now: clock });
  assert.equal(sent.ok, true);
  assert.equal(publicState(db, m, 'buyer').submitted, true);
  assert.deepEqual(publicState(db, m, 'buyer').myAnswers, { rating: 'Bagus', note: 'Cepat' });
  assert.equal(publicState(db, m, 'seller').submitted, false);
  assert.equal(publicState(db, m, 'seller').myAnswers, null);
  assert.equal(applyRichAction({ db, message: m, userId: 'buyer', request: { action: 'survey_submit', answers: { rating: 'not-an-option' } }, now: clock }).status, 409);
});

test('bot feedback is one per member and aggregate does not expose comments', () => {
  const db = dbFor();
  const m = message('bot_feedback', { title: 'Nilai jawaban bot' }, 'bot');
  applyRichAction({ db, message: m, userId: 'buyer', request: { action: 'feedback_submit', score: 5, comment: 'Mantap' }, now: clock });
  applyRichAction({ db, message: m, userId: 'seller', request: { action: 'feedback_submit', score: 3, comment: 'Bisa ditingkatkan' }, now: clock });
  const view = publicState(db, m, 'buyer');
  assert.equal(view.total, 2);
  assert.equal(view.average, 4);
  assert.equal(applyRichAction({ db, message: m, userId: 'buyer', request: { action: 'feedback_submit', score: 1 }, now: clock }).status, 409);
  assert.equal(view.myScore, 5);
  assert.equal(JSON.stringify(view).includes('Mantap'), false);
});

test('reminder acknowledgement and snooze are private per member', () => {
  const db = dbFor();
  const m = message('reminder', { title: 'Kumpulkan tugas' });
  const snooze = applyRichAction({ db, message: m, userId: 'buyer', request: { action: 'reminder_snooze', duration: '15m' }, now: clock });
  assert.equal(snooze.ok, true);
  assert.equal(publicState(db, m, 'buyer').snoozedUntil, '2026-11-25T03:15:00.000Z');
  assert.equal(publicState(db, m, 'seller').snoozedUntil, null);
  applyRichAction({ db, message: m, userId: 'buyer', request: { action: 'reminder_ack' }, now: clock });
  assert.equal(publicState(db, m, 'buyer').acknowledged, true);
  assert.equal(nativeStateForMember(db, m, 'seller').acknowledged, false);
});

test('WhatsApp-style quick buttons and list rows are authorized from declared payloads', () => {
  const db = dbFor();
  const buttons = message('buttons_message', { title: 'Pilih aksi', buttons: [{ id: 'confirm', label: 'Konfirmasi', type: 'reply', text: 'Saya setuju' }] });
  const clicked = applyRichAction({ db, message: buttons, userId: 'buyer', request: { action: 'button', actionId: 'confirm' }, now: clock });
  assert.equal(clicked.ok, true);
  assert.equal(clicked.result.replyText, 'Saya setuju');
  assert.equal(applyRichAction({ db, message: buttons, userId: 'buyer', request: { action: 'button', actionId: 'not_declared' }, now: clock }).status, 403);
  const list = message('list_message', { title: 'Menu', sections: [{ title: 'Bantuan', rows: [{ id: 'docs', title: 'Dokumentasi', description: 'Buka panduan', type: 'callback' }] }] });
  const row = applyRichAction({ db, message: list, userId: 'buyer', request: { action: 'button', actionId: 'docs' }, now: clock });
  assert.equal(row.ok, true);
  assert.equal(row.result.actionResult.type, 'callback');
});


test('new proto-inspired aliases reuse private form, RSVP and carousel action engines', () => {
  const db = dbFor();
  const flow = message('flow_message', { title: 'Flow', fields: [{ id: 'name', label: 'Nama' }] });
  assert.equal(resolveRichType(flow), 'form');
  db.formResponses = [{ id: 'fr_1', messageId: flow.id, userId: 'buyer', answers: { name: 'A' } }];
  assert.equal(nativeStateForMember(db, flow, 'buyer').submittedByMe, true);

  const event = message('event_invitation', { title: 'Meetup', startsAt: '2026-12-01T10:00:00Z' });
  assert.equal(resolveRichType(event), 'event');
  db.eventRsvps = [{ id: 'r_1', messageId: event.id, userId: 'buyer', status: 'going' }];
  assert.deepEqual(nativeStateForMember(db, event, 'buyer').rsvp, { buyer: 'going' });

  const carousel = message('carousel_message', { title: 'Cards', cards: [{ id: 'c1', title: 'A', actions: [{ id: 'pick', type: 'reply', label: 'Pilih', text: 'Dipilih' }] }, { id: 'c2', title: 'B' }] });
  assert.equal(resolveRichType(carousel), 'carousel');
  const action = applyRichAction({ db, message: carousel, userId: 'buyer', request: { action: 'button', actionId: 'pick', cardId: 'c1' }, now: clock });
  assert.equal(action.ok, true);
  assert.equal(action.result.replyText, 'Dipilih');
});


test('study quiz answers are private per member and respect single-submit setting', () => {
  const db = dbFor();
  const m = message('study_quiz', { question: 'Apa ibu kota Jepang?', options: [
    { id: 'tokyo', label: 'Tokyo' }, { id: 'osaka', label: 'Osaka' }
  ], explanation: 'Tokyo adalah ibu kota Jepang.' });
  const result = applyRichAction({ db, message: m, userId: 'buyer', request: { action: 'study_quiz_answer', optionId: 'tokyo' }, now: clock });
  assert.equal(result.ok, true);
  assert.deepEqual(result.result.myResponse.optionIds, ['tokyo']);
  assert.equal(publicState(db, m, 'buyer').answered, true);
  assert.equal(publicState(db, m, 'seller').answered, false);
  assert.equal(publicState(db, m, 'seller').participants, 1);
  assert.equal(applyRichAction({ db, message: m, userId: 'buyer', request: { action: 'study_quiz_answer', optionId: 'osaka' }, now: clock }).status, 409);
  assert.equal(applyRichAction({ db, message: m, userId: 'seller', request: { action: 'study_quiz_answer', optionId: 'not-declared' }, now: clock }).status, 400);
});
