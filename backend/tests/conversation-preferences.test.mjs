import test from 'node:test';
import assert from 'node:assert/strict';
import prefs from '../lib/conversation-preferences.js';

test('conversation preferences have safe defaults', () => {
  assert.deepEqual(prefs.defaults(), { archived: false, favorite: false, pinned: false, muted: false, theme: 'default' });
});

test('only boolean state and approved shared themes are accepted', () => {
  assert.deepEqual(prefs.normalizePatch({ favorite: true, archived: false, theme: 'ocean' }), { favorite: true, archived: false, theme: 'ocean' });
  assert.throws(() => prefs.normalizePatch({ favorite: 'yes' }), /boolean/);
  assert.throws(() => prefs.normalizePatch({ theme: 'javascript:alert(1)' }), /Tema/);
});

test('merge preserves current preferences while applying a valid patch', () => {
  assert.deepEqual(prefs.mergePreferences({ favorite: true, muted: true }, { favorite: false }), { archived: false, favorite: false, pinned: false, muted: true });
});
