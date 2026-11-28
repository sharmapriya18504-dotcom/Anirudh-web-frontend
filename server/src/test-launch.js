import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { PrismaClient } from '@prisma/client';

dotenv.config({ path: path.join(path.dirname(fileURLToPath(import.meta.url)), '../.env') });

const base = process.env.TEST_BASE || 'http://127.0.0.1:3022';
const stamp = Date.now().toString().slice(-6);
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

function setCookies(response) {
  return typeof response.headers.getSetCookie === 'function' ? response.headers.getSetCookie() : [];
}

async function login() {
  const response = await fetch(`${base}/api/admin/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: base },
    body: JSON.stringify({ email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD }),
  });
  const cookies = setCookies(response);
  const csrfRow = cookies.find((item) => item.startsWith('ak_csrf='));
  return {
    status: response.status,
    cookie: cookies.map((item) => item.split(';')[0]).join('; '),
    csrf: csrfRow ? csrfRow.split(';')[0].split('=').slice(1).join('=') : '',
  };
}

async function send(session, method, url, body) {
  const headers = session ? { cookie: session.cookie, origin: base } : { origin: base };
  if (session && method !== 'GET') headers['x-csrf-token'] = session.csrf;
  if (body !== undefined && !(body instanceof FormData)) {
    headers['content-type'] = 'application/json';
    body = JSON.stringify(body);
  }
  const response = await fetch(`${base}${url}`, { method, headers, body });
  const data = await response.json().catch(() => ({}));
  return { status: response.status, data };
}

function imageForm(bytes, type, name) {
  const form = new FormData();
  form.append('file', new Blob([bytes], { type }), name);
  return form;
}

const prisma = new PrismaClient();
const report = { cloudinaryConfigured: Boolean(process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET) };
report.mediaUnauthorized = (await fetch(`${base}/api/admin/media`)).status;
const session = await login();
report.login = session.status;
report.badType = (await send(session, 'POST', '/api/admin/media', imageForm(Buffer.from('not-an-image'), 'text/plain', 'note.txt'))).status;
const big = Buffer.alloc(5 * 1024 * 1024 + 10);
png.copy(big);
report.tooLarge = (await send(session, 'POST', '/api/admin/media', imageForm(big, 'image/png', 'big.png'))).status;

if (report.cloudinaryConfigured) {
  const created = await send(session, 'POST', '/api/admin/media', imageForm(png, 'image/png', `phase-${stamp}.png`));
  const replaced = created.data.id
    ? await send(session, 'POST', `/api/admin/media/${created.data.id}/replace`, imageForm(png, 'image/png', `phase-replace-${stamp}.png`))
    : { status: 0, data: {} };
  report.cloudinary = {
    upload: created.status,
    hasUrl: String(created.data.url || '').includes('res.cloudinary.com'),
    hasPublicId: Boolean(created.data.cloudinary_public_id),
    replace: replaced.status,
    replacedIdChanged: Boolean(replaced.data.cloudinary_public_id) && replaced.data.cloudinary_public_id !== created.data.cloudinary_public_id,
    oldKeptUntilSave: created.data.url !== replaced.data.url,
    delete: created.data.id ? (await send(session, 'DELETE', `/api/admin/media/${created.data.id}`)).status : 0,
  };
} else {
  report.cloudinary = { upload: (await send(session, 'POST', '/api/admin/media', imageForm(png, 'image/png', 'phase.png'))).status };
}

const content = await send(null, 'GET', '/api/public/content');
const draft = await send(session, 'POST', '/api/admin/content/posts', {
  title: `Phase public draft ${stamp}`,
  status: 'draft',
  content: '<p>Hidden</p><script>alert(1)</script>',
});
const hidden = await fetch(`${base}/api/public/blog/${draft.data.slug || 'missing'}`);
const visible = await fetch(`${base}/blog-post?post=${encodeURIComponent(draft.data.slug || 'missing')}`);
report.public = {
  content: content.status,
  services: Array.isArray(content.data.services) ? content.data.services.length : 0,
  projects: Array.isArray(content.data.caseStudies) ? content.data.caseStudies.length : 0,
  posts: Array.isArray(content.data.posts) ? content.data.posts.length : 0,
  testimonials: Array.isArray(content.data.testimonials) ? content.data.testimonials.length : 0,
  hero: Boolean(content.data.hero?.heading),
  contact: Boolean(content.data.contact?.email),
  draftStatus: draft.data.status,
  draftApi: hidden.status,
  draftPage: visible.status,
  draftsInList: Array.isArray(content.data.posts) ? content.data.posts.some((post) => post.status === 'draft') : true,
};
if (draft.data.id) await send(session, 'DELETE', `/api/admin/content/posts/${draft.data.id}`);
await prisma.category.deleteMany({ where: { slug: { startsWith: 'phase-public-draft' } } });
await prisma.blogPost.deleteMany({ where: { title: { startsWith: 'Phase public draft' } } });

const badLead = await send(null, 'POST', '/api/public/contact', { name: 'Only name' });
const lead = await send(null, 'POST', '/api/public/contact', { name: `Phase public lead ${stamp}`, phone: '8604625862', message: '<b>Hello</b>' });
const saved = lead.data.id ? await prisma.contactEnquiry.findUnique({ where: { id: lead.data.id } }) : null;
if (lead.data.id) await prisma.contactEnquiry.delete({ where: { id: lead.data.id } });
report.contact = { invalid: badLead.status, create: lead.status, storedWithoutTags: saved ? !String(saved.message).includes('<') : false, remaining: await prisma.contactEnquiry.count() };

const home = await fetch(`${base}/`);
const html = await home.text();
report.seo = {
  home: home.status,
  title: /<title>[^<]+<\/title>/.test(html),
  canonical: html.includes('rel="canonical"'),
  secretInHtml: process.env.CLOUDINARY_API_SECRET ? html.includes(process.env.CLOUDINARY_API_SECRET) : false,
};
const sitemap = await fetch(`${base}/sitemap.xml`);
const sitemapText = await sitemap.text();
report.seo.sitemap = sitemap.status;
report.seo.draftInSitemap = sitemapText.includes(draft.data.slug || '___none___');
const robots = await fetch(`${base}/robots.txt`);
report.seo.robots = (await robots.text()).includes('Disallow: /admin');

await prisma.$disconnect();
console.log(JSON.stringify(report, null, 2));
