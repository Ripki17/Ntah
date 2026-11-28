import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('Web uses the universal rich card shell and formats plain text automatically', async () => {
  const source = await read('../public/web/app.js');
  assert.match(source, /richTextBlocks/);
  assert.match(source, /rich-plain-text/);
  assert.match(source, /message-kind/);
  assert.match(source, /dataset\.richLayout/);
  assert.match(source, /richTextBlocks\(m\.text\)/);
  assert.match(source, /data-mention/);
  const server = await read('../server.js');
  assert.match(server, /payload: \(m\.encryption \|\| m\.encrypted \|\| isRecipientViewOnceText\) \? null : m\.payload/);
  assert.match(server, /const messagePayload = \(encryption \|\| viewOnceText\) \? null/);
  assert.match(server, /payload: null, presentation: presentationForRecipient/);
});

test('Android routes ordinary text through Rich and shows a card header on each visible message', async () => {
  const activity = await read('../../client-android/app/src/main/java/id/my/rkadesign/rkachat/ChatActivity.kt');
  const rich = await read('../../client-android/app/src/main/java/id/my/rkadesign/rkachat/Rich.kt');
  const layout = await read('../../client-android/app/src/main/res/layout/item_msg.xml');
  assert.match(activity, /Rich\.bindPlainText\(b, m/);
  assert.match(activity, /b\.richHeader\.visibility/);
  assert.match(rich, /fun bindPlainText/);
  assert.match(rich, /fun headerLabel/);
  assert.match(layout, /@\+id\/richHeader/);
});

test('Android and backend templates share the configured HTTPS origin', async () => {
  const properties = await read('../../client-android/server.properties');
  const env = await read('../.env.example');
  const origin = 'https://rkachat.rkadesignpanel.my.id';
  assert.match(properties, new RegExp(`serverUrl=${origin.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`));
  assert.ok(env.includes(`PUBLIC_ORIGIN=${origin}`));
  assert.ok(env.includes(`CORS_ORIGIN=${origin}`));
});
