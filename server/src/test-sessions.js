import fs from 'node:fs';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

function loadEnv(file) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (match && process.env[match[1]] == null) process.env[match[1]] = match[2].replace(/^"|"$/g, '');
  }
}

loadEnv('.env');
loadEnv('server/.env');

const base = 'http://127.0.0.1:3023';
const email = process.env.ADMIN_EMAIL;
const original = process.env.ADMIN_PASSWORD;
const temporary = 'SessionCheck19';
const resetPassword = 'ResetCheck19';
const prisma = new PrismaClient();

function jar() {
  return { cookie: '' };
}

async function send(session, method, url, body) {
  const headers = { origin: base };
  if (session.cookie) headers.cookie = session.cookie;
  const csrf = (session.cookie.match(/(?:^|; )ak_csrf=([^;]+)/) || [])[1];
  if (method !== 'GET' && csrf) headers['x-csrf-token'] = decodeURIComponent(csrf);
  if (body !== undefined) headers['content-type'] = 'application/json';
  const response = await fetch(base + url, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const rows = typeof response.headers.getSetCookie === 'function' ? response.headers.getSetCookie() : [];
  if (rows.length) {
    const map = new Map(session.cookie.split('; ').filter(Boolean).map((item) => [item.split('=')[0], item]));
    for (const row of rows) {
      const pair = row.split(';')[0];
      const name = pair.split('=')[0];
      if (!pair.split('=').slice(1).join('=') || /Max-Age=0/i.test(row)) map.delete(name);
      else map.set(name, pair);
    }
    session.cookie = [...map.values()].join('; ');
  }
  return { status: response.status, data: await response.json().catch(() => ({})) };
}

async function restoreOriginal() {
  const admin = await prisma.admin.findUnique({ where: { email } });
  if (!admin) return;
  const matches = await bcrypt.compare(original, admin.passwordHash);
  if (!matches) {
    await prisma.admin.update({
      where: { id: admin.id },
      data: { passwordHash: await bcrypt.hash(original, 12), failedLogins: 0, lockedUntil: null },
    });
  }
  await prisma.adminSession.updateMany({ where: { adminId: admin.id, revokedAt: null }, data: { revokedAt: new Date() } });
}

const report = {};
try {
  const deviceA = jar();
  const deviceB = jar();
  report.loginA = (await send(deviceA, 'POST', '/api/admin/login', { email, password: original })).status;
  report.loginB = (await send(deviceB, 'POST', '/api/admin/login', { email, password: original })).status;
  report.meA = (await send(deviceA, 'GET', '/api/admin/me')).status;
  report.meB = (await send(deviceB, 'GET', '/api/admin/me')).status;
  const listed = await send(deviceA, 'GET', '/api/admin/sessions');
  report.sessionCount = listed.data.sessions?.length || 0;
  report.secretsHidden = !JSON.stringify(listed.data).includes('tokenHash') && !JSON.stringify(listed.data).includes(original);
  const oldA = deviceA.cookie;
  const changed = await send(deviceA, 'POST', '/api/admin/change-password', { currentPassword: original, password: temporary });
  report.passwordChange = changed.status;
  report.signedOut = changed.data.signedOut === true;
  report.deviceAAfter = (await send({ cookie: oldA }, 'GET', '/api/admin/me')).status;
  report.deviceBAfter = (await send(deviceB, 'GET', '/api/admin/me')).status;
  report.oldStillRejected = (await send({ cookie: oldA }, 'GET', '/api/admin/me')).status;
  const relogin = jar();
  report.tempLogin = (await send(relogin, 'POST', '/api/admin/login', { email, password: temporary })).status;
  report.restored = (await send(relogin, 'POST', '/api/admin/change-password', { currentPassword: temporary, password: original })).status;
  report.tempRejected = (await send(relogin, 'GET', '/api/admin/me')).status;
  const back = jar();
  report.originalLogin = (await send(back, 'POST', '/api/admin/login', { email, password: original })).status;
  report.wrongPassword = (await send(jar(), 'POST', '/api/admin/login', { email, password: 'wrong-password' })).status;
  report.missingCsrf = (await send({ cookie: back.cookie.replace(/ak_csrf=[^;]+/, 'ak_csrf=nope') }, 'POST', '/api/admin/sessions/revoke', {})).status;

  const raw = crypto.randomBytes(32).toString('hex');
  const admin = await prisma.admin.findUnique({ where: { email } });
  await prisma.passwordReset.create({
    data: { adminId: admin.id, tokenHash: crypto.createHash('sha256').update(raw).digest('hex'), expiresAt: new Date(Date.now() + 30 * 60 * 1000) },
  });
  const beforeReset = back.cookie;
  report.reset = (await send(jar(), 'POST', '/api/admin/reset-password', { token: raw, password: resetPassword })).status;
  report.resetRevoked = (await send({ cookie: beforeReset }, 'GET', '/api/admin/me')).status;
  report.resetReuse = (await send(jar(), 'POST', '/api/admin/reset-password', { token: raw, password: resetPassword })).status;
  const expired = crypto.randomBytes(32).toString('hex');
  await prisma.passwordReset.create({
    data: { adminId: admin.id, tokenHash: crypto.createHash('sha256').update(expired).digest('hex'), expiresAt: new Date(Date.now() - 1000) },
  });
  report.resetExpired = (await send(jar(), 'POST', '/api/admin/reset-password', { token: expired, password: resetPassword })).status;
  const afterReset = jar();
  report.resetLogin = (await send(afterReset, 'POST', '/api/admin/login', { email, password: resetPassword })).status;
  report.resetRestored = (await send(afterReset, 'POST', '/api/admin/change-password', { currentPassword: resetPassword, password: original })).status;
  const finalLogin = jar();
  report.finalLogin = (await send(finalLogin, 'POST', '/api/admin/login', { email, password: original })).status;
  report.forgot = (await send(jar(), 'POST', '/api/admin/forgot-password', { email })).status;
} finally {
  await restoreOriginal();
  const admin = await prisma.admin.findUnique({ where: { email } });
  report.passwordRestored = admin ? await bcrypt.compare(original, admin.passwordHash) : false;
  report.activeSessions = admin ? await prisma.adminSession.count({ where: { adminId: admin.id, revokedAt: null } }) : null;
  await prisma.$disconnect();
}

console.log(JSON.stringify(report, null, 2));
