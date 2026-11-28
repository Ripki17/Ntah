'use strict';

async function LoadDataBase(_transport, message) {
  if (!global.db || typeof global.db !== 'object') global.db = {};
  const db = global.db;
  if (!db.settings || typeof db.settings !== 'object') db.settings = {};
  Object.assign(db.settings, {
    autoread: false,
    autotyping: false,
    isPublic: true,
    prefixMode: true,
    ...(db.settings || {})
  });
  if (!db.users || typeof db.users !== 'object') db.users = {};
  if (!db.groups || typeof db.groups !== 'object') db.groups = {};
  const sender = String(message?.sender || 'unknown');
  if (!db.users[sender] || typeof db.users[sender] !== 'object') db.users[sender] = {};
  Object.assign(db.users[sender], {
    limit: 30,
    money: 0,
    bank: 0,
    premium: false,
    ...(db.users[sender] || {})
  });
  if (message?.isGroup) {
    const chat = String(message.chat || '');
    if (!db.groups[chat] || typeof db.groups[chat] !== 'object') db.groups[chat] = {};
    Object.assign(db.groups[chat], {
      welcome: false, left: false, mute: false,
      antilink: false, antispam: false,
      ...(db.groups[chat] || {})
    });
  }
  return db;
}

module.exports = { LoadDataBase };
