import fs from 'node:fs';
import crypto from 'node:crypto';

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
const login = await fetch(`${base}/api/admin/login`, {
  method: 'POST',
  headers: { 'content-type': 'application/json', origin: base },
  body: JSON.stringify({ email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD }),
});
const cookies = login.headers.getSetCookie().map((cookie) => cookie.split(';')[0]).join('; ');
const csrf = decodeURIComponent((cookies.match(/ak_csrf=([^;]+)/) || [])[1] || '');

async function status(path, method, { token, origin = base, useCookie = true } = {}) {
  const headers = { origin, 'content-type': 'application/json' };
  if (useCookie) headers.cookie = cookies;
  if (token) headers['x-csrf-token'] = token;
  const response = await fetch(`${base}${path}`, { method, headers, body: '{}' });
  return response.status;
}

const routes = [
  ['PUT', '/api/admin/settings/contact'],
  ['PUT', '/api/admin/settings/footer'],
  ['PUT', '/api/admin/settings/appearance'],
  ['PUT', '/api/admin/settings/interaction'],
  ['PUT', '/api/admin/site/profile'],
  ['POST', '/api/admin/change-password'],
  ['DELETE', '/api/admin/sessions/99999999'],
  ['POST', '/api/admin/sessions/revoke'],
  ['PUT', '/api/admin/media/99999999'],
];
const report = {};
for (const [method, path] of routes) {
  report[`${method} ${path}`] = {
    missing: await status(path, method),
    invalid: await status(path, method, { token: 'bad-token' }),
    badOrigin: await status(path, method, { token: csrf, origin: 'https://evil.example' }),
    anonymous: await status(path, method, { token: csrf, useCookie: false }),
  };
}
report.sessionDeleteValid = await status('/api/admin/sessions/99999999', 'DELETE', { token: csrf });
report.mediaUpdateValid = await status('/api/admin/media/99999999', 'PUT', { token: csrf });
const hash = crypto.createHash('sha256').update((cookies.match(/ak_admin=([^;]+)/) || [])[1]).digest('hex');
const { PrismaClient } = await import('@prisma/client');
const prisma = new PrismaClient();
await prisma.adminSession.update({ where: { tokenHash: hash }, data: { expiresAt: new Date(Date.now() - 1000) } });
report.expiredSettings = await status('/api/admin/settings/contact', 'PUT', { token: csrf });
await prisma.$disconnect();
console.log(JSON.stringify(report, null, 2));
