'use strict';

const THEMES = new Set(['default', 'ocean', 'midnight', 'forest', 'rose', 'lavender']);
const DEFAULTS = Object.freeze({ archived: false, favorite: false, pinned: false, muted: false });

function normalizePatch(input = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new TypeError('Preferensi percakapan harus berupa objek.');
  const out = {};
  for (const key of ['archived', 'favorite', 'pinned', 'muted']) {
    if (input[key] !== undefined) {
      if (typeof input[key] !== 'boolean') throw new TypeError(`${key} harus boolean.`);
      out[key] = input[key];
    }
  }
  if (input.theme !== undefined) {
    if (typeof input.theme !== 'string' || !THEMES.has(input.theme)) throw new TypeError('Tema percakapan tidak dikenal.');
    out.theme = input.theme;
  }
  return out;
}

function mergePreferences(current, patch) { return { ...DEFAULTS, ...(current || {}), ...normalizePatch(patch) }; }
function defaults() { return { ...DEFAULTS, theme: 'default' }; }
module.exports = { THEMES, DEFAULTS, normalizePatch, mergePreferences, defaults };
