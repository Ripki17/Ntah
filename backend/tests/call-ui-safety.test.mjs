import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('Android group-call UI classifies TLS failures and never renders raw exceptions', async () => {
  const source = await read('../../client-android/app/src/main/java/id/my/rkadesign/rkachat/GroupCallActivity.kt');
  assert.match(source, /Sertifikat server panggilan tidak cocok/);
  assert.match(source, /Verifikasi TLS tidak boleh dimatikan/);
  assert.match(source, /b\.status\.text = issue\.title/);
  assert.doesNotMatch(source, /b\.status\.text\s*=\s*e\.message/);
  assert.match(source, /cameraControl\.visibility = if \(callType == "video" && cameraAvailable\) View\.VISIBLE else View\.GONE/);
});

test('Web group-call UI sanitizes transport errors and hides camera in audio-only rooms', async () => {
  const source = await read('../public/web/app.js');
  assert.match(source, /function safeGroupCallError\(error\)/);
  assert.match(source, /const safeError = safeGroupCallError\(error\)/);
  assert.match(source, /groupCallStatus\(safeError\)/);
  assert.match(source, /toast\(safeError\)/);
  assert.match(source, /classList\.toggle\('hidden', callType !== 'video'\)/);
  assert.doesNotMatch(source, /groupCallStatus\(`Panggilan gagal: \$\{error\.message\}`\)/);
});
