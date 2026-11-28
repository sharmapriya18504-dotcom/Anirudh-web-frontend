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

const prisma = new PrismaClient();
await prisma.service.deleteMany({ where: { title: { startsWith: 'Phase screen service' } } });
await prisma.project.deleteMany({ where: { projectName: { startsWith: 'Phase screen project' } } });
await prisma.blogPost.deleteMany({ where: { title: { startsWith: 'Phase screen post' } } });
await prisma.contactEnquiry.deleteMany({ where: { name: { startsWith: 'Phase screen lead' } } });
await prisma.category.deleteMany({ where: { slug: { startsWith: 'phase-screen-category-' } } });
await prisma.tag.deleteMany({ where: { slug: { startsWith: 'phase-screen-tag-' } } });

const anon = await fetch(`${base}/api/admin/resources/services`);
const session = await login();
const report = { unauthorized: anon.status, login: session.status };

const service = await send(session, 'POST', '/api/admin/resources/services', {
  title: `Phase screen service ${stamp}`,
  summary: 'Temporary',
  link_url: '/services',
  seo_title: 'Temp SEO',
  status: 'draft',
  details: ['One'],
});
const serviceEdit = await send(session, 'PUT', `/api/admin/resources/services/${service.data.id}`, {
  title: `Phase screen service edited ${stamp}`,
  link_url: '/contact',
  seo_title: 'Edited SEO',
  status: 'unpublished',
  details: ['One', 'Two'],
});
report.services = {
  create: service.status,
  link: service.data.link_url,
  draft: service.data.status,
  edit: serviceEdit.status,
  unpublished: serviceEdit.data.status,
  details: serviceEdit.data.details?.length,
  invalid: (await send(session, 'POST', '/api/admin/resources/services', { title: '' })).status,
  delete: (await send(session, 'DELETE', `/api/admin/resources/services/${service.data.id}`)).status,
  remaining: (await send(session, 'GET', '/api/admin/resources/services')).data.length,
};

const project = await send(session, 'POST', '/api/admin/content/projects', {
  project_name: `Phase screen project ${stamp}`,
  challenge: 'The challenge',
  strategy: 'The solution',
  results: 'The result',
  featured: true,
  status: 'draft',
  gallery: [{ url: '/images/case-clinic.jpg', alt_text: 'Clinic' }],
});
const projectEdit = await send(session, 'PUT', `/api/admin/content/projects/${project.data.id}`, {
  project_name: `Phase screen project edited ${stamp}`,
  challenge: 'Updated challenge',
  strategy: 'Updated solution',
  results: 'Updated result',
  featured: false,
  status: 'draft',
  gallery: [],
});
report.projects = {
  create: project.status,
  name: project.data.project_name,
  featured: project.data.featured,
  gallery: project.data.gallery?.length,
  edit: projectEdit.status,
  unfeatured: projectEdit.data.featured,
  delete: (await send(session, 'DELETE', `/api/admin/content/projects/${project.data.id}`)).status,
  remaining: (await send(session, 'GET', '/api/admin/content/projects')).data.length,
};

const post = await send(session, 'POST', '/api/admin/content/posts', {
  title: `Phase screen post ${stamp}`,
  status: 'draft',
  content: '<p>Hello</p>',
  image_alt: 'Cover',
  seo_title: 'Post SEO',
  seo_description: 'Post description',
  canonical_url: 'https://anirudhkumar.in/blog-post?post=phase',
  category: `Phase Screen Category ${stamp}`,
  tags: [`phase-screen-tag-${stamp}`],
});
const found = await send(session, 'GET', `/api/admin/content/posts?q=${encodeURIComponent(`Phase screen post ${stamp}`)}&status=draft`);
const copy = await send(session, 'POST', '/api/admin/content/posts', {
  title: `Phase screen post ${stamp} copy`,
  slug: `${post.data.slug}-copy`,
  content: post.data.content,
  status: 'draft',
  category: post.data.category_name,
  tags: post.data.tags,
});
report.posts = {
  create: post.status,
  draft: post.data.status,
  seo: post.data.seo_title,
  alt: post.data.image_alt,
  search: Array.isArray(found.data) ? found.data.length : found.status,
  copy: copy.status,
  copyDraft: copy.data.status,
  invalid: (await send(session, 'POST', '/api/admin/content/posts', { title: '' })).status,
  delete: (await send(session, 'DELETE', `/api/admin/content/posts/${post.data.id}`)).status,
  deleteCopy: (await send(session, 'DELETE', `/api/admin/content/posts/${copy.data.id}`)).status,
  remaining: (await send(session, 'GET', '/api/admin/content/posts')).data.length,
};

const lead = await send(session, 'POST', '/api/admin/content/enquiries', {
  name: `Phase screen lead ${stamp}`,
  phone: '8604625862',
  email: 'phase-screen@example.com',
  subject: 'Audit',
  message: 'Please review the site',
});
const leads = await send(session, 'GET', `/api/admin/content/enquiries?q=${encodeURIComponent(`Phase screen lead ${stamp}`)}&status=new`);
const leadEdit = await send(session, 'PUT', `/api/admin/content/enquiries/${lead.data.id}`, { status: 'in_progress', notes: 'Called back' });
report.messages = {
  create: lead.status,
  search: Array.isArray(leads.data) ? leads.data.length : leads.status,
  detail: lead.data.message,
  status: leadEdit.data.status,
  notes: leadEdit.data.notes,
  invalid: (await send(session, 'POST', '/api/admin/content/enquiries', { name: 'Missing phone' })).status,
  delete: (await send(session, 'DELETE', `/api/admin/content/enquiries/${lead.data.id}`)).status,
  remaining: (await send(session, 'GET', '/api/admin/content/enquiries')).data.length,
};

const hero = await send(session, 'GET', '/api/admin/site/hero');
const heroSave = await send(session, 'PUT', '/api/admin/site/hero', {
  eyebrow: hero.data.eyebrow,
  heading: hero.data.heading,
  highlight: hero.data.highlight,
  description: hero.data.description,
  portrait: hero.data.portrait,
  background_image: hero.data.backgroundImage,
  cta_text: hero.data.ctaText,
  cta_url: hero.data.ctaUrl,
  secondary_text: hero.data.secondaryText,
  secondary_url: hero.data.secondaryUrl,
  socials: hero.data.socials || [],
  expertise: hero.data.expertise || [],
});
const about = await send(session, 'GET', '/api/admin/site/profile');
const aboutSave = await send(session, 'PUT', '/api/admin/site/profile', {
  heading: about.data.heading,
  description: about.data.description,
  image: about.data.image,
  experience: about.data.experience,
  location: about.data.location,
  bullets: about.data.bullets || [],
  socials: about.data.socials || [],
});
report.homepage = {
  heroRead: hero.status,
  heroSave: heroSave.status,
  headingUnchanged: hero.data.heading === heroSave.data.heading,
  portraitUnchanged: hero.data.portrait === heroSave.data.portrait,
  aboutRead: about.status,
  aboutSave: aboutSave.status,
  aboutUnchanged: about.data.heading === aboutSave.data.heading,
};

await prisma.category.deleteMany({ where: { slug: { startsWith: 'phase-screen-category-' } } });
await prisma.tag.deleteMany({ where: { slug: { startsWith: 'phase-screen-tag-' } } });
await prisma.$disconnect();
console.log(JSON.stringify(report, null, 2));
