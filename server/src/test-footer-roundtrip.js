import fs from 'node:fs';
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

const prisma = new PrismaClient();
const base = 'http://127.0.0.1:3023';

try {
  const before = await prisma.footerSetting.findUnique({ where: { id: 1 } });
  const login = await fetch(`${base}/api/admin/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: base },
    body: JSON.stringify({ email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD }),
  });
  const cookies = login.headers.getSetCookie().map((cookie) => cookie.split(';')[0]).join('; ');
  const csrf = decodeURIComponent((cookies.match(/(?:^|; )ak_csrf=([^;]+)/) || [])[1] || '');
  const body = {
    aboutText: before.aboutText,
    copyright: before.copyright,
    socials: before.socials || [],
    columns: before.columns || [],
  };
  const put = await fetch(`${base}/api/admin/settings/footer`, {
    method: 'PUT',
    headers: { origin: base, cookie: cookies, 'x-csrf-token': csrf, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const after = await prisma.footerSetting.findUnique({ where: { id: 1 } });
  const snapshot = (row) => JSON.stringify({
    aboutText: row.aboutText,
    copyright: row.copyright,
    socials: row.socials,
    columns: row.columns,
  });
  const unchanged = snapshot(after) === snapshot(before);
  if (!unchanged) {
    await prisma.footerSetting.update({
      where: { id: 1 },
      data: { aboutText: before.aboutText, copyright: before.copyright, socials: before.socials || [], columns: before.columns || [] },
    });
  }
  const home = await fetch(`${base}/`);
  console.log(JSON.stringify({ login: login.status, footer: put.status, unchanged, home: home.status }));
} finally {
  await prisma.$disconnect();
}
