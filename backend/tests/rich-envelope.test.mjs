import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { createRichPresentation, normalizeRichPresentation, rendererFor, presentationForRecipient } = require('../lib/rich-envelope.js');

test('Rich envelope preserves semantic type and selects renderer family', () => {
  const p = createRichPresentation({ type: 'poll', payload: { question: 'Lunch?', options: ['A', 'B'] } });
  assert.equal(p.schema, 'rka.rich.v1');
  assert.equal(p.kind, 'poll');
  assert.equal(p.renderer, 'interactive');
  assert.equal(p.payload.question, 'Lunch?');
});

test('media and location retain their own semantic renderers', () => {
  assert.equal(rendererFor('image'), 'media');
  assert.equal(rendererFor('live_location'), 'location');
  assert.equal(rendererFor('story_reply'), 'story');
});

test('internal control-plane events never become public Rich bubbles', () => {
  for (const type of ['receipt', 'key_distribution', 'sync_cursor', 'call_event', 'protocol_control']) {
    assert.equal(createRichPresentation({ type }), null);
  }
});

test('legacy message records can be normalized without rewriting type', () => {
  const m = { type: 'channel_post', text: 'Hello', payload: { title: 'Notice' } };
  const p = normalizeRichPresentation(m);
  assert.equal(p.kind, 'channel_post');
  assert.equal(p.renderer, 'community');
  assert.equal(m.type, 'channel_post');
});


test('legacy generic rich payload resolves its original Proto semantic type', () => {
  const legacy = { type: 'rich', messageType: 'rich', payload: { _rkaType: 'product_catalog', title: 'Catalog' }, text: '' };
  const p = normalizeRichPresentation(legacy);
  assert.equal(p.schema, 'rka.rich.v1');
  assert.equal(p.kind, 'product_catalog');
  assert.equal(p.renderer, 'interactive');
  assert.equal(legacy.type, 'rich', 'wire type remains unchanged for compatibility');
});

test('all representative public Proto families receive one shared Rich contract', () => {
  const examples = [
    ['text', 'text-card'], ['image', 'media'], ['poll', 'interactive'],
    ['live_location', 'location'], ['story_reply', 'story'],
    ['channel_post', 'community'], ['generic_extension', 'structured']
  ];
  for (const [type, expectedRenderer] of examples) {
    const p = createRichPresentation({ type, text: 'example', payload: { sample: true } });
    assert.equal(p.schema, 'rka.rich.v1');
    assert.equal(p.kind, type);
    assert.equal(p.renderer, expectedRenderer);
  }
});


test('every public sendable registry type can be wrapped without losing its semantic kind', () => {
  const registry = require('../public/developers/message-schema.json');
  const publicTypes = registry.types.filter((entry) => entry.status === 'sendable');
  assert.equal(publicTypes.length, require('../lib/message-types.js').SENDABLE_TYPES.size);
  for (const entry of publicTypes) {
    const p = createRichPresentation({ type: entry.type, text: 'payload' });
    assert.ok(p, `${entry.type} should receive a Rich envelope`);
    assert.equal(p.schema, 'rka.rich.v1');
    assert.equal(p.kind, entry.type);
    assert.equal(p.contract, 'rka.universal-message-card.v1');
    assert.equal(p.layout, 'message-card');
  }
});


test('ordinary text automatically receives the universal Rich message-card contract', () => {
  const p = createRichPresentation({ type: 'text', text: 'Halo **RKA**' });
  assert.equal(p.kind, 'text');
  assert.equal(p.renderer, 'text-card');
  assert.equal(p.contract, 'rka.universal-message-card.v1');
  assert.equal(p.layout, 'message-card');
  assert.equal(p.version, 2);
  assert.equal(p.content.text, 'Halo **RKA**');
  assert.equal(p.content.format, 'rich-inline-v1');
});

test('legacy rich presentation records are upgraded without changing semantic type', () => {
  const p = normalizeRichPresentation({ type: 'text', text: 'hello', presentation: { schema: 'rka.rich.v1', version: 1, kind: 'text', renderer: 'text-card', text: 'hello', payload: {} } });
  assert.equal(p.layout, 'message-card');
  assert.equal(p.contract, 'rka.universal-message-card.v1');
  assert.equal(p.content.text, 'hello');
});


test('view-once text is stripped from Rich metadata for other recipients', () => {
  const message = { id: 'm1', senderId: 'sender', type: 'text', text: 'secret phrase', viewOnceText: true, presentation: createRichPresentation({ type: 'text', text: 'secret phrase' }) };
  const recipient = presentationForRecipient(message, 'recipient');
  assert.equal(recipient.text, '');
  assert.equal(recipient.content.text, '');
  assert.deepEqual(recipient.payload, {});
  assert.equal(presentationForRecipient(message, 'sender').text, 'secret phrase');
});

test('encrypted messages never receive a plaintext Rich presentation', () => {
  const encrypted = { id: 'enc1', senderId: 'sender', type: 'text', encryption: { alg: 'opaque' }, text: '', presentation: createRichPresentation({ type: 'text', text: 'must not appear' }) };
  assert.equal(presentationForRecipient(encrypted, 'recipient'), null);
});


test('legacy encrypted flag also suppresses Rich presentation', () => {
  const encrypted = { id: 'enc2', senderId: 'sender', type: 'text', encrypted: true, text: '', presentation: createRichPresentation({ type: 'text', text: 'must stay hidden' }) };
  assert.equal(presentationForRecipient(encrypted, 'recipient'), null);
});


test('new public types receive their intended renderers', () => {
  assert.equal(createRichPresentation({ type: 'html_app', payload: { title: 'Game', html: '<p>Hi</p>' } }).renderer, 'sandbox');
  assert.equal(createRichPresentation({ type: 'template', payload: { title: 'Info', actions: [] } }).renderer, 'interactive');
  assert.equal(createRichPresentation({ type: 'document_with_caption', payload: { fileName: 'a.pdf' } }).renderer, 'media');
});

test('additional proto-inspired message families use the right renderer families', () => {
  const types = require('../lib/rich-envelope');
  assert.equal(types.rendererFor('voice_note'), 'media');
  assert.equal(types.rendererFor('lottie_sticker'), 'media');
  assert.equal(types.rendererFor('location_card'), 'location');
  assert.equal(types.rendererFor('media_gallery'), 'structured');
  assert.equal(types.rendererFor('rich_document'), 'structured');
  assert.equal(types.rendererFor('ai_rich_response'), 'interactive');
  assert.equal(types.rendererFor('carousel_message'), 'interactive');
  assert.equal(types.rendererFor('flow_message'), 'interactive');
  assert.equal(types.rendererFor('event_invitation'), 'interactive');
  assert.equal(types.rendererFor('game_card'), 'sandbox');
  assert.equal(types.rendererFor('route_card'), 'location');
  assert.equal(types.rendererFor('sticker_pack_message'), 'structured');
});


test('AI rich blocks are assigned their dedicated presentation families', () => {
  const cases = { ai_rich_map: 'location', study_quiz: 'interactive', ai_rich_table: 'structured', ai_rich_code: 'structured', ai_rich_latex: 'structured', ai_image_grid: 'structured', ai_inline_image: 'structured', ai_dynamic_chart: 'structured' };
  for (const [type, renderer] of Object.entries(cases)) {
    const value = createRichPresentation({ type, payload: { title: 'Test' } });
    assert.equal(value.kind, type);
    assert.equal(value.renderer, renderer);
  }
});
