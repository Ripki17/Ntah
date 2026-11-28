import test from 'node:test';
import assert from 'node:assert/strict';
import types from '../lib/message-types.js';

test('RKA message envelope accepts supported text', () => {
  assert.equal(types.validateMessageEnvelope({ type: 'text', text: 'hello' }).ok, true);
});

test('RKA message envelope rejects empty text and unknown types', () => {
  assert.equal(types.validateMessageEnvelope({ type: 'text', text: ' ' }).ok, false);
  assert.equal(types.validateMessageEnvelope({ type: 'made_up', text: 'hello' }).ok, false);
});

test('structured poll requires a question and 2–12 options', () => {
  assert.equal(types.validateMessageEnvelope({ type: 'poll', payload: { question: 'A?', options: ['Ya', 'Tidak'] } }).ok, true);
  assert.equal(types.validateMessageEnvelope({ type: 'poll', payload: { question: 'A?', options: ['Ya'] } }).ok, false);
});

test('structured message families are accepted with JSON payloads', () => {
  for (const type of ['contact','contacts','event','interactive','rich_response','rich_card','carousel','code_block','table','map','latex','quiz','task','reminder','checklist','form','survey']) {
    const payload = ['carousel','interactive','rich_response'].includes(type) ? { cards: [{ id: 'a', title: 'A' }] } : type === 'contacts' ? { contacts: [{ displayName: 'A', phone: '+620000' }] } : type === 'contact' ? { displayName: 'A', phone: '+620000' } : type === 'event' ? { title: 'Contoh acara' } : type === 'survey' ? { title: 'Contoh survei', questions: [{ id: 'q1', prompt: 'Pertanyaan?', type: 'text' }] } : type === 'form' ? { title: 'Contoh formulir', fields: [{ id: 'nama', label: 'Nama', type: 'text' }] } : type === 'code_block' ? { code: 'print(1)' } : type === 'quiz' ? { title: 'Contoh', questions: [{ prompt: '2+2?', options: ['3','4'], correctIndex: 1 }] } : ['task','checklist'].includes(type) ? { title: 'Contoh', items: ['Satu'] } : { title: 'Contoh', text: 'Isi' };
    assert.equal(types.validateMessageEnvelope({ type, payload }).ok, true, type);
  }
});

test('structured payloads are bounded and location coordinates validated', () => {
  assert.equal(types.validateMessageEnvelope({ type: 'rich_card', payload: { text: 'x'.repeat(70000) } }).ok, false);
  assert.equal(types.validateMessageEnvelope({ type: 'location', payload: { latitude: 91, longitude: 0 } }).ok, false);
  assert.equal(types.validateMessageEnvelope({ type: 'location', payload: { latitude: -6.2, longitude: 106.8 } }).ok, true);
});

test('media types require media_id', () => {
  assert.equal(types.validateMessageEnvelope({ type: 'image' }).ok, false);
  assert.equal(types.validateMessageEnvelope({ type: 'image', media_id: 'med_123' }).ok, true);
});

test('expanded schema catalog includes protocol families and accurate capability states', () => {
  const schema = types.publicMessageSchema();
  const rows = new Map(schema.types.map(x => [x.type, x]));
  for (const name of ['live_location','contacts','poll_update','button_reply','list_reply','template','product_catalog','order','payment_request','event','album','rich_response','carousel','bot_progress','history_sync','encrypted_payload','message_edit','thread_info','link_preview','quiz','task','story','channel_post','community_event','bot_inline_query','history_sync_chunk','call_offer','presence','form','invoice','generic_extension']) assert.equal(rows.has(name), true, name);
  assert.equal(schema.schema_version, 'rka.chat.v2');
  assert.ok(schema.types.length >= 130);
  assert.equal(rows.get('poll').status, 'sendable');
  assert.equal(rows.get('encrypted_payload').status, 'internal');
  assert.equal(rows.get('payment_request').status, 'sendable');
  assert.equal(rows.get('reaction').status, 'action_sendable');
  assert.equal(rows.get('poll_update').status, 'action_sendable');
  assert.equal(rows.get('live_location').status, 'specialized_sendable');
  assert.equal(rows.get('story').status, 'specialized_sendable');
  assert.equal(rows.get('payment_status').status, 'server_only');
  assert.equal(rows.get('newsletter_admin_invite').status, 'sendable');
  assert.equal(rows.get('story_reaction').status, 'action_sendable');
  assert.equal(rows.get('story_reaction').botApiSupported, false);
  assert.equal(rows.get('ephemeral_setting').status, 'specialized_sendable');
  assert.equal(rows.get('group_description').status, 'specialized_sendable');
  assert.equal(rows.get('membership_request').status, 'specialized_sendable');
  assert.equal(rows.get('membership_request').botApiSupported, false);
  for (const type of ['pin_event','star_event','story_view','channel_admin_event','group_event','membership_decision']) assert.equal(rows.get(type).status, 'server_only', type);
});

test('protocol-only and not-yet-implemented types remain unavailable', () => {
  for (const type of ['live_location','poll_update','device_sync','encrypted_payload','call_offer','presence']) assert.equal(types.validateMessageEnvelope({ type, payload: {} }).ok, false, type);
  assert.equal(types.validateMessageEnvelope({ type: 'payment_request', payload: { provider: 'pay.example', reference: 'inv_1', amount_minor: '10000', currency: 'IDR', description: 'Invoice' } }).ok, true);
  assert.equal(types.validateMessageEnvelope({ type: 'newsletter_admin_invite', payload: { channelId: 'c1', channelName: 'News', inviterName: 'Admin', expiresAt: '2027-01-01T00:00:00Z' } }).ok, true);
});


test('interactive contact, event and form envelopes validate required structures', () => {
  assert.equal(types.validateMessageEnvelope({ type: 'contact', payload: { displayName: 'A', phone: '+620000' } }).ok, true);
  assert.equal(types.validateMessageEnvelope({ type: 'contact', payload: { displayName: 'A' } }).ok, false);
  assert.equal(types.validateMessageEnvelope({ type: 'event', payload: { title: 'Meetup', startsAt: '2026-12-01T10:00:00Z' } }).ok, true);
  assert.equal(types.validateMessageEnvelope({ type: 'event', payload: { title: 'Meetup', startsAt: 'not-a-date' } }).ok, false);
  assert.equal(types.validateMessageEnvelope({ type: 'form', payload: { title: 'Signup', fields: [{ id: 'email', label: 'Email', type: 'email', required: true }] } }).ok, true);
  assert.equal(types.validateMessageEnvelope({ type: 'form', payload: { title: 'Signup', fields: [] } }).ok, false);
});


test('legacy rich poll/event/form payloads are validated as interactive message families', () => {
  assert.equal(types.validateMessageEnvelope({ type: 'rich', payload: { k: 'poll', q: 'Pilih?', opts: ['A', 'B'] } }).ok, true);
  assert.equal(types.validateMessageEnvelope({ type: 'rich', payload: { k: 'poll', q: 'Pilih?', opts: ['A'] } }).ok, false);
  assert.equal(types.validateMessageEnvelope({ type: 'rich', payload: { k: 'event', title: 'Pertemuan' } }).ok, true);
  assert.equal(types.validateMessageEnvelope({ type: 'rich', payload: { k: 'form', title: 'Daftar', fields: [{ id: 'name', label: 'Nama' }] } }).ok, true);
});


test('legacy rich envelopes validate their nested interactive types', () => {
  const samples = [
    { k: 'survey', title: 'Survei', questions: [{ id: 'q1', prompt: 'Apa?', type: 'text' }] },
    { k: 'reminder', title: 'Pengingat', dueAt: '2026-12-01T09:00:00Z' },
    { k: 'bot_feedback', title: 'Nilai jawaban' },
    { k: 'rich_card', title: 'Info', actions: [{ id: 'reply', type: 'reply', label: 'Balas', text: 'Siap' }] },
    { k: 'carousel', title: 'Pilihan', cards: [{ id: 'a', title: 'A', actions: [{ id: 'go', type: 'reply', text: 'Pilih A' }] }] },
    { k: 'checklist', title: 'Agenda', items: ['Satu'] },
    { k: 'product_catalog', title: 'Katalog', products: [{ id: 'sku1', title: 'Produk', price: 1000 }] }
  ];
  for (const payload of samples) assert.equal(types.validateMessageEnvelope({ type: 'rich', text: JSON.stringify(payload), payload }).ok, true, payload.k);
});


test('structured map, table, link preview, and rich-text payloads are bounded and safe', () => {
  assert.equal(types.validateMessageEnvelope({ type: 'map', payload: { latitude: -6.2, longitude: 106.8 } }).ok, true);
  assert.equal(types.validateMessageEnvelope({ type: 'map', payload: { latitude: 91, longitude: 0 } }).ok, false);
  assert.equal(types.validateMessageEnvelope({ type: 'map', payload: { address: 'Bekasi' } }).ok, true);
  assert.equal(types.validateMessageEnvelope({ type: 'table', payload: { columns: ['A'], rows: [['x']] } }).ok, true);
  assert.equal(types.validateMessageEnvelope({ type: 'table', payload: { rows: Array.from({ length: 31 }, () => ['x']) } }).ok, false);
  assert.equal(types.validateMessageEnvelope({ type: 'link_preview', payload: { url: 'https://example.com' } }).ok, true);
  assert.equal(types.validateMessageEnvelope({ type: 'link_preview', payload: { url: 'javascript:alert(1)' } }).ok, false);
  assert.equal(types.validateMessageEnvelope({ type: 'rich_text', payload: { segments: [{ text: 'Halo', style: 'bold' }] } }).ok, true);
  assert.equal(types.validateMessageEnvelope({ type: 'rich_text', payload: { segments: 'not-array' } }).ok, false);
});

test('private form responses cannot be broadcast as public messages', () => {
  assert.equal(types.validateMessageEnvelope({ type: 'form_response', payload: { answers: { email: 'private@example.com' } } }).ok, false);
  assert.equal(types.validateMessageEnvelope({ type: 'rich', payload: { k: 'form_response', answers: { email: 'private@example.com' } } }).ok, false);
  const row = types.publicMessageSchema().types.find(x => x.type === 'form_response');
  assert.equal(row.status, 'server_only');
});


test('offline HTML mini-app, interactive template, and document-caption are sendable', () => {
  const template = { title: 'Game invite', body: 'Mainkan bersama', actions: [{ id: 'play', label: 'Mulai', type: 'reply' }] };
  assert.equal(types.validateMessageEnvelope({ type: 'template', payload: template }).ok, true);
  assert.equal(types.validateMessageEnvelope({ type: 'template', payload: { title: 'Link', actions: [{ id: 'open', label: 'Buka', type: 'url', url: 'javascript:alert(1)' }] } }).ok, false);
  assert.equal(types.validateMessageEnvelope({ type: 'document_with_caption', media_id: 'med_doc_123', payload: { caption: 'Dokumen contoh', fileName: 'catatan.pdf' } }).ok, true);
  assert.equal(types.validateMessageEnvelope({ type: 'html_app', payload: { title: 'Pong', html: '<html><body><button>Start</button></body></html>' } }).ok, true);
  const rows = new Map(types.publicMessageSchema().types.map(row => [row.type, row]));
  for (const type of ['html_app', 'template', 'document_with_caption']) assert.equal(rows.get(type).status, 'sendable', type);
});

test('WhatsApp-proto-inspired media and rich-content families are publicly sendable', () => {
  const fixtures = [
    ['voice_note', { media_id: 'med_voice_1', payload: { durationSeconds: 18, waveform: [2, 12, 44, 70, 31], transcript: 'Halo' } }],
    ['audio_stream', { media_id: 'med_stream_1', payload: { codec: 'opus', bitrate: 64000, sampleRate: 48000 } }],
    ['lottie_sticker', { media_id: 'med_lottie_1', payload: { format: 'tgs', width: 512, height: 512 } }],
    ['media_gallery', { payload: { title: 'Trip', items: [{ mediaId: 'med_1', type: 'image' }, { mediaId: 'med_2', type: 'video' }] } }],
    ['location_card', { payload: { title: 'Lokasi meetup', address: 'Bekasi' } }],
    ['rich_document', { payload: { title: 'Panduan', blocks: [{ type: 'heading', text: 'Mulai' }, { type: 'text', text: 'Halo' }, { type: 'list', items: ['Satu', 'Dua'] }] } }],
    ['ai_rich_response', { payload: { title: 'Jawaban AI', items: [{ type: 'heading', text: 'Ringkasan' }, { type: 'text', text: 'Isi' }, { type: 'code', code: 'console.log(1)' }] } }],
    ['template_response', { payload: { messageId: 'msg_1', buttonId: 'yes', label: 'Ya' } }],
    ['carousel_response', { payload: { messageId: 'msg_2', cardId: 'card_a', actionId: 'open' } }]
  ];
  for (const [type, fields] of fixtures) assert.equal(types.validateMessageEnvelope({ type, ...fields }).ok, true, type);
  const rows = new Map(types.publicMessageSchema().types.map(row => [row.type, row]));
  for (const type of fixtures.map(([name]) => name)) assert.equal(rows.get(type).status, 'sendable', type);
  assert.equal(rows.get('lottie_sticker').status, 'sendable');
  assert.equal(rows.get('audio_stream').status, 'sendable');
});

test('new rich media families reject unsafe or malformed payloads', () => {
  assert.equal(types.validateMessageEnvelope({ type: 'voice_note', media_id: 'med_1', payload: { waveform: [101] } }).ok, false);
  assert.equal(types.validateMessageEnvelope({ type: 'lottie_sticker', media_id: 'med_1', payload: { format: 'exe' } }).ok, false);
  assert.equal(types.validateMessageEnvelope({ type: 'media_gallery', payload: { items: [{ mediaId: 'a' }, { mediaId: 'a' }] } }).ok, false);
  assert.equal(types.validateMessageEnvelope({ type: 'location_card', payload: { title: 'Invalid', latitude: 91, longitude: 0 } }).ok, false);
  assert.equal(types.validateMessageEnvelope({ type: 'rich_document', payload: { title: 'Bad', blocks: [{ type: 'iframe', text: 'x' }] } }).ok, false);
  assert.equal(types.validateMessageEnvelope({ type: 'ai_rich_response', payload: { items: [{ type: 'image', url: 'javascript:alert(1)' }] } }).ok, false);
  assert.equal(types.validateMessageEnvelope({ type: 'template_response', payload: { messageId: 'x' } }).ok, false);
});

test('additional WhatsApp-proto-inspired RKA content families are publicly sendable', () => {
  const fixtures = [
    ['carousel_message', { title: 'Pilihan', cards: [
      { id: 'one', title: 'Satu', description: 'Kartu satu', actions: [{ id: 'choose_one', label: 'Pilih', type: 'reply', text: 'Satu' }] },
      { id: 'two', title: 'Dua', description: 'Kartu dua' }
    ] }],
    ['flow_message', { title: 'Pendaftaran', fields: [
      { id: 'nama', label: 'Nama', type: 'text', required: true },
      { id: 'fitur', label: 'Fitur', type: 'multiple', options: ['Bot', 'AI'], required: true },
      { id: 'setuju', label: 'Setuju', type: 'boolean', required: true }
    ], submitLabel: 'Kirim' }],
    ['contact_bundle', { contacts: [{ name: 'Kontak Satu', phone: '+628123456789' }, { name: 'Kontak Dua', phone: '+628123456780' }] }],
    ['game_card', { title: 'Puzzle', category: 'puzzle', html: '<!doctype html><html><body><button>Mulai</button></body></html>' }],
    ['poll_snapshot', { question: 'Pilih?', totalVotes: 4, options: [{ text: 'A', votes: 3 }, { text: 'B', votes: 1 }] }],
    ['sticker_pack_message', { title: 'Paket RKA', items: [{ mediaId: 'med_sticker_1', name: 'stiker.webp' }] }],
    ['event_invitation', { title: 'Meetup', startsAt: '2026-12-01T10:00:00Z', endsAt: '2026-12-01T11:00:00Z', location: 'Bekasi' }],
    ['route_card', { title: 'Rute acara', travelMode: 'driving', stops: [{ label: 'Stasiun A' }, { latitude: -6.2, longitude: 106.8, label: 'Lokasi B' }] }]
  ];
  for (const [type, payload] of fixtures) {
    const checked = types.validateMessageEnvelope({ type, payload });
    assert.equal(checked.ok, true, `${type}: ${checked.error || ''}`);
  }
  const rows = new Map(types.publicMessageSchema().types.map(row => [row.type, row]));
  for (const [type] of fixtures) assert.equal(rows.get(type).status, 'sendable', type);
});

test('additional rich content rejects invalid fields, unsafe HTML game categories and route coordinates', () => {
  assert.equal(types.validateMessageEnvelope({ type: 'carousel_message', payload: { title: 'Bad', cards: [{ id: 'a', title: 'A' }] } }).ok, false);
  assert.equal(types.validateMessageEnvelope({ type: 'flow_message', payload: { title: 'Bad', fields: [{ id: 'x', label: 'X', type: 'upload' }] } }).ok, false);
  assert.equal(types.validateMessageEnvelope({ type: 'contact_bundle', payload: { contacts: [{ name: 'A', phone: '123' }] } }).ok, false);
  assert.equal(types.validateMessageEnvelope({ type: 'game_card', payload: { title: 'Bet', category: 'gambling', html: '<p>x</p>' } }).ok, false);
  assert.equal(types.validateMessageEnvelope({ type: 'poll_snapshot', payload: { question: 'A?', totalVotes: 1, options: [{ text: 'A', votes: 2 }, { text: 'B', votes: 0 }] } }).ok, false);
  assert.equal(types.validateMessageEnvelope({ type: 'sticker_pack_message', payload: { title: 'Paket', items: [{ mediaId: 'same' }, { mediaId: 'same' }] } }).ok, false);
  assert.equal(types.validateMessageEnvelope({ type: 'event_invitation', payload: { title: 'Event', startsAt: '2026-12-01', endsAt: '2026-11-30' } }).ok, false);
  assert.equal(types.validateMessageEnvelope({ type: 'route_card', payload: { title: 'Rute', stops: [{ latitude: 100, longitude: 0 }, { label: 'B' }] } }).ok, false);
});


test('additional WAProto-inspired motion, annotation, question, status, and poll proposal types are sendable', () => {
  const fixtures = [
    ['motion_photo', { stillMediaId: 'med_still_1', motionMediaId: 'med_motion_1', durationSeconds: 3.2, presentationOffsetMs: 800, caption: 'Momen' }],
    ['sticker_annotation', { targetMediaId: 'med_base_1', annotations: [
      { kind: 'text', text: 'Halo', x: 20, y: 24, width: 24, height: 12 },
      { kind: 'emoji', emoji: '✨', x: 72, y: 40 },
      { kind: 'sticker', stickerMediaId: 'med_sticker_2', x: 48, y: 72 }
    ] }],
    ['question_response_message', { questionMessageId: 'msg_question_1', text: 'Jawabanku', optionId: 'opt_a' }],
    ['status_question_answer_message', { statusMessageId: 'msg_status_1', text: 'Jawaban status' }],
    ['status_quoted_message', { originalStatusId: 'status_1', text: 'Ikut menjawab', kind: 'question_answer', thumbnailMediaId: 'med_thumb_1' }],
    ['poll_add_option_message', { pollMessageId: 'msg_poll_1', optionText: 'Opsi baru', note: 'Usulan tambahan' }]
  ];
  for (const [type, payload] of fixtures) assert.equal(types.validateMessageEnvelope({ type, payload }).ok, true, type);
  const rows = new Map(types.publicMessageSchema().types.map(row => [row.type, row]));
  for (const [type] of fixtures) assert.equal(rows.get(type).status, 'sendable', type);
  assert.equal(types.SENDABLE_TYPES.size, 168);
  assert.equal(rows.size, 220);
});

test('new motion and linked-message types reject invalid media, annotation positions, and missing parents', () => {
  assert.equal(types.validateMessageEnvelope({ type: 'motion_photo', payload: { stillMediaId: 'same', motionMediaId: 'same' } }).ok, false);
  assert.equal(types.validateMessageEnvelope({ type: 'motion_photo', payload: { stillMediaId: 'a', motionMediaId: 'b', durationSeconds: 99 } }).ok, false);
  assert.equal(types.validateMessageEnvelope({ type: 'sticker_annotation', payload: { targetMediaId: 'm1', annotations: [{ kind: 'text', text: 'x', x: 120, y: 2 }] } }).ok, false);
  assert.equal(types.validateMessageEnvelope({ type: 'sticker_annotation', payload: { targetMediaId: 'm1', annotations: [{ kind: 'sticker', x: 2, y: 3 }] } }).ok, false);
  assert.equal(types.validateMessageEnvelope({ type: 'question_response_message', payload: { text: 'Ya' } }).ok, false);
  assert.equal(types.validateMessageEnvelope({ type: 'status_question_answer_message', payload: { statusMessageId: 's1', text: '' } }).ok, false);
  assert.equal(types.validateMessageEnvelope({ type: 'status_quoted_message', payload: { originalStatusId: 's1', text: 'x', kind: 'payment' } }).ok, false);
  assert.equal(types.validateMessageEnvelope({ type: 'poll_add_option_message', payload: { pollMessageId: 'p1', optionText: 'x'.repeat(121) } }).ok, false);
});


test('AI proto-inspired message families require bounded and safe payloads', () => {
  const good = [
    ['ai_prompt_suggestions', { title: 'Ide', suggestions: [{ promptId: 'p1', prompt: 'Jelaskan topik ini' }] }],
    ['ai_sources_card', { sources: [{ title: 'Dokumentasi', url: 'https://example.com/docs', provider: 'web' }] }],
    ['ai_media_collection', { items: [{ mediaId: 'med_1', type: 'image' }, { mediaId: 'med_2', type: 'video' }] }],
    ['ai_reel_collection', { reels: [{ title: 'Demo', creator: 'RKA', mediaId: 'med_video_1' }] }],
    ['ai_artifact_card', { title: 'Kode contoh', artifactType: 'code', content: 'console.log(1)' }],
    ['ai_progress_plan', { description: 'Menyusun jawaban', steps: [{ title: 'Meninjau sumber', status: 'finished' }, { title: 'Merangkum', status: 'executing' }] }],
    ['ai_feedback_message', { targetMessageId: 'msg_ai_1', rating: 'positive', reasons: ['helpful'] }],
    ['event_response', { eventMessageId: 'event_1', response: 'going', extraGuestCount: 1 }]
  ];
  for (const [type, payload] of good) assert.equal(types.validateMessageEnvelope({ type, payload }).ok, true, type);
  assert.equal(types.validateMessageEnvelope({ type: 'ai_sources_card', payload: { sources: [{ title: 'Bad', url: 'http://example.com' }] } }).ok, false);
  assert.equal(types.validateMessageEnvelope({ type: 'ai_prompt_suggestions', payload: { suggestions: [{ promptId: 'x', prompt: 'a' }, { promptId: 'x', prompt: 'b' }] } }).ok, false);
  assert.equal(types.validateMessageEnvelope({ type: 'ai_progress_plan', payload: { description: 'x', steps: [{ title: 'step', status: 'unknown' }] } }).ok, false);
  assert.equal(types.validateMessageEnvelope({ type: 'event_response', payload: { eventMessageId: 'e', response: 'maybe', extraGuestCount: 99 } }).ok, false);
  const rows = new Map(types.publicMessageSchema().types.map(row => [row.type, row]));
  for (const [type] of good) assert.equal(rows.get(type)?.status, 'sendable', type);
});


test('AI rich blocks and study quiz validate safe payload contracts', () => {
  const good = [
    ['ai_rich_map', { title: 'Rencana', centerLatitude: -6.2, centerLongitude: 106.8, annotations: [{ latitude: -6.21, longitude: 106.81, title: 'Titik A', body: 'Mulai' }] }],
    ['ai_rich_table', { title: 'Ringkasan', rows: [{ items: ['Nama', 'Nilai'], isHeading: true }, { items: ['A', '10'] }] }],
    ['ai_rich_code', { codeLanguage: 'javascript', codeBlocks: [{ codeContent: 'const answer = 42;', highlightType: 'keyword' }] }],
    ['ai_rich_latex', { text: 'Persamaan', expressions: [{ latexExpression: 'x^2 + y^2 = z^2' }] }],
    ['ai_image_grid', { title: 'Galeri', items: [{ mediaId: 'media_a', alt: 'A' }, { mediaId: 'media_b', caption: 'B' }] }],
    ['ai_inline_image', { mediaId: 'media_c', alignment: 'center', alt: 'Ilustrasi', tapLinkUrl: 'https://example.com/image' }],
    ['ai_dynamic_chart', { title: 'Statistik', chartType: 'bar', labels: ['Jan', 'Feb'], series: [{ name: 'Aktif', values: [12, 18] }] }],
    ['study_quiz', { question: 'Ibu kota Jepang?', options: [{ id: 'tokyo', label: 'Tokyo' }, { id: 'osaka', label: 'Osaka' }], answerMode: 'single', explanation: 'Tokyo adalah ibu kota Jepang.' }]
  ];
  for (const [type, payload] of good) assert.equal(types.validateMessageEnvelope({ type, payload }).ok, true, type);
  assert.equal(types.validateMessageEnvelope({ type: 'ai_rich_map', payload: { centerLatitude: 91, centerLongitude: 0 } }).ok, false);
  assert.equal(types.validateMessageEnvelope({ type: 'ai_rich_code', payload: { codeLanguage: 'js', codeBlocks: [{ codeContent: 'x', highlightType: 'remote-exec' }] } }).ok, false);
  assert.equal(types.validateMessageEnvelope({ type: 'ai_rich_latex', payload: { expressions: [{ latexExpression: '\\input{secret}' }] } }).ok, false);
  assert.equal(types.validateMessageEnvelope({ type: 'ai_image_grid', payload: { items: [{ mediaId: 'same' }, { mediaId: 'same' }] } }).ok, false);
  assert.equal(types.validateMessageEnvelope({ type: 'ai_inline_image', payload: { mediaId: 'm1', alignment: 'absolute' } }).ok, false);
  assert.equal(types.validateMessageEnvelope({ type: 'ai_dynamic_chart', payload: { chartType: 'bar', labels: ['A'], series: [{ name: 'S', values: [Infinity] }] } }).ok, false);
  assert.equal(types.validateMessageEnvelope({ type: 'study_quiz', payload: { question: 'Pilih?', options: [{ id: 'a', label: 'A' }] } }).ok, false);
  const rows = new Map(types.publicMessageSchema().types.map(row => [row.type, row]));
  for (const [type] of good) assert.equal(rows.get(type)?.status, 'sendable', type);
  assert.equal(types.SENDABLE_TYPES.size, 168);
  assert.equal(rows.size, 220);
});


test('v3.9.1 WAProto-inspired message families validate consent and informational boundaries', () => {
  const good = [
    ['spoiler_message', { title: 'Rahasia', preview: 'Ketuk untuk membuka', content: 'Isi tersembunyi' }],
    ['request_phone_number_message', { title: 'Nomor kontak', purpose: 'Koordinasi', optional: true }],
    ['request_location_message', { title: 'Lokasi', purpose: 'Tempat bertemu', expiresInSeconds: 300 }],
    ['newsletter_follower_invite_message', { channelId: 'channel_rka', channelName: 'Update RKA', joinUrl: 'https://example.com/channel' }],
    ['payment_reminder_message', { title: 'Pengingat', description: 'Informasi tagihan', amount: 15000, currency: 'IDR', dueAt: '2026-12-01T00:00:00.000Z' }],
    ['split_payment_summary_message', { title: 'Patungan', totalAmount: 30000, currency: 'IDR', participants: [{ name: 'A', amount: 15000 }, { name: 'B', amount: 15000 }] }]
  ];
  for (const [type, payload] of good) assert.equal(types.validateMessageEnvelope({ type, payload }).ok, true, type);
  assert.equal(types.validateMessageEnvelope({ type: 'spoiler_message', payload: { content: ' ' } }).ok, false);
  assert.equal(types.validateMessageEnvelope({ type: 'request_phone_number_message', payload: { optional: 'yes' } }).ok, false);
  assert.equal(types.validateMessageEnvelope({ type: 'request_location_message', payload: { expiresInSeconds: 5 } }).ok, false);
  assert.equal(types.validateMessageEnvelope({ type: 'newsletter_follower_invite_message', payload: { channelName: 'RKA', joinUrl: 'javascript:alert(1)' } }).ok, false);
  assert.equal(types.validateMessageEnvelope({ type: 'payment_reminder_message', payload: { title: 'Tagihan', description: 'Info', amount: -1, currency: 'IDR' } }).ok, false);
  assert.equal(types.validateMessageEnvelope({ type: 'split_payment_summary_message', payload: { title: 'Patungan', totalAmount: 10, participants: [] } }).ok, false);
  const rows = new Map(types.publicMessageSchema().types.map(row => [row.type, row]));
  for (const [type] of good) assert.equal(rows.get(type)?.status, 'sendable', type);
  assert.equal(types.SENDABLE_TYPES.size, 168);
  assert.equal(rows.size, 220);
});


test('v3.9.2 WAProto-inspired call/status/media cards and developer extensions validate bounded payloads', () => {
  const good = [
    ['call_log_message', { isVideo: true, outcome: 'connected', callType: 'regular', durationSeconds: 85, participants: [{ name: 'RKA', outcome: 'connected' }] }],
    ['status_add_yours_message', { title: 'Add Yours', prompt: 'Bagikan hasil karyamu', hashtag: '#RKA', replyLabel: 'Tambahkan milikmu' }],
    ['status_notification_message', { notificationType: 'status_reshare', originalStatusId: 'status_1', responseMessageId: 'reply_1', actorName: 'RKA' }],
    ['status_sticker_interaction_message', { statusMessageId: 'status_1', stickerKey: 'sticker_1', interactionType: 'reaction', actorName: 'RKA' }],
    ['request_location_update_message', { updateType: 'cancel', requestMessageId: 'loc_req_1', reason: 'Sudah bertemu' }],
    ['media_annotation_card', { targetMediaId: 'media_1', caption: 'Catatan', annotations: [{ kind: 'text', text: 'Lihat sini', x: 20, y: 30 }, { kind: 'emoji', emoji: '✨', x: 70, y: 20 }] }],
    ['video_end_card', { username: 'rkadesign', caption: 'Terima kasih sudah menonton', thumbnailMediaId: 'thumb_1', profilePictureMediaId: 'avatar_1', profileUrl: 'https://example.com/profile' }],
    ['generic_extension', { namespace: 'id.rkadesign.bot', schemaVersion: '1.0.0', title: 'Status build', components: [{ kind: 'badge', text: 'Sukses' }, { kind: 'key_value', label: 'Build', value: '392' }, { kind: 'list', items: ['Compile', 'Test'] }, { kind: 'code', language: 'text', code: 'BUILD OK' }] }]
  ];
  for (const [type, payload] of good) assert.equal(types.validateMessageEnvelope({ type, payload }).ok, true, type);
  const rows = new Map(types.publicMessageSchema().types.map(row => [row.type, row]));
  for (const [type] of good) assert.equal(rows.get(type)?.status, 'sendable', type);
  assert.equal(types.SENDABLE_TYPES.size, 168);
  assert.equal(rows.size, 220);
  assert.equal(types.publicMessageSchema().client_compatibility.current_client_version_code, 395);
});

test('v3.9.2 developer extensions and new message families reject unsafe or malformed payloads', () => {
  assert.equal(types.validateMessageEnvelope({ type: 'generic_extension', payload: { namespace: 'bad namespace', title: 'X', components: [{ kind: 'text', text: 'x' }] } }).ok, false);
  assert.equal(types.validateMessageEnvelope({ type: 'generic_extension', payload: { namespace: 'com.example.bot', title: 'X', components: [{ kind: 'script', text: 'alert(1)' }] } }).ok, false);
  assert.equal(types.validateMessageEnvelope({ type: 'generic_extension', payload: { namespace: 'com.example.bot', title: 'X', components: [{ kind: 'code', language: 'js', code: 'x'.repeat(7000) }] } }).ok, false);
  assert.equal(types.validateMessageEnvelope({ type: 'call_log_message', payload: { outcome: 'unknown', durationSeconds: 4 } }).ok, false);
  assert.equal(types.validateMessageEnvelope({ type: 'status_add_yours_message', payload: { prompt: 'x', hashtag: '#hashtag with spaces' } }).ok, false);
  assert.equal(types.validateMessageEnvelope({ type: 'status_notification_message', payload: { notificationType: 'delete_everything', originalStatusId: 's1' } }).ok, false);
  assert.equal(types.validateMessageEnvelope({ type: 'status_sticker_interaction_message', payload: { statusMessageId: 's1', stickerKey: 'k', interactionType: 'share_contacts' } }).ok, false);
  assert.equal(types.validateMessageEnvelope({ type: 'request_location_update_message', payload: { updateType: 'live', requestMessageId: 'r1', latitude: -6.2, longitude: 106.8 } }).ok, false);
  assert.equal(types.validateMessageEnvelope({ type: 'media_annotation_card', payload: { targetMediaId: 'm1', annotations: [{ kind: 'text', text: 'x', x: 120, y: 2 }] } }).ok, false);
  assert.equal(types.validateMessageEnvelope({ type: 'video_end_card', payload: { username: 'creator', caption: 'hi', profileUrl: 'javascript:alert(1)' } }).ok, false);
});


test('v3.9.3 instant media and WAProto-inspired public cards are sendable with bounded payloads', () => {
  const fixtures = [
    ['instant_image_message', { media_id: 'img_1', payload: { altText: 'Preview' } }],
    ['instant_video_message', { media_id: 'vid_1', payload: { caption: 'Clip' } }],
    ['group_mention_card', { payload: { groupName: 'Project', mentions: [{ userId: 'u1', displayName: 'Rifqi' }] } }],
    ['bot_forwarded_card', { payload: { botName: 'BuildBot', summary: 'Build selesai', sourceLabel: 'CI' } }],
    ['newsletter_admin_profile_card', { payload: { channelId: 'c1', channelName: 'RKA News', adminDisplayName: 'Admin' } }],
    ['newsletter_admin_invite_card', { payload: { channelId: 'c1', channelName: 'RKA News', inviterName: 'Owner', expiresAt: '2027-01-01T00:00:00Z' } }],
    ['scheduled_call_update_card', { payload: { scheduledCallMessageId: 's1', updateType: 'cancel' } }],
    ['event_cover_card', { payload: { eventMessageId: 'e1', coverMediaId: 'm1', title: 'Meetup' } }]
  ];
  for (const [type, fields] of fixtures) assert.equal(types.validateMessageEnvelope({ type, ...fields }).ok, true, type);
  assert.equal(types.validateMessageEnvelope({ type: 'newsletter_admin_invite_card', payload: { channelId: 'c1', channelName: 'News', inviterName: 'Owner', expiresAt: 'bad' } }).ok, false);
  assert.equal(types.validateMessageEnvelope({ type: 'scheduled_call_update_card', payload: { scheduledCallMessageId: 's1', updateType: 'join_call' } }).ok, false);
  assert.equal(types.validateMessageEnvelope({ type: 'bot_forwarded_card', payload: { botName: 'Bot', summary: 'x', sourceUrl: 'javascript:alert(1)' } }).ok, false);
  assert.equal(types.validateMessageEnvelope({ type: 'group_mention_card', payload: { groupName: 'Group', mentions: [] } }).ok, false);
  assert.equal(types.validateMessageEnvelope({ type: 'event_cover_card', payload: { eventMessageId: 'e1', coverMediaId: 'm1', title: 'Meetup' } }).ok, true);
  const rows = new Map(types.publicMessageSchema().types.map(x => [x.type, x]));
  for (const [type] of fixtures) assert.equal(rows.get(type).status, 'sendable', type);
  assert.equal(types.publicMessageSchema().client_compatibility.current_client_version_code, 395);
});

test('poll options can include owned media identifiers without accepting unbounded metadata', () => {
  assert.equal(types.validateMessageEnvelope({ type: 'poll', payload: { question: 'Pilih?', options: [{ text: 'A', mediaId: 'img_1', altText: 'Gambar A' }, { text: 'B' }] } }).ok, true);
  assert.equal(types.validateMessageEnvelope({ type: 'poll', payload: { question: 'Pilih?', options: [{ text: 'A', mediaId: 'x'.repeat(121) }, { text: 'B' }] } }).ok, false);
});


test('v3.9.4 promotes informational payment requests and separates bot actions from message bubbles', () => {
  const valid = { provider: 'pay.example', reference: 'invoice-2026-01', amount_minor: '125000', currency: 'IDR', description: 'Pembayaran invoice' };
  assert.equal(types.validateMessageEnvelope({ type: 'payment_request', payload: valid }).ok, true);
  assert.equal(types.validateMessageEnvelope({ type: 'payment_request', payload: { ...valid, amount_minor: '12.5' } }).ok, false);
  assert.equal(types.validateMessageEnvelope({ type: 'payment_request', payload: { ...valid, currency: 'RUPIAH' } }).ok, false);
  assert.equal(types.validateMessageEnvelope({ type: 'payment_request', payload: { ...valid, status: 'paid' } }).ok, false);
  assert.equal(types.validateMessageEnvelope({ type: 'payment_request', payload: { ...valid, paymentUrl: 'javascript:alert(1)' } }).ok, false);
  assert.equal(types.validateMessageEnvelope({ type: 'payment_request', payload: { ...valid, paymentUrl: 'https://pay.example/checkout', allowedHosts: ['pay.example'] } }).ok, false);
  assert.equal(types.validateMessageEnvelope({ type: 'reaction', payload: { emoji: '👍' } }).ok, false);
  assert.equal(types.validateMessageEnvelope({ type: 'poll_update', payload: { optionIndexes: [0] } }).ok, false);
  assert.deepEqual(types.validateMessageAction({ type: 'reaction', messageId: 'msg_123', emoji: '👍' }), { ok: true, type: 'reaction', messageId: 'msg_123', emoji: '👍' });
  assert.deepEqual(types.validateMessageAction({ type: 'poll_update', messageId: 'msg_123', optionIndexes: [0, 2] }), { ok: true, type: 'poll_update', messageId: 'msg_123', optionIndexes: [0, 2] });
  assert.equal(types.validateMessageAction({ type: 'story_reaction', messageId: 'status_123', emoji: '❤️' }).ok, false, 'story_reaction is a user-session action, not a Bot API action');
  assert.equal(types.validateMessageAction({ type: 'poll_update', messageId: 'msg_123', optionIndexes: [0, 0] }).optionIndexes.length, 1);
  assert.equal(types.validateMessageAction({ type: 'reaction', messageId: '../private', emoji: '👍' }).ok, false);
  assert.equal(types.validateMessageAction({ type: 'poll_update', messageId: 'msg_123', optionIndexes: Array.from({ length: 13 }, (_, i) => i) }).ok, false);
  const rows = new Map(types.publicMessageSchema().types.map(row => [row.type, row]));
  assert.equal(rows.get('payment_request').status, 'sendable');
  assert.equal(rows.get('payment_request').botApiSupported, true);
  assert.equal(rows.get('reaction').status, 'action_sendable');
  assert.equal(rows.get('poll_update').status, 'action_sendable');
  assert.equal(rows.get('live_location').status, 'specialized_sendable');
  assert.equal(rows.get('live_location').botApiSupported, false);
  assert.equal(rows.get('story').status, 'specialized_sendable');
  assert.equal(rows.get('payment_status').status, 'server_only');
  assert.equal(rows.get('newsletter_admin_invite').status, 'sendable');
  assert.equal(rows.get('story_reaction').status, 'action_sendable');
  assert.equal(rows.get('story_reaction').botApiSupported, false);
  assert.equal(rows.get('ephemeral_setting').status, 'specialized_sendable');
  assert.equal(rows.get('group_description').status, 'specialized_sendable');
  assert.equal(rows.get('membership_request').status, 'specialized_sendable');
  assert.equal(rows.get('membership_request').botApiSupported, false);
  for (const type of ['pin_event','star_event','story_view','channel_admin_event','group_event','membership_decision']) assert.equal(rows.get(type).status, 'server_only', type);
  assert.equal(rows.get('payment_status').apiSupported, false);
  assert.equal(types.SENDABLE_TYPES.size, 168);
  assert.equal(rows.size, 220);
});


test('v3.9.5 classifies user-domain actions and server events separately from bot message sends', () => {
  const schema = types.publicMessageSchema();
  const rows = new Map(schema.types.map(row => [row.type, row]));
  assert.equal(types.SENDABLE_TYPES.size, 168);
  assert.equal(rows.get('newsletter_admin_invite').status, 'sendable');
  assert.equal(rows.get('story_reaction').status, 'action_sendable');
  assert.equal(rows.get('story_reaction').botApiSupported, false);
  assert.equal(rows.get('ephemeral_setting').status, 'specialized_sendable');
  assert.equal(rows.get('group_description').status, 'specialized_sendable');
  assert.equal(rows.get('membership_request').status, 'specialized_sendable');
  assert.equal(rows.get('membership_request').botApiSupported, false);
  assert.equal(rows.get('pin_event').status, 'server_only');
  assert.equal(rows.get('star_event').status, 'server_only');
  assert.ok(schema.specialized_types.some(x => x.type === 'ephemeral_setting' && x.endpoints.includes('PATCH /api/conversations/:id/settings')));
  assert.ok(schema.specialized_types.some(x => x.type === 'membership_request' && x.endpoints.includes('POST /api/workspaces/:workspaceId/join')));
  assert.ok(schema.action_types.some(x => x.type === 'story_reaction' && !x.botApiSupported));
  assert.ok(schema.server_generated_types.some(x => x.type === 'pin_event' && x.clientSendable === false));
});
