'use strict';

function registerAdminPanelRoutes(app, deps) {
  const { db, saveDb, requireAdmin, id, now, cleanText, audit, io, crypto, authSessions, nativeProtocol: nativeProtocolValue, adminUsername, publicOrigin } = deps;
  const nativeProtocol = () => typeof nativeProtocolValue === 'function' ? nativeProtocolValue() : nativeProtocolValue;
  const config = () => {
    if (!db.adminConfig || typeof db.adminConfig !== 'object') db.adminConfig = {};
    return db.adminConfig;
  };
  const userFor = userId => db.users.find(user => user.id === userId);
  const safeChannel = channel => {
    const owner = userFor(channel.ownerId);
    const members = Array.isArray(channel.members) ? channel.members : [];
    return {
      id: channel.id, name: channel.name || 'Channel', description: channel.description || channel.about || '',
      cat: channel.cat || 'umum', subs: members.length, owner: owner?.displayName || owner?.username || channel.ownerId || '',
      verified: !!channel.nativeVerified, ownerVerified: !!owner?.nativeVerified,
      createdAt: channel.createdAt || null, visibility: channel.visibility || 'public'
    };
  };

  app.get('/api/admin/config', requireAdmin, (_req, res) => res.json(config()));
  app.put('/api/admin/config', requireAdmin, async (req, res, next) => {
    try {
      const input = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
      const current = config();
      if (input.maint && typeof input.maint === 'object') {
        current.maint = {
          on: !!input.maint.on,
          message: cleanText(input.maint.message || 'R,K,A CHAT sedang dalam perawatan.', 500),
          eta: Math.max(0, Number(input.maint.eta || 0))
        };
      }
      if (input.update === null) current.update = null;
      else if (input.update && typeof input.update === 'object') {
        const latest = Math.max(0, Number(input.update.latest || 0));
        const min = Math.max(0, Number(input.update.min || 0));
        if (!Number.isSafeInteger(latest) || !Number.isSafeInteger(min) || (latest && min > latest)) return res.status(400).json({ error: 'Versi update tidak valid.' });
        const url = cleanText(input.update.url || '', 2048);
        if (url && !/^https:\/\//i.test(url)) return res.status(400).json({ error: 'URL APK harus HTTPS.' });
        const sha256 = cleanText(input.update.sha256 || '', 64).toLowerCase();
        if (sha256 && !/^[a-f0-9]{64}$/.test(sha256)) return res.status(400).json({ error: 'SHA-256 harus 64 karakter hexadecimal.' });
        current.update = { latest, latest_name: cleanText(input.update.latest_name, 32), min,
          deadline: Math.max(0, Number(input.update.deadline || 0)), url, sha256, notes: cleanText(input.update.notes, 2000) };
      }
      if (input.verInfo && typeof input.verInfo === 'object') current.verInfo = {
        title: cleanText(input.verInfo.title || 'Akun Resmi Terverifikasi', 120),
        body: cleanText(input.verInfo.body || '', 1000)
      };
      if (input.features && typeof input.features === 'object') {
        const allowed = ['messages','groups','media','calls','statuses','bots','stickers'];
        current.features = { ...(current.features || {}) };
        for (const key of allowed) if (typeof input.features[key] === 'boolean') current.features[key] = input.features[key];
      }
      current.updatedAt = now();
      current.updatedBy = adminUsername;
      audit(`admin:${adminUsername}`, 'admin.config.update', 'adminConfig', Object.keys(input).join(','));
      await saveDb();
      res.json(current);
    } catch (error) { next(error); }
  });

  app.get('/api/admin/notices', requireAdmin, (_req, res) => {
    const notices = (db.announcements || []).filter(item => item.active !== false).slice(0, 300).map(item => ({
      id: item.id, title: item.title || 'Pengumuman R,K,A CHAT', body: item.body || item.message || '',
      url: item.url || '', btn: item.btn || '', deadline: Number(item.deadline || 0), kind: item.kind || 'info', createdAt: item.createdAt
    }));
    res.json({ notices });
  });
  app.post('/api/admin/notices', requireAdmin, async (req, res, next) => {
    try {
      const title = cleanText(req.body?.title, 120), body = cleanText(req.body?.body, 2000);
      const url = cleanText(req.body?.url, 2048), kind = cleanText(req.body?.kind || 'info', 16);
      if (!title || !body) return res.status(400).json({ error: 'Judul dan isi pengumuman wajib diisi.' });
      if (url && !/^https:\/\//i.test(url)) return res.status(400).json({ error: 'Tautan pengumuman harus HTTPS.' });
      if (!['info','force'].includes(kind)) return res.status(400).json({ error: 'Jenis pengumuman tidak valid.' });
      const notice = { id: id('ann_'), title, body, message: body, url, btn: cleanText(req.body?.btn, 40), deadline: Math.max(0, Number(req.body?.deadline || 0)), kind, active: true, createdAt: now(), createdBy: adminUsername };
      db.announcements = Array.isArray(db.announcements) ? db.announcements : [];
      db.announcements.unshift(notice); db.announcements = db.announcements.slice(0, 200);
      audit(`admin:${adminUsername}`, 'notice.create', notice.id, title);
      await saveDb(); io.emit('announcement', notice);
      res.status(201).json({ notice });
    } catch (error) { next(error); }
  });
  app.delete('/api/admin/notices/:id', requireAdmin, async (req, res, next) => {
    try {
      const notice = (db.announcements || []).find(item => item.id === cleanText(req.params.id, 120));
      if (!notice) return res.status(404).json({ error: 'Pengumuman tidak ditemukan.' });
      notice.active = false; notice.deletedAt = now();
      audit(`admin:${adminUsername}`, 'notice.delete', notice.id, notice.title || notice.message || '');
      await saveDb(); io.emit('announcement:delete', { id: notice.id }); res.json({ ok: true });
    } catch (error) { next(error); }
  });

  app.get('/api/admin/channels', requireAdmin, (_req, res) => res.json({ channels: (db.channels || []).slice(-500).reverse().map(safeChannel) }));
  app.post('/api/admin/channels/:id/verify', requireAdmin, async (req, res, next) => {
    try {
      const channel = db.channels.find(row => row.id === cleanText(req.params.id, 120));
      if (!channel) return res.status(404).json({ error: 'Channel tidak ditemukan.' });
      channel.nativeVerified = !!req.body?.ver; channel.verifiedAt = channel.nativeVerified ? now() : null;
      channel.verifiedBy = channel.nativeVerified ? adminUsername : null;
      audit(`admin:${adminUsername}`, channel.nativeVerified ? 'channel.verify' : 'channel.unverify', channel.id, channel.name || '');
      await saveDb(); io.emit('channel:verification', { id: channel.id, verified: channel.nativeVerified });
      res.json({ channel: safeChannel(channel) });
    } catch (error) { next(error); }
  });
  app.delete('/api/admin/channels/:id', requireAdmin, async (req, res, next) => {
    try {
      const channelId = cleanText(req.params.id, 120), index = db.channels.findIndex(row => row.id === channelId);
      if (index < 0) return res.status(404).json({ error: 'Channel tidak ditemukan.' });
      const [channel] = db.channels.splice(index, 1);
      db.channelPosts = (db.channelPosts || []).filter(post => post.channelId !== channelId);
      audit(`admin:${adminUsername}`, 'channel.delete', channelId, channel.name || '');
      await saveDb(); io.emit('channel:deleted', { id: channelId }); res.json({ ok: true });
    } catch (error) { next(error); }
  });

  app.get('/api/admin/bots', requireAdmin, (_req, res) => {
    const bots = (db.bots || []).slice(-500).reverse().map(bot => {
      const owner = userFor(bot.ownerId);
      return { id: bot.id, name: bot.name || bot.id, description: bot.description || '', owner: owner?.displayName || owner?.username || bot.ownerId || '',
        users: (db.botInstalls || []).filter(row => row.botId === bot.id).length,
        pub: bot.pub !== false, verified: !!bot.verified, enabled: bot.enabled !== false, createdAt: bot.createdAt || null };
    });
    res.json({ bots });
  });
  app.post('/api/admin/bots/:id/verify', requireAdmin, async (req, res, next) => {
    try {
      const bot = db.bots.find(row => row.id === cleanText(req.params.id, 120));
      if (!bot) return res.status(404).json({ error: 'Bot tidak ditemukan.' });
      bot.verified = !!req.body?.ver; bot.verifiedAt = bot.verified ? now() : null; bot.verifiedBy = bot.verified ? adminUsername : null;
      audit(`admin:${adminUsername}`, bot.verified ? 'bot.verify' : 'bot.unverify', bot.id, bot.name || '');
      await saveDb(); io.emit('bot:verification', { id: bot.id, verified: bot.verified });
      res.json({ bot: { id: bot.id, name: bot.name || bot.id, verified: bot.verified } });
    } catch (error) { next(error); }
  });
  app.delete('/api/admin/bots/:id', requireAdmin, async (req, res, next) => {
    try {
      const botId = cleanText(req.params.id, 120), index = db.bots.findIndex(row => row.id === botId);
      if (index < 0) return res.status(404).json({ error: 'Bot tidak ditemukan.' });
      const [bot] = db.bots.splice(index, 1);
      db.botInstalls = (db.botInstalls || []).filter(row => row.botId !== botId);
      db.botReviews = (db.botReviews || []).filter(row => row.botId !== botId);
      const botUser = userFor(botId);
      if (botUser?.nativeBot) { botUser.banned = true; botUser.nativeBot = false; botUser.nativeToken = null; }
      audit(`admin:${adminUsername}`, 'bot.delete', botId, bot.name || '');
      await saveDb(); nativeProtocol()?.disconnectUser?.(botId, 'admin_bot_deleted'); io.emit('bot:deleted', { id: botId });
      res.json({ ok: true, retainedMessageHistory: true });
    } catch (error) { next(error); }
  });

  app.post('/api/admin/users/:id/verify', requireAdmin, async (req, res, next) => {
    try {
      const user = userFor(cleanText(req.params.id, 120));
      if (!user) return res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
      user.nativeVerified = !!req.body?.ver;
      user.nativeVerificationNote = cleanText(req.body?.vnote, 500);
      user.nativeVerifiedAt = user.nativeVerified ? now() : null;
      user.nativeVerifiedBy = user.nativeVerified ? adminUsername : null;
      audit(`admin:${adminUsername}`, user.nativeVerified ? 'user.verify' : 'user.unverify', user.id, user.nativeVerificationNote || user.username);
      await saveDb(); io.emit('user:verification', { id: user.id, verified: user.nativeVerified });
      res.json({ user: { id: user.id, username: user.username, verified: user.nativeVerified, vnote: user.nativeVerificationNote } });
    } catch (error) { next(error); }
  });
  app.get('/api/admin/users/:id/devices', requireAdmin, (req, res) => {
    const userId = cleanText(req.params.id, 120), user = userFor(userId);
    if (!user) return res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
    const devices = (db.devices || []).filter(device => device.userId === userId).map(device => ({
      did: device.deviceId || device.id, id: device.id, name: device.name || device.deviceName || (device.native ? 'Android' : 'Web'),
      online: device.active !== false && !device.revokedAt && Date.now() - (Date.parse(device.lastSeenAt || '') || 0) < 5 * 60 * 1000,
      current: false, active: device.active !== false && !device.revokedAt, createdAt: device.createdAt || null, lastSeenAt: device.lastSeenAt || null
    }));
    res.json({ devices });
  });
  app.delete('/api/admin/users/:id/devices/:did', requireAdmin, async (req, res, next) => {
    try {
      const userId = cleanText(req.params.id, 120), did = cleanText(req.params.did, 120);
      if (!userFor(userId)) return res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
      const device = (db.devices || []).find(row => row.userId === userId && (row.deviceId === did || row.id === did));
      if (!device) return res.status(404).json({ error: 'Perangkat tidak ditemukan.' });
      device.active = false; device.revokedAt = now();
      db.pushTokens = (db.pushTokens || []).filter(row => !(row.userId === userId && row.deviceId === device.deviceId));
      let revoked = 0;
      for (const session of db.sessions || []) if (session.userId === userId && session.deviceId === device.deviceId && !session.revokedAt) { session.revokedAt = now(); revoked++; }
      for (const row of db.sessions || []) if (row.userId === userId && row.deviceId === device.deviceId && row.id) io.in(`session:${row.id}`).disconnectSockets(true);
      nativeProtocol()?.disconnectDevice?.(userId, device.deviceId, 'admin_device_revoked');
      audit(`admin:${adminUsername}`, 'device.revoke', userId, device.deviceId);
      await saveDb(); res.json({ ok: true, revokedSessions: revoked });
    } catch (error) { next(error); }
  });
  app.post('/api/admin/users/:id/pin-reset', requireAdmin, async (req, res, next) => {
    try {
      const user = userFor(cleanText(req.params.id, 120));
      if (!user) return res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
      const hadPin = !!user.nativePinHash;
      delete user.nativePinHash;
      user.authVersion = Number(user.authVersion || 0) + 1;
      const revokedSessions = authSessions.revokeAllAuthSessions(db, user.id);
      for (const device of (db.devices || []).filter(row => row.userId === user.id && row.active !== false)) { device.active = false; device.revokedAt = now(); }
      db.pushTokens = (db.pushTokens || []).filter(row => row.userId !== user.id);
      nativeProtocol()?.disconnectUser?.(user.id, 'admin_pin_reset');
      audit(`admin:${adminUsername}`, 'user.pin_reset', user.id, hadPin ? 'PIN dihapus dan sesi dicabut' : 'Tidak ada PIN tersimpan; sesi tetap dicabut');
      await saveDb(); res.json({ ok: true, hadPin, revokedSessions, message: hadPin ? 'PIN pemulihan dihapus. Pengguna harus membuat PIN baru.' : 'Akun tidak memiliki PIN tersimpan; sesi lama dicabut untuk keamanan.' });
    } catch (error) { next(error); }
  });

  app.post('/api/admin/groups/:id/verify', requireAdmin, async (req, res, next) => {
    try {
      const group = db.conversations.find(row => row.id === cleanText(req.params.id, 120) && row.type === 'group');
      if (!group) return res.status(404).json({ error: 'Grup tidak ditemukan.' });
      group.nativeVerified = !!req.body?.ver; group.nativeVerifiedAt = group.nativeVerified ? now() : null;
      group.nativeVerifiedBy = group.nativeVerified ? adminUsername : null;
      audit(`admin:${adminUsername}`, group.nativeVerified ? 'group.verify' : 'group.unverify', group.id, group.name || '');
      await saveDb(); nativeProtocol()?.broadcastGroup?.(group); res.json({ group: { id: group.id, verified: group.nativeVerified } });
    } catch (error) { next(error); }
  });
  app.post('/api/admin/groups/:id/reset-invite', requireAdmin, async (req, res, next) => {
    try {
      const group = db.conversations.find(row => row.id === cleanText(req.params.id, 120) && row.type === 'group');
      if (!group) return res.status(404).json({ error: 'Grup tidak ditemukan.' });
      for (const invite of db.groupInvites || []) if (invite.groupId === group.id && !invite.revokedAt) invite.revokedAt = now();
      const code = crypto.randomBytes(18).toString('base64url');
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
      db.groupInvites = Array.isArray(db.groupInvites) ? db.groupInvites : [];
      db.groupInvites.push({ id: id('ginv_'), groupId: group.id, codeHash: crypto.createHash('sha256').update(code).digest('hex'), createdBy: `admin:${adminUsername}`, createdAt: now(), expiresAt, maxUses: 0, uses: 0, revokedAt: null });
      audit(`admin:${adminUsername}`, 'group.invite.reset', group.id, group.name || '');
      await saveDb();
      const origin = String(publicOrigin || '').replace(/\/+$/, '');
      const url = origin ? `${origin}/web/#/join/${code}` : `/web/#/join/${code}`;
      res.json({ ok: true, invite: { code, url, expiresAt, maxUses: 0 } });
    } catch (error) { next(error); }
  });
}

module.exports = { registerAdminPanelRoutes };
