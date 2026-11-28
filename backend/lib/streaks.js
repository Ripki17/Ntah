"use strict";

function dayKey(timestamp, timeZone = "Asia/Jakarta") {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(new Date(timestamp));
}

function previousDay(key) {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day - 1)).toISOString().slice(0, 10);
}

function humanDirectMembers(db, conversation) {
  if (!conversation || conversation.type !== "direct" || !Array.isArray(conversation.members)) return null;
  const members = [...new Set(conversation.members)].sort();
  if (members.length !== 2) return null;
  const botIds = new Set(["bot_asisten", ...(Array.isArray(db.bots) ? db.bots.map(b => String(b.id)) : []), ...(Array.isArray(db.users) ? db.users.filter(u => u.nativeBot || u.isBot).map(u => String(u.id)) : [])]);
  if (members.some(uid => botIds.has(uid))) return null;
  return members;
}

function recordDirectMessageStreak(db, conversation, senderId, timestamp = Date.now(), timeZone = "Asia/Jakarta") {
  const members = humanDirectMembers(db, conversation);
  if (!members || !members.includes(senderId)) return null;
  db.nativeStreaks = Array.isArray(db.nativeStreaks) ? db.nativeStreaks : [];
  const conversationId = String(conversation.id || "");
  if (!conversationId) return null;
  let row = db.nativeStreaks.find(x => x.conversationId === conversationId && Array.isArray(x.members) && x.members.slice().sort().join("|") === members.join("|"));
  if (!row) {
    row = { conversationId, members, days: [], createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
    db.nativeStreaks.push(row);
  }
  const today = dayKey(timestamp, timeZone);
  let day = row.days.find(x => x.day === today);
  if (!day) {
    day = { day: today, senders: [] };
    row.days.push(day);
  }
  if (!day.senders.includes(senderId)) day.senders.push(senderId);
  day.senders = day.senders.filter(x => members.includes(x));
  row.days = row.days.filter(x => typeof x.day === "string").sort((a, b) => a.day.localeCompare(b.day)).slice(-45);
  const completed = new Set(row.days.filter(x => members.every(uid => (x.senders || []).includes(uid))).map(x => x.day));
  const todayComplete = completed.has(today);
  let cursor = todayComplete ? today : previousDay(today);
  let count = 0;
  while (completed.has(cursor) && count < 365) {
    count++;
    cursor = previousDay(cursor);
  }
  row.updatedAt = new Date(timestamp).toISOString();
  row.currentStreak = count;
  row.lastCompletedDay = [...completed].sort().at(-1) || null;
  return {
    conversationId,
    count,
    today,
    todaySenders: [...day.senders],
    requiredUsers: members.length,
    lastCompletedDay: row.lastCompletedDay,
    updatedAt: row.updatedAt
  };
}

function directMessageStreakState(db, conversation, memberId, timestamp = Date.now(), timeZone = "Asia/Jakarta") {
  const members = humanDirectMembers(db, conversation);
  if (!members || !members.includes(memberId)) return null;
  const rows = Array.isArray(db.nativeStreaks) ? db.nativeStreaks : [];
  const row = rows.find(x => x.conversationId === String(conversation.id || "") && Array.isArray(x.members) && x.members.slice().sort().join("|") === members.join("|"));
  if (!row) return null;
  const today = dayKey(timestamp, timeZone);
  const todaySenders = (row.days || []).find(x => x.day === today)?.senders || [];
  const completed = new Set((row.days || []).filter(x => members.every(uid => (x.senders || []).includes(uid))).map(x => x.day));
  let cursor = completed.has(today) ? today : previousDay(today);
  let count = 0;
  while (completed.has(cursor) && count < 365) { count++; cursor = previousDay(cursor); }
  return {
    conversationId: String(conversation.id), count, today, todaySenders: [...todaySenders],
    requiredUsers: 2, lastCompletedDay: [...completed].sort().at(-1) || null,
    updatedAt: row.updatedAt || row.createdAt || new Date(timestamp).toISOString()
  };
}

module.exports = { dayKey, previousDay, recordDirectMessageStreak, directMessageStreakState };
