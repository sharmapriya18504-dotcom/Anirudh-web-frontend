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

const base = 'http://127.0.0.1:3023';
const prisma = new PrismaClient();
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

function cookieHeader(response) {
  return response.headers.getSetCookie().map((cookie) => cookie.split(';')[0]).join('; ');
}

const report = {
  configured: Boolean(String(process.env.CLOUDINARY_CLOUD_NAME || '').trim() && String(process.env.CLOUDINARY_API_KEY || '').trim() && String(process.env.CLOUDINARY_API_SECRET || '').trim()),
};

try {
  const before = await prisma.media.count();
  const login = await fetch(`${base}/api/admin/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: base },
    body: JSON.stringify({ email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD }),
  });
  const cookies = cookieHeader(login);
  const csrf = decodeURIComponent((cookies.match(/(?:^|; )ak_csrf=([^;]+)/) || [])[1] || '');
  const form = new FormData();
  form.append('file', new Blob([png], { type: 'image/png' }), 'probe.png');
  form.append('alt_text', 'security probe');
  const upload = await fetch(`${base}/api/admin/media`, {
    method: 'POST',
    headers: { origin: base, cookie: cookies, 'x-csrf-token': csrf },
    body: form,
  });
  const payload = await upload.json().catch(() => ({}));
  const message = String(payload.error || '');
  const after = await prisma.media.count();
  const page = await fetch(`${base}/admin`);
  const html = await page.text();
  const secret = String(process.env.CLOUDINARY_API_SECRET || '').trim();
  report.login = login.status;
  report.uploadStatus = upload.status;
  report.namesMissingConfig = ['CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET'].every((name) => message.includes(name));
  report.messageLeaksSecret = Boolean(secret) && message.includes(secret);
  report.mediaCountUnchanged = before === after;
  report.mediaCount = after;
  report.adminHtmlContainsSecret = Boolean(secret) && html.includes(secret);
  report.adminHtmlContainsSecretName = html.includes('CLOUDINARY_API_SECRET');
  console.log(JSON.stringify(report));
} finally {
  await prisma.$disconnect();
}
