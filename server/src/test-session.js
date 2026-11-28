import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

dotenv.config({ path: path.join(path.dirname(fileURLToPath(import.meta.url)), '../.env') });
const base = process.env.TEST_BASE || 'http://127.0.0.1:3023';
const login = await fetch(`${base}/api/admin/login`, {
  method: 'POST',
  headers: { 'content-type': 'application/json', origin: base },
  body: JSON.stringify({ email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD }),
});
const cookies = login.headers.getSetCookie().map((item) => item.split(';')[0]);
const cookie = cookies.join('; ');
const csrf = decodeURIComponent((cookie.match(/(?:^|; )ak_csrf=([^;]+)/) || [])[1] || '');
const noCsrf = await fetch(`${base}/api/admin/content/posts`, {
  method: 'POST',
  headers: { cookie, origin: base, 'content-type': 'application/json' },
  body: '{}',
});
const logout = await fetch(`${base}/api/admin/logout`, {
  method: 'POST',
  headers: { cookie, origin: base, 'x-csrf-token': csrf },
});
const cleared = logout.headers.getSetCookie().map((item) => item.split(';')[0].split('=')[0]);
const after = await fetch(`${base}/api/admin/me`, { headers: { cookie } });
console.log(JSON.stringify({ login: login.status, missingCsrf: noCsrf.status, logout: logout.status, cleared, oldTokenStillAccepted: after.status === 200 }));
