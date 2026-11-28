import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { registerAdminPanelRoutes } = require('../lib/admin-panel-routes.js');

test('admin Android panel endpoints are all registered behind requireAdmin', () => {
  const routes = [];
  const app = Object.fromEntries(['get','post','put','delete'].map(method => [method, (path, ...handlers) => routes.push({ method, path, handlers })]));
  const requireAdmin = (_req, _res, next) => next?.();
  const db = { users: [], conversations: [], channels: [], bots: [], botInstalls: [], botReviews: [], announcements: [], devices: [], audit: [], settings: {} };
  registerAdminPanelRoutes(app, { db, saveDb: async () => {}, requireAdmin, id: prefix => `${prefix}test`, now: () => new Date().toISOString(), cleanText: (value, max = 1000) => String(value || '').slice(0, max), audit: () => {}, io: { emit() {} }, crypto, authSessions: { revokeUser() {} }, nativeProtocol: () => null, adminUsername: 'admin', publicOrigin: 'https://example.test' });
  const required = [
    ['get','/api/admin/config'],['put','/api/admin/config'],['get','/api/admin/notices'],['post','/api/admin/notices'],['delete','/api/admin/notices/:id'],
    ['get','/api/admin/channels'],['post','/api/admin/channels/:id/verify'],['delete','/api/admin/channels/:id'],
    ['get','/api/admin/bots'],['post','/api/admin/bots/:id/verify'],['delete','/api/admin/bots/:id'],
    ['post','/api/admin/users/:id/verify'],['get','/api/admin/users/:id/devices'],['delete','/api/admin/users/:id/devices/:did'],['post','/api/admin/users/:id/pin-reset'],
    ['post','/api/admin/groups/:id/verify'],['post','/api/admin/groups/:id/reset-invite']
  ];
  for (const [method, path] of required) {
    const route = routes.find(row => row.method === method && row.path === path);
    assert.ok(route, `missing ${method.toUpperCase()} ${path}`);
    assert.equal(route.handlers[0], requireAdmin, `${method.toUpperCase()} ${path} is not guarded by requireAdmin`);
  }
});
