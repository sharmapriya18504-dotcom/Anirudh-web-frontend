import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { PrismaClient } from '@prisma/client';

dotenv.config({ path: path.join(path.dirname(fileURLToPath(import.meta.url)), '../.env') });

const base = process.env.TEST_BASE || 'http://127.0.0.1:3021';
const stamp = Date.now().toString().slice(-6);

function setCookies(response) {
  return typeof response.headers.getSetCookie === 'function' ? response.headers.getSetCookie() : [];
}

function cookieHeader(response) {
  return setCookies(response).map((item) => item.split(';')[0]).join('; ');
}

function csrfToken(response) {
  const row = setCookies(response).find((item) => item.startsWith('ak_csrf='));
  return row ? row.split(';')[0].split('=').slice(1).join('=') : '';
}

async function login() {
  const response = await fetch(`${base}/api/admin/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: base },
    body: JSON.stringify({ email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD }),
  });
  return { status: response.status, cookie: cookieHeader(response), csrf: csrfToken(response) };
}

async function send(session, method, url, body) {
  const headers = { cookie: session.cookie, origin: base };
  if (method !== 'GET') headers['x-csrf-token'] = session.csrf;
  if (body !== undefined) headers['content-type'] = 'application/json';
  const response = await fetch(`${base}${url}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  return { status: response.status, data };
}

async function removeTestRows() {
  const prisma = new PrismaClient();
  await prisma.service.deleteMany({ where: { title: { startsWith: 'Phase test service' } } });
  await prisma.project.deleteMany({ where: { projectName: { startsWith: 'Phase test project' } } });
  await prisma.blogPost.deleteMany({ where: { title: { startsWith: 'Phase test post' } } });
  await prisma.testimonial.deleteMany({ where: { clientName: { startsWith: 'Phase Client' } } });
  await prisma.contactEnquiry.deleteMany({ where: { name: { startsWith: 'Phase Lead' } } });
  await prisma.seoPage.deleteMany({ where: { path: { startsWith: '/phase-test-' } } });
  await prisma.category.deleteMany({ where: { slug: { startsWith: 'phase-category-' } } });
  await prisma.tag.deleteMany({ where: { slug: { startsWith: 'phase-tag-' } } });
  await prisma.$disconnect();
}

await removeTestRows();

const report = {};
const anon = await fetch(`${base}/api/admin/content/services`);
report.unauthorized = anon.status;

const session = await login();
report.login = session.status;
const missingCsrf = await fetch(`${base}/api/admin/content/services`, {
  method: 'POST',
  headers: { cookie: session.cookie, 'content-type': 'application/json' },
  body: JSON.stringify({ title: 'should fail' }),
});
report.missingCsrf = missingCsrf.status;

const created = await send(session, 'POST', '/api/admin/content/services', {
  title: `Phase test service ${stamp}`,
  summary: 'Temporary draft',
  status: 'draft',
});
const serviceId = created.data.id;
const edited = await send(session, 'PUT', `/api/admin/content/services/${serviceId}`, {
  ...created.data,
  title: `Phase test service edited ${stamp}`,
  status: 'draft',
});
const removed = await send(session, 'DELETE', `/api/admin/content/services/${serviceId}`);
const services = await send(session, 'GET', '/api/admin/content/services');
report.service = {
  create: created.status,
  draft: created.data.status,
  edit: edited.status,
  titleChanged: edited.data.title !== created.data.title,
  delete: removed.status,
  remaining: Array.isArray(services.data) ? services.data.length : null,
};

const project = await send(session, 'POST', '/api/admin/content/projects', {
  projectName: `Phase test project ${stamp}`,
  status: 'draft',
  gallery: [{ url: '/images/service-seo.jpg', altText: 'Test' }],
});
const projectGone = await send(session, 'DELETE', `/api/admin/content/projects/${project.data.id}`);
const projects = await send(session, 'GET', '/api/admin/content/projects');
report.project = {
  create: project.status,
  images: project.data.images?.length || 0,
  delete: projectGone.status,
  remaining: Array.isArray(projects.data) ? projects.data.length : null,
};

const post = await send(session, 'POST', '/api/admin/content/posts', {
  title: `Phase test post ${stamp}`,
  status: 'draft',
  content: '<p>Draft only</p><script>alert(1)</script>',
  category: `Phase Category ${stamp}`,
  tags: [`phase-tag-${stamp}`],
});
const published = await send(session, 'PUT', `/api/admin/content/posts/${post.data.id}`, {
  ...post.data,
  status: 'published',
  category: post.data.category?.name,
  tags: post.data.tags,
});
const postGone = await send(session, 'DELETE', `/api/admin/content/posts/${post.data.id}`);
const posts = await send(session, 'GET', '/api/admin/content/posts');
report.post = {
  create: post.status,
  draft: post.data.status,
  scriptRemoved: typeof post.data.content === 'string' && !post.data.content.includes('<script'),
  publish: published.data.status,
  delete: postGone.status,
  remaining: Array.isArray(posts.data) ? posts.data.length : null,
};

const quote = await send(session, 'POST', '/api/admin/content/testimonials', {
  clientName: `Phase Client ${stamp}`,
  review: 'Temporary review',
  status: 'draft',
});
const quoteGone = await send(session, 'DELETE', `/api/admin/content/testimonials/${quote.data.id}`);
const quotes = await send(session, 'GET', '/api/admin/content/testimonials');
report.testimonial = {
  create: quote.status,
  delete: quoteGone.status,
  remaining: Array.isArray(quotes.data) ? quotes.data.length : null,
};

const lead = await send(session, 'POST', '/api/admin/content/enquiries', {
  name: `Phase Lead ${stamp}`,
  phone: '8604625862',
  email: 'phase-test@example.com',
  subject: 'Audit',
  message: 'Temporary enquiry',
});
const leadUpdate = await send(session, 'PUT', `/api/admin/content/enquiries/${lead.data.id}`, { status: 'read' });
const badLead = await send(session, 'POST', '/api/admin/content/enquiries', { name: 'No phone' });
const leadGone = await send(session, 'DELETE', `/api/admin/content/enquiries/${lead.data.id}`);
const leads = await send(session, 'GET', '/api/admin/content/enquiries');
report.enquiry = {
  create: lead.status,
  status: leadUpdate.data.status,
  invalid: badLead.status,
  delete: leadGone.status,
  remaining: Array.isArray(leads.data) ? leads.data.length : null,
};

const contact = await send(session, 'GET', '/api/admin/settings/contact');
const contactSave = await send(session, 'PUT', '/api/admin/settings/contact', contact.data);
report.settings = {
  read: contact.status,
  save: contactSave.status,
  phoneUnchanged: contact.data.phone === contactSave.data.phone,
  emailUnchanged: contact.data.email === contactSave.data.email,
};

const seo = await send(session, 'PUT', '/api/admin/seo', {
  path: `/phase-test-${stamp}`,
  title: 'Temporary SEO',
  robots: 'noindex,nofollow',
});
const seoGone = await send(session, 'DELETE', `/api/admin/seo?path=${encodeURIComponent(seo.data.path)}`);
report.seo = { create: seo.status, delete: seoGone.status };

const board = await send(session, 'GET', '/api/admin/dashboard');
report.dashboard = {
  status: board.status,
  posts: board.data.posts,
  services: board.data.services,
  projects: board.data.projects,
  enquiries: board.data.enquiries,
};

const prisma = new PrismaClient();
const removedTags = await prisma.tag.deleteMany({ where: { slug: `phase-tag-${stamp}` } });
const removedCategories = await prisma.category.deleteMany({ where: { slug: `phase-category-${stamp}` } });
await prisma.$disconnect();
report.cleanup = { tags: removedTags.count, categories: removedCategories.count };

console.log(JSON.stringify(report, null, 2));
