import crypto from 'node:crypto';
import fs from 'node:fs';
import puppeteer from 'puppeteer-core';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';
import { sanitizeRichText } from '../../src/lib/sanitizeHtml.js';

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
const origin = base;
const email = process.env.ADMIN_EMAIL;
const original = process.env.ADMIN_PASSWORD;
const prisma = new PrismaClient();
const report = { mutations: {}, xss: {} };

function cookieHeader(response) {
  return response.headers.getSetCookie().map((cookie) => cookie.split(';')[0]).join('; ');
}

function csrfOf(cookies) {
  return decodeURIComponent((cookies.match(/(?:^|; )ak_csrf=([^;]+)/) || [])[1] || '');
}

function tokenOf(cookies) {
  return decodeURIComponent((cookies.match(/(?:^|; )ak_admin=([^;]+)/) || [])[1] || '');
}

async function login() {
  const response = await fetch(`${base}/api/admin/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin },
    body: JSON.stringify({ email, password: original }),
  });
  const cookies = cookieHeader(response);
  return { status: response.status, cookies, csrf: csrfOf(cookies) };
}

async function send(path, method, { cookies = '', token = '', requestOrigin = origin, body, form } = {}) {
  const headers = { origin: requestOrigin };
  if (cookies) headers.cookie = cookies;
  if (token) headers['x-csrf-token'] = token;
  let payload;
  if (form) payload = form;
  else if (body !== undefined) {
    headers['content-type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const response = await fetch(`${base}${path}`, { method, headers, body: payload });
  return response.status;
}

async function expire(cookies) {
  const hash = crypto.createHash('sha256').update(tokenOf(cookies)).digest('hex');
  await prisma.adminSession.update({
    where: { tokenHash: hash },
    data: { expiresAt: new Date(Date.now() - 1000) },
  });
}

async function matrix(name, path, method, session, body) {
  const valid = await send(path, method, { cookies: session.cookies, token: session.csrf, body });
  const missing = await send(path, method, { cookies: session.cookies, body });
  const invalid = await send(path, method, { cookies: session.cookies, token: 'not-the-token', body });
  const badOrigin = await send(path, method, { cookies: session.cookies, token: session.csrf, requestOrigin: 'https://evil.example', body });
  const anonymous = await send(path, method, { body });
  const expiredSession = await login();
  await expire(expiredSession.cookies);
  const expired = await send(path, method, { cookies: expiredSession.cookies, token: expiredSession.csrf, body });
  report.mutations[name] = { valid, missing, invalid, badOrigin, anonymous, expired };
  return valid;
}

async function cleanup() {
  await prisma.service.deleteMany({ where: { slug: 'security-probe-service', title: 'Security probe service' } });
  await prisma.project.deleteMany({ where: { slug: 'security-probe-project', projectName: 'Security probe project' } });
  await prisma.blogPost.deleteMany({ where: { slug: 'security-probe-post', title: 'Security probe post' } });
  await prisma.testimonial.deleteMany({ where: { clientName: 'Security probe client' } });
  await prisma.faq.deleteMany({ where: { question: 'Security probe question' } });
  await prisma.pricingPlan.deleteMany({ where: { slug: 'security-probe-plan', name: 'Security probe plan' } });
  await prisma.contactEnquiry.deleteMany({ where: { name: 'Security probe lead' } });
  await prisma.seoPage.deleteMany({ where: { path: '/security-probe' } });
  await prisma.skill.deleteMany({ where: { name: 'Security probe skill' } });
}

async function restoreOriginal() {
  const admin = await prisma.admin.findUnique({ where: { email } });
  if (!admin) return;
  if (!(await bcrypt.compare(original, admin.passwordHash))) {
    await prisma.admin.update({
      where: { id: admin.id },
      data: { passwordHash: await bcrypt.hash(original, 12), failedLogins: 0, lockedUntil: null },
    });
  }
  await prisma.adminSession.updateMany({ where: { adminId: admin.id, revokedAt: null }, data: { revokedAt: new Date() } });
}

let browser;
let heroSnapshot = null;
try {
  await cleanup();
  const payloads = {
    quoted: '<p onclick="alert(1)">ok</p>',
    unquoted: '<img src=x onerror=alert(1)>',
    mixed: '<div OnClIcK=alert(1)>ok</div>',
    javascript: '<a href="javascript:alert(1)">click</a>',
    encoded: '<a href="&#106;avascript:alert(1)">click</a>',
    data: '<img src="data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==">',
    svg: '<svg><script>alert(1)</script></svg><p>kept</p>',
    image: '<img src="https://cdn.example/a.jpg" onload=alert(1) alt="cover">',
  };
  report.xss.sanitized = Object.fromEntries(Object.entries(payloads).map(([name, value]) => [name, sanitizeRichText(value)]));
  report.xss.dangerousLeft = Object.values(report.xss.sanitized).some((value) => /on\w+\s*=|javascript:|<script|data:/i.test(value || ''));

  const session = await login();
  report.login = session.status;
  report.loginBadOrigin = await send('/api/admin/login', 'POST', {
    requestOrigin: 'https://evil.example',
    body: { email, password: original },
  });

  const service = await matrix('service-create', '/api/admin/content/services', 'POST', session, { title: 'Security probe service', status: 'draft', summary: 'before' });
  const serviceRow = service === 201
    ? await prisma.service.findFirst({ where: { slug: 'security-probe-service' }, select: { id: true, summary: true } })
    : null;
  if (serviceRow) {
    await matrix('service-update', `/api/admin/content/services/${serviceRow.id}`, 'PUT', session, { summary: 'after edit' });
    report.serviceSaved = (await prisma.service.findUnique({ where: { id: serviceRow.id }, select: { summary: true } })).summary;
    await matrix('service-delete', `/api/admin/content/services/${serviceRow.id}`, 'DELETE', session);
  }

  const projectStatus = await matrix('project-create', '/api/admin/content/projects', 'POST', session, { project_name: 'Security probe project', status: 'draft' });
  const project = projectStatus === 201 ? await prisma.project.findFirst({ where: { slug: 'security-probe-project' } }) : null;
  if (project) {
    await matrix('project-update', `/api/admin/content/projects/${project.id}`, 'PUT', session, { description: 'after edit' });
    await matrix('project-delete', `/api/admin/content/projects/${project.id}`, 'DELETE', session);
  }

  const postStatus = await matrix('post-create', '/api/admin/content/posts', 'POST', session, {
    title: 'Security probe post',
    status: 'draft',
    content: '<h2>Safe heading</h2><p>kept</p><img src=x onerror=alert(1)><script>alert(1)</script>',
  });
  const post = postStatus === 201 ? await prisma.blogPost.findFirst({ where: { slug: 'security-probe-post' } }) : null;
  report.storedPost = post?.content || '';
  if (post) {
    report.draftWasHidden = (await fetch(`${base}/api/public/blog/security-probe-post`)).status;
    await matrix('post-update', `/api/admin/content/posts/${post.id}`, 'PUT', session, { status: 'published', content: post.content });
    const visible = await fetch(`${base}/api/public/blog/security-probe-post`);
    const visibleBody = await visible.json().catch(() => ({}));
    report.publicPost = { status: visible.status, content: visibleBody.content || '' };
    await matrix('post-delete', `/api/admin/content/posts/${post.id}`, 'DELETE', session);
  }

  const quoteStatus = await matrix('testimonial-create', '/api/admin/content/testimonials', 'POST', session, { client_name: 'Security probe client', review: 'before', status: 'draft' });
  const quote = quoteStatus === 201 ? await prisma.testimonial.findFirst({ where: { clientName: 'Security probe client' } }) : null;
  if (quote) {
    await matrix('testimonial-update', `/api/admin/content/testimonials/${quote.id}`, 'PUT', session, { review: 'after edit' });
    await matrix('testimonial-delete', `/api/admin/content/testimonials/${quote.id}`, 'DELETE', session);
  }

  const leadStatus = await matrix('enquiry-create', '/api/admin/content/enquiries', 'POST', session, { name: 'Security probe lead', phone: '8600000000', message: 'probe' });
  const lead = leadStatus === 201 ? await prisma.contactEnquiry.findFirst({ where: { name: 'Security probe lead' } }) : null;
  if (lead) {
    await matrix('enquiry-update', `/api/admin/content/enquiries/${lead.id}`, 'PUT', session, { status: 'read' });
    await matrix('enquiry-delete', `/api/admin/content/enquiries/${lead.id}`, 'DELETE', session);
  }

  const planStatus = await matrix('pricing-create', '/api/admin/pricing', 'POST', session, { name: 'Security probe plan', price: '1', status: 'draft' });
  const plan = planStatus === 201 ? await prisma.pricingPlan.findFirst({ where: { slug: 'security-probe-plan' } }) : null;
  if (plan) {
    await matrix('pricing-update', `/api/admin/pricing/${plan.id}`, 'PUT', session, { price: '2' });
    await matrix('pricing-delete', `/api/admin/pricing/${plan.id}`, 'DELETE', session);
  }

  const faqStatus = await matrix('faq-create', '/api/admin/resources/faqs', 'POST', session, { question: 'Security probe question', answer: 'before', is_active: false });
  const faq = faqStatus === 201 ? await prisma.faq.findFirst({ where: { question: 'Security probe question' } }) : null;
  if (faq) {
    await matrix('faq-update', `/api/admin/resources/faqs/${faq.id}`, 'PUT', session, { answer: 'after edit' });
    await matrix('faq-reorder', '/api/admin/resources/faqs/reorder', 'POST', session, { ids: [faq.id] });
    await matrix('faq-delete', `/api/admin/resources/faqs/${faq.id}`, 'DELETE', session);
  }

  const skillStatus = await matrix('skill-create', '/api/admin/resources/skills', 'POST', session, { name: 'Security probe skill', percentage: 10, is_active: false });
  const skill = skillStatus === 201 ? await prisma.skill.findFirst({ where: { name: 'Security probe skill' } }) : null;
  if (skill) await matrix('skill-delete', `/api/admin/resources/skills/${skill.id}`, 'DELETE', session);

  const heroBefore = await prisma.hero.findUnique({ where: { id: 1 } });
  const heroBody = { heading: 'Security probe heading' };
  report.mutations['hero-update'] = {
    missing: await send('/api/admin/site/hero', 'PUT', { cookies: session.cookies, body: heroBody }),
    invalid: await send('/api/admin/site/hero', 'PUT', { cookies: session.cookies, token: 'not-the-token', body: heroBody }),
    badOrigin: await send('/api/admin/site/hero', 'PUT', { cookies: session.cookies, token: session.csrf, requestOrigin: 'https://evil.example', body: heroBody }),
    anonymous: await send('/api/admin/site/hero', 'PUT', { body: heroBody }),
  };
  const expiredHero = await login();
  await expire(expiredHero.cookies);
  report.mutations['hero-update'].expired = await send('/api/admin/site/hero', 'PUT', { cookies: expiredHero.cookies, token: expiredHero.csrf, body: heroBody });
  heroSnapshot = heroBefore;
  report.mutations['hero-update'].valid = await send('/api/admin/site/hero', 'PUT', {
    cookies: session.cookies,
    token: session.csrf,
    body: {
      eyebrow: heroBefore.eyebrow,
      heading: heroBefore.heading,
      highlight: heroBefore.highlight,
      description: heroBefore.description,
      portrait: heroBefore.portrait,
      backgroundImage: heroBefore.backgroundImage,
      ctaText: heroBefore.ctaText,
      ctaUrl: heroBefore.ctaUrl,
      secondaryText: heroBefore.secondaryText,
      secondaryUrl: heroBefore.secondaryUrl,
      socials: heroBefore.socials || [],
      expertise: heroBefore.expertise || [],
    },
  });
  report.heroUntouched = (await prisma.hero.findUnique({ where: { id: 1 } })).heading === heroBefore.heading;

  const profileBefore = JSON.stringify(await prisma.profile.findUnique({ where: { id: 1 } }));
  await send('/api/admin/site/profile', 'PUT', { cookies: session.cookies, body: { name: 'Changed' } });
  await send('/api/admin/site/profile', 'PUT', { cookies: session.cookies, token: 'bad', body: { name: 'Changed' } });
  await send('/api/admin/site/profile', 'PUT', { cookies: session.cookies, token: session.csrf, requestOrigin: 'https://evil.example', body: { name: 'Changed' } });
  report.profileUntouched = JSON.stringify(await prisma.profile.findUnique({ where: { id: 1 } })) === profileBefore;

  const seoStatus = await matrix('seo-save', '/api/admin/seo', 'PUT', session, { path: '/security-probe', title: 'Probe' });
  if (seoStatus === 200) await matrix('seo-delete', '/api/admin/seo?path=/security-probe', 'DELETE', session);

  const mediaMissing = await send('/api/admin/media', 'POST', { cookies: session.cookies });
  const mediaForm = new FormData();
  mediaForm.set('file', new Blob(['not-an-image'], { type: 'text/plain' }), 'probe.txt');
  const mediaValid = await send('/api/admin/media', 'POST', { cookies: session.cookies, token: session.csrf, form: mediaForm });
  const mediaId = await send('/api/admin/media/99999999', 'DELETE', { cookies: session.cookies, token: session.csrf });
  const mediaReplace = await send('/api/admin/media/99999999/replace', 'POST', { cookies: session.cookies, token: session.csrf, form: mediaForm });
  report.media = { missing: mediaMissing, valid: mediaValid, missingRecord: mediaId, replace: mediaReplace };

  report.logoutMissing = await send('/api/admin/logout', 'POST', { cookies: session.cookies });
  const fresh = await login();
  report.logout = await send('/api/admin/logout', 'POST', { cookies: fresh.cookies, token: fresh.csrf });
  report.logoutReuse = await send('/api/admin/me', 'GET', { cookies: fresh.cookies, token: fresh.csrf });

  const counts = {
    services: await prisma.service.count(),
    projects: await prisma.project.count(),
    posts: await prisma.blogPost.count(),
    testimonials: await prisma.testimonial.count(),
    faqs: await prisma.faq.count(),
    pricing: await prisma.pricingPlan.count(),
    enquiries: await prisma.contactEnquiry.count(),
    skills: await prisma.skill.count(),
  };
  report.counts = counts;

  browser = await puppeteer.launch({
    executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    headless: true,
    defaultViewport: { width: 1280, height: 800 },
    args: ['--no-sandbox', '--disable-gpu'],
  });
  const contextA = await browser.createBrowserContext();
  const contextB = await browser.createBrowserContext();
  const pageA = await contextA.newPage();
  const pageB = await contextB.newPage();
  let dialogs = 0;
  pageA.on('dialog', async (dialog) => { dialogs += 1; await dialog.dismiss(); });
  await pageA.setContent(`<!doctype html><body>${Object.values(report.xss.sanitized).join('')}</body>`);
  await pageA.goto(`${base}/`, { waitUntil: 'domcontentloaded' });
  report.browserDialogs = dialogs;
  await pageA.setViewport({ width: 390, height: 844 });
  report.mobileOverflow = await pageA.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);

  const sign = async (page, password) => {
    await page.setViewport({ width: 1280, height: 800 });
    await page.goto(`${base}/admin`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('input[autocomplete="username"]');
    await page.click('input[autocomplete="username"]', { clickCount: 3 });
    await page.type('input[autocomplete="username"]', email);
    await page.click('input[type="password"]', { clickCount: 3 });
    await page.type('input[type="password"]', password);
    await page.click('button[type="submit"]');
    await page.waitForFunction(() => /blog posts|incorrect|origin|not allowed/i.test(document.body.innerText), { timeout: 15000 });
  };
  const nextPassword = 'SecurityProbe27';
  await sign(pageA, original);
  await sign(pageB, original);
  report.twoBrowsers = await pageA.evaluate(async () => (await fetch('/api/admin/me', { credentials: 'include' })).status)
    + await pageB.evaluate(async () => (await fetch('/api/admin/me', { credentials: 'include' })).status);
  report.adminStat = await pageA.evaluate(() => getComputedStyle(document.querySelector('.admin-stat strong')).color);
  await pageA.evaluate(() => [...document.querySelectorAll('button')].find((button) => button.textContent.trim() === 'Admin Settings').click());
  await pageA.waitForSelector('input[type="password"]');
  await pageA.evaluate((current, next) => {
    const fields = [...document.querySelectorAll('input[type="password"]')];
    const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    [current, next].forEach((value, index) => {
      set.call(fields[index], value);
      fields[index].dispatchEvent(new Event('input', { bubbles: true }));
    });
  }, original, nextPassword);
  await pageA.evaluate(() => [...document.querySelectorAll('button')].find((button) => button.textContent.trim() === 'Update password').click());
  await pageA.waitForFunction(() => /sign in/i.test(document.body.innerText), { timeout: 10000 });
  report.afterChangeA = await pageA.evaluate(async () => (await fetch('/api/admin/me', { credentials: 'include' })).status);
  report.afterChangeB = await pageB.evaluate(async () => (await fetch('/api/admin/me', { credentials: 'include' })).status);
  await sign(pageA, nextPassword);
  await pageA.evaluate(() => [...document.querySelectorAll('button')].find((button) => button.textContent.trim() === 'Admin Settings').click());
  await pageA.waitForSelector('input[type="password"]');
  await pageA.evaluate((current, next) => {
    const fields = [...document.querySelectorAll('input[type="password"]')];
    const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    [current, next].forEach((value, index) => {
      set.call(fields[index], value);
      fields[index].dispatchEvent(new Event('input', { bubbles: true }));
    });
  }, nextPassword, original);
  await pageA.evaluate(() => [...document.querySelectorAll('button')].find((button) => button.textContent.trim() === 'Update password').click());
  await pageA.waitForFunction(() => /sign in/i.test(document.body.innerText), { timeout: 10000 });
  await sign(pageA, original);
  report.passwordRestored = await pageA.evaluate(async () => (await fetch('/api/admin/me', { credentials: 'include' })).status);
} catch (error) {
  report.error = error.message;
} finally {
  if (heroSnapshot) {
    await prisma.hero.update({
      where: { id: 1 },
      data: {
        eyebrow: heroSnapshot.eyebrow,
        heading: heroSnapshot.heading,
        highlight: heroSnapshot.highlight,
        description: heroSnapshot.description,
        portrait: heroSnapshot.portrait,
        backgroundImage: heroSnapshot.backgroundImage,
        ctaText: heroSnapshot.ctaText,
        ctaUrl: heroSnapshot.ctaUrl,
        secondaryText: heroSnapshot.secondaryText,
        secondaryUrl: heroSnapshot.secondaryUrl,
        socials: heroSnapshot.socials || [],
        expertise: heroSnapshot.expertise || [],
      },
    });
  }
  report.heroHeading = (await prisma.hero.findUnique({ where: { id: 1 } }))?.heading || '';
  await cleanup();
  await restoreOriginal();
  report.finalCounts = {
    services: await prisma.service.count(),
    projects: await prisma.project.count(),
    posts: await prisma.blogPost.count(),
    testimonials: await prisma.testimonial.count(),
    faqs: await prisma.faq.count(),
    pricing: await prisma.pricingPlan.count(),
    enquiries: await prisma.contactEnquiry.count(),
    skills: await prisma.skill.count(),
  };
  report.passwordMatches = await bcrypt.compare(original, (await prisma.admin.findUnique({ where: { email } })).passwordHash);
  await prisma.$disconnect();
  if (browser) await browser.close();
}

console.log(JSON.stringify(report, null, 2));
