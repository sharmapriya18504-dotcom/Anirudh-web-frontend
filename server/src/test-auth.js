import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

dotenv.config({ path: path.join(path.dirname(fileURLToPath(import.meta.url)), '../.env') });

const base = 'http://127.0.0.1:3023';

function setCookies(response) {
  return typeof response.headers.getSetCookie === 'function' ? response.headers.getSetCookie() : [];
}

function applyCookies(current, response) {
  const map = new Map();
  for (const part of current.split('; ').filter(Boolean)) map.set(part.split('=')[0], part);
  for (const item of setCookies(response)) {
    const [pair, ...attrs] = item.split(';');
    const name = pair.split('=')[0];
    const expired = attrs.some((attr) => /max-age=0/i.test(attr.trim()));
    if (expired || pair.endsWith('=')) map.delete(name);
    else map.set(name, pair.trim());
  }
  return [...map.values()].join('; ');
}

const anon = await fetch(`${base}/api/admin/me`);
const bad = await fetch(`${base}/api/admin/login`, {
  method: 'POST',
  headers: { 'content-type': 'application/json', origin: base },
  body: JSON.stringify({ email: process.env.ADMIN_EMAIL, password: 'wrong-password' }),
});
const good = await fetch(`${base}/api/admin/login`, {
  method: 'POST',
  headers: { 'content-type': 'application/json', origin: base },
  body: JSON.stringify({ email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD }),
});
const jar = applyCookies('', good);
const csrf = decodeURIComponent((jar.match(/(?:^|; )ak_csrf=([^;]+)/) || [])[1] || '');
const me = await fetch(`${base}/api/admin/me`, { headers: { cookie: jar } });
const meBody = await me.json().catch(() => ({}));
const out = await fetch(`${base}/api/admin/logout`, {
  method: 'POST',
  headers: { cookie: jar, origin: base, 'x-csrf-token': csrf },
});
const afterJar = applyCookies(jar, out);
const after = await fetch(`${base}/api/admin/me`, { headers: { cookie: afterJar } });
const setCookieList = setCookies(good);

console.log(JSON.stringify({
  anon: anon.status,
  badLogin: bad.status,
  goodLogin: good.status,
  session: me.status,
  sessionHasEmail: Boolean(meBody.email),
  adminCookieHttpOnly: setCookieList.some((item) => item.startsWith('ak_admin=') && /httponly/i.test(item)),
  logout: out.status,
  cookieCleared: afterJar.includes('ak_admin=') === false,
  afterLogout: after.status,
}, null, 2));
