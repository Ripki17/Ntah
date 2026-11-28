import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const serverSource = readFileSync(resolve(here, '../server.js'), 'utf8');

test('media and upload constants are initialized before extended routes are registered', () => {
  const mediaDeclaration = serverSource.indexOf('const MEDIA_DIR =');
  const uploadDeclaration = serverSource.indexOf('const MAX_UPLOAD_BYTES =');
  const routeRegistration = serverSource.indexOf('registerExtendedPlatformRoutes(app,');

  assert.notEqual(mediaDeclaration, -1, 'MEDIA_DIR declaration must exist');
  assert.notEqual(uploadDeclaration, -1, 'MAX_UPLOAD_BYTES declaration must exist');
  assert.notEqual(routeRegistration, -1, 'extended route registration must exist');
  assert.ok(mediaDeclaration < routeRegistration, 'MEDIA_DIR must be declared before route registration');
  assert.ok(uploadDeclaration < routeRegistration, 'MAX_UPLOAD_BYTES must be declared before route registration');
  assert.match(serverSource, /maxUploadBytes:\s*MAX_UPLOAD_BYTES/,
    'database settings and upload routes must use the same bounded limit');
});
