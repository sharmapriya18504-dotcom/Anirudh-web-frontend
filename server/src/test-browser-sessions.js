import fs from 'node:fs';
import puppeteer from 'puppeteer-core';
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
const nextPassword = 'VerifySession27';
const prisma = new PrismaClient();
const report = {};

function cookieValue(cookies, name) {
  return cookies.find((cookie) => cookie.name === name)?.value || '';
}

async function restoreOriginal() {
  const admin = await prisma.admin.findUnique({ where: { email } });
  if (!admin) return;
  if (!(await bcrypt.compare(original, admin.passwordHash))) {
    await prisma.admin.update({
      where: { id: admin.id },
      data: { passwordHash: await bcrypt.hash(original, 12), failedLogins: 0, lockedUntil: null },
    });
  } else if (admin.lockedUntil || admin.failedLogins) {
    await prisma.admin.update({ where: { id: admin.id }, data: { failedLogins: 0, lockedUntil: null } });
  }
  await prisma.adminSession.updateMany({ where: { adminId: admin.id, revokedAt: null }, data: { revokedAt: new Date() } });
}

async function removeProbeRows() {
  await prisma.service.deleteMany({ where: { slug: 'session-verify-service', title: 'Session verify service' } });
  await prisma.blogPost.deleteMany({ where: { slug: 'session-verify-draft', title: 'Session verify draft' } });
}

async function openAdmin(page) {
  await page.goto(`${base}/admin`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.querySelector('.admin-heading') || document.querySelector('h1')?.textContent === 'Sign in', { timeout: 15000 });
}

async function signIn(page, password) {
  await openAdmin(page);
  if (await page.$('.admin-heading')) return;
  await page.waitForSelector('input[autocomplete="username"]', { timeout: 10000 });
  await page.click('input[autocomplete="username"]', { clickCount: 3 });
  await page.keyboard.press('Backspace');
  await page.type('input[autocomplete="username"]', email);
  await page.click('input[type="password"]', { clickCount: 3 });
  await page.keyboard.press('Backspace');
  await page.type('input[type="password"]', password);
  await page.click('button[type="submit"]');
  await page.waitForFunction(() => document.querySelector('.admin-heading') || !document.querySelector('.admin-error'), { timeout: 15000 });
  await page.waitForFunction(() => document.querySelector('.admin-heading') || document.querySelector('.admin-error'), { timeout: 15000 });
}

async function apiStatus(page, path, options = {}) {
  return page.evaluate(async (url, options) => {
    const response = await fetch(url, { credentials: 'include', ...options });
    return response.status;
  }, `${base}${path}`, options);
}

async function clickText(page, text) {
  await page.evaluate((label) => {
    const button = [...document.querySelectorAll('button')].find((item) => item.textContent.trim() === label);
    if (!button) throw new Error(`missing ${label}`);
    button.click();
  }, text);
}

async function fillPasswords(page, current, next) {
  await page.evaluate((current, next) => {
    const fields = [...document.querySelectorAll('input[type="password"]')];
    const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    [current, next].forEach((value, index) => {
      set.call(fields[index], value);
      fields[index].dispatchEvent(new Event('input', { bubbles: true }));
    });
  }, current, next);
}

async function sessionId(page, current) {
  const data = await page.evaluate(async () => {
    const response = await fetch('/api/admin/sessions', { credentials: 'include' });
    return response.json();
  });
  return data.sessions.find((item) => item.current === current)?.id || null;
}

let browser;
let pageA;
try {
  const admin = await prisma.admin.findUnique({ where: { email } });
  await prisma.adminSession.updateMany({ where: { adminId: admin.id, revokedAt: null }, data: { revokedAt: new Date() } });

  browser = await puppeteer.launch({
    executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    headless: true,
    defaultViewport: { width: 1280, height: 800 },
    args: ['--no-sandbox', '--disable-gpu'],
  });

  const contextA = await browser.createBrowserContext();
  const contextB = await browser.createBrowserContext();
  const contextPublic = await browser.createBrowserContext();
  pageA = await contextA.newPage();
  const pageB = await contextB.newPage();
  const pagePublic = await contextPublic.newPage();

  await openAdmin(pageA);
  report.loginForm = await pageA.evaluate(() => document.querySelector('h1')?.textContent === 'Sign in' && !document.querySelector('.admin-heading'));
  report.loggedOutDashboard = await apiStatus(pageA, '/api/admin/dashboard');
  report.loggedOutServices = await apiStatus(pageA, '/api/admin/content/services');
  report.loggedOutSessions = await apiStatus(pageA, '/api/admin/sessions');

  await pageA.type('input[autocomplete="username"]', email);
  await pageA.type('input[type="password"]', 'wrong-password');
  await pageA.click('button[type="submit"]');
  await pageA.waitForFunction(() => /incorrect/.test(document.body.innerText), { timeout: 10000 });
  report.invalidLogin = await pageA.evaluate(() => document.body.innerText.includes('ID or password is incorrect.'));

  await signIn(pageA, original);
  await signIn(pageB, original);
  report.browserA = await apiStatus(pageA, '/api/admin/me');
  report.browserB = await apiStatus(pageB, '/api/admin/me');
  const cookiesA = await pageA.cookies();
  const cookiesB = await pageB.cookies();
  const adminA = cookiesA.find((cookie) => cookie.name === 'ak_admin');
  const adminB = cookiesB.find((cookie) => cookie.name === 'ak_admin');
  report.independent = Boolean(adminA && adminB && adminA.value !== adminB.value);
  report.cookieFlags = {
    httpOnly: adminA?.httpOnly === true,
    sameSite: adminA?.sameSite || '',
    secure: adminA?.secure === true,
  };

  report.colors = await pageA.evaluate(() => ({
    side: getComputedStyle(document.querySelector('.admin-side')).backgroundColor,
    brand: getComputedStyle(document.querySelector('.admin-brand span')).color,
    stat: getComputedStyle(document.querySelector('.admin-stat strong')).color,
    canvas: getComputedStyle(document.querySelector('.admin-root')).backgroundColor,
    card: getComputedStyle(document.querySelector('.admin-card')).backgroundColor,
  }));
  report.adminThemeToggle = await pageA.evaluate(() => Boolean(document.querySelector('.admin-theme-switch')));

  await pagePublic.goto(base, { waitUntil: 'domcontentloaded' });
  await pagePublic.waitForSelector('button[aria-label="Toggle dark/light theme"]', { timeout: 15000 });
  report.publicTheme = await pagePublic.evaluate(async () => {
    const button = document.querySelector('button[aria-label="Toggle dark/light theme"]');
    const before = document.documentElement.getAttribute('data-theme');
    const navBefore = getComputedStyle(document.querySelector('#navbar, nav')).backgroundColor;
    button.click();
    await new Promise((resolve) => setTimeout(resolve, 300));
    const after = document.documentElement.getAttribute('data-theme');
    const navAfter = getComputedStyle(document.querySelector('#navbar, nav')).backgroundColor;
    button.click();
    await new Promise((resolve) => setTimeout(resolve, 300));
    return { before, navBefore, after, navAfter, restored: document.documentElement.getAttribute('data-theme') };
  });

  const dash = await pageA.evaluate(async () => {
    const response = await fetch('/api/admin/dashboard', { credentials: 'include' });
    return response.json();
  });
  const [posts, published, drafts, projects, services, testimonials, enquiries, fresh] = await Promise.all([
    prisma.blogPost.count(),
    prisma.blogPost.count({ where: { status: 'published' } }),
    prisma.blogPost.count({ where: { status: 'draft' } }),
    prisma.project.count(),
    prisma.service.count(),
    prisma.testimonial.count(),
    prisma.contactEnquiry.count(),
    prisma.contactEnquiry.count({ where: { status: 'new' } }),
  ]);
  report.dashboard = {
    api: dash.counts,
    db: { posts, published, drafts, projects, services, testimonials, enquiries, fresh },
  };
  report.dashboardMatches = dash.counts?.posts === posts
    && dash.counts?.published_posts === published
    && dash.counts?.draft_posts === drafts
    && dash.counts?.case_studies === projects
    && dash.counts?.services === services
    && dash.counts?.testimonials === testimonials
    && dash.counts?.enquiries === enquiries
    && dash.counts?.new_enquiries === fresh;

  await clickText(pageA, 'Admin Settings');
  await pageA.waitForFunction(() => document.body.innerText.includes('This device') && document.body.innerText.includes('Other device'), { timeout: 10000 });
  const idA = await sessionId(pageA, true);
  const idB = await sessionId(pageA, false);
  await pageA.evaluate(() => {
    const row = [...document.querySelectorAll('p')].find((item) => item.textContent.includes('Other device'));
    [...row.querySelectorAll('button')].find((button) => button.textContent.trim() === 'Log out').click();
  });
  await pageB.waitForFunction(async () => (await fetch('/api/admin/me', { credentials: 'include' })).status === 401, { timeout: 10000 });
  report.individualA = await apiStatus(pageA, '/api/admin/me');
  report.individualB = await apiStatus(pageB, '/api/admin/me');
  report.individualReuse = await apiStatus(pageB, '/api/admin/dashboard');
  report.individualRevoked = Boolean((await prisma.adminSession.findUnique({ where: { id: idB } })).revokedAt);
  report.individualAOpen = (await prisma.adminSession.findUnique({ where: { id: idA } })).revokedAt == null;

  await signIn(pageB, original);
  const allA = await sessionId(pageA, true);
  const allB = await sessionId(pageB, true);
  const cookiesBeforeAllA = await pageA.cookies();
  const cookiesBeforeAllB = await pageB.cookies();
  await clickText(pageA, 'Log out all devices');
  await pageA.waitForFunction(() => document.querySelector('h1')?.textContent === 'Sign in', { timeout: 10000 });
  report.allA = await apiStatus(pageA, '/api/admin/me');
  report.allB = await apiStatus(pageB, '/api/admin/pricing');
  await pageA.setCookie(...cookiesBeforeAllA);
  await pageB.setCookie(...cookiesBeforeAllB);
  report.allReuseA = await apiStatus(pageA, '/api/admin/dashboard');
  report.allReuseB = await apiStatus(pageB, '/api/admin/content/posts');
  report.allRevoked = Boolean((await prisma.adminSession.findUnique({ where: { id: allA } })).revokedAt)
    && Boolean((await prisma.adminSession.findUnique({ where: { id: allB } })).revokedAt);

  await signIn(pageA, original);
  const expiredId = await sessionId(pageA, true);
  await prisma.adminSession.update({ where: { id: expiredId }, data: { expiresAt: new Date(Date.now() - 1000) } });
  report.expired = await apiStatus(pageA, '/api/admin/me');
  report.expiredRevoked = Boolean((await prisma.adminSession.findUnique({ where: { id: expiredId } })).revokedAt);

  await signIn(pageA, original);
  const idleId = await sessionId(pageA, true);
  await prisma.adminSession.update({ where: { id: idleId }, data: { lastSeenAt: new Date(Date.now() - 3 * 60 * 60 * 1000) } });
  report.idle = await apiStatus(pageA, '/api/admin/content/services');
  report.idleRevoked = Boolean((await prisma.adminSession.findUnique({ where: { id: idleId } })).revokedAt);

  await signIn(pageA, original);
  await signIn(pageB, original);
  await clickText(pageA, 'Admin Settings');
  await pageA.waitForSelector('input[type="password"]');
  await fillPasswords(pageA, original, 'shortpass');
  await clickText(pageA, 'Update password');
  await pageA.waitForFunction(() => /at least 8/.test(document.body.innerText), { timeout: 10000 });
  report.weakPassword = await pageA.evaluate(() => document.body.innerText.includes('Use at least 8 characters with a letter and a number.'));
  report.weakStillSignedIn = await apiStatus(pageA, '/api/admin/me');

  await fillPasswords(pageA, 'wrong-password', nextPassword);
  await clickText(pageA, 'Update password');
  await pageA.waitForFunction(() => /Current password is incorrect/.test(document.body.innerText), { timeout: 10000 });
  report.wrongCurrent = true;
  report.wrongCurrentStillSignedIn = await apiStatus(pageA, '/api/admin/me');
  report.csrfPassword = await pageA.evaluate(async () => {
    const response = await fetch('/api/admin/change-password', {
      method: 'POST',
      credentials: 'include',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ currentPassword: 'x', password: 'VerifySession27' }),
    });
    return response.status;
  });

  const changeA = await sessionId(pageA, true);
  const changeB = await sessionId(pageB, true);
  const oldA = await pageA.cookies();
  const oldB = await pageB.cookies();
  await fillPasswords(pageA, original, nextPassword);
  await clickText(pageA, 'Update password');
  await pageA.waitForFunction(() => document.querySelector('h1')?.textContent === 'Sign in', { timeout: 10000 });
  report.changeA = await apiStatus(pageA, '/api/admin/me');
  report.changeB = await apiStatus(pageB, '/api/admin/me');
  report.changeProtected = await apiStatus(pageB, '/api/admin/dashboard');
  await pageA.setCookie(...oldA);
  await pageB.setCookie(...oldB);
  report.oldCookieA = await apiStatus(pageA, '/api/admin/me');
  report.oldCookieB = await apiStatus(pageB, '/api/admin/pricing');
  report.changeRevoked = Boolean((await prisma.adminSession.findUnique({ where: { id: changeA } })).revokedAt)
    && Boolean((await prisma.adminSession.findUnique({ where: { id: changeB } })).revokedAt);

  await signIn(pageA, original);
  report.oldPasswordRejected = await pageA.evaluate(() => document.body.innerText.includes('ID or password is incorrect.'));
  await signIn(pageA, nextPassword);
  report.newPasswordAccepted = await apiStatus(pageA, '/api/admin/me');
  await clickText(pageA, 'Admin Settings');
  await pageA.waitForSelector('input[type="password"]');
  await fillPasswords(pageA, nextPassword, original);
  await clickText(pageA, 'Update password');
  await pageA.waitForFunction(() => document.querySelector('h1')?.textContent === 'Sign in', { timeout: 10000 });
  await signIn(pageA, original);
  report.originalRestored = await apiStatus(pageA, '/api/admin/me');

  const kept = await pageA.cookies();
  await clickText(pageA, 'Sign out');
  await pageA.waitForFunction(() => document.querySelector('h1')?.textContent === 'Sign in', { timeout: 10000 });
  report.logout = await apiStatus(pageA, '/api/admin/me');
  await pageA.setCookie(...kept);
  report.logoutReuse = await apiStatus(pageA, '/api/admin/dashboard');
  await signIn(pageA, original);

  report.crud = await pageA.evaluate(async () => {
    const csrf = decodeURIComponent((document.cookie.match(/(?:^|; )ak_csrf=([^;]+)/) || [])[1] || '');
    const headers = { 'content-type': 'application/json', 'x-csrf-token': csrf };
    const created = await fetch('/api/admin/content/services', {
      method: 'POST',
      credentials: 'include',
      headers,
      body: JSON.stringify({ title: 'Session verify service', status: 'draft', summary: 'before' }),
    });
    const row = await created.json();
    const updated = await fetch(`/api/admin/content/services/${row.id}`, {
      method: 'PUT',
      credentials: 'include',
      headers,
      body: JSON.stringify({ summary: 'after edit' }),
    });
    return { create: created.status, id: row.id, update: updated.status };
  });
  const saved = report.crud.id
    ? await prisma.service.findUnique({ where: { id: report.crud.id }, select: { title: true, summary: true, status: true } })
    : null;
  report.crudSaved = saved;
  if (report.crud.id) {
    report.crud.delete = await pageA.evaluate(async (id) => {
      const csrf = decodeURIComponent((document.cookie.match(/(?:^|; )ak_csrf=([^;]+)/) || [])[1] || '');
      const response = await fetch(`/api/admin/content/services/${id}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: { 'x-csrf-token': csrf },
      });
      return response.status;
    }, report.crud.id);
  }
  report.servicesLeft = await prisma.service.count();

  report.csrfWrite = await pageA.evaluate(async () => {
    const response = await fetch('/api/admin/content/services', {
      method: 'POST',
      credentials: 'include',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ title: 'Session verify service', status: 'draft' }),
    });
    const data = await response.json().catch(() => ({}));
    if (response.status === 201 && data.id) {
      const csrf = decodeURIComponent((document.cookie.match(/(?:^|; )ak_csrf=([^;]+)/) || [])[1] || '');
      await fetch(`/api/admin/content/services/${data.id}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: { 'x-csrf-token': csrf },
      });
    }
    return response.status;
  });

  report.xss = await pageA.evaluate(async () => {
    const csrf = decodeURIComponent((document.cookie.match(/(?:^|; )ak_csrf=([^;]+)/) || [])[1] || '');
    const headers = { 'content-type': 'application/json', 'x-csrf-token': csrf };
    const created = await fetch('/api/admin/content/posts', {
      method: 'POST',
      credentials: 'include',
      headers,
      body: JSON.stringify({
        title: 'Session verify draft',
        status: 'draft',
        content: '<p onclick="alert(1)">ok</p><script>alert(1)</script>',
      }),
    });
    const data = await created.json();
    const hidden = await fetch(`/api/public/blog/${data.slug || 'session-verify-draft'}`);
    const published = await fetch(`/api/admin/content/posts/${data.id}`, {
      method: 'PUT',
      credentials: 'include',
      headers,
      body: JSON.stringify({ status: 'published' }),
    });
    const visible = await fetch(`/api/public/blog/${data.slug || 'session-verify-draft'}`);
    const body = await visible.json().catch(() => ({}));
    const removed = await fetch(`/api/admin/content/posts/${data.id}`, {
      method: 'DELETE',
      credentials: 'include',
      headers: { 'x-csrf-token': csrf },
    });
    return {
      create: created.status,
      draftPublic: hidden.status,
      publish: published.status,
      publicStatus: visible.status,
      publicHasScript: String(body.content || '').includes('<script') || String(body.content || '').includes('onclick'),
      publicContent: body.content || '',
      delete: removed.status,
    };
  });
  report.postsLeft = await prisma.blogPost.count();

  const limitStatuses = [];
  for (let attempt = 0; attempt < 9; attempt += 1) {
    const response = await fetch(`${base}/api/admin/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: base, 'x-forwarded-for': '203.0.113.44' },
      body: JSON.stringify({ email: 'nobody-check@example.com', password: 'wrong-password' }),
    });
    limitStatuses.push(response.status);
  }
  report.rateLimit = limitStatuses;

  const logs = await prisma.activityLog.findMany({
    where: { action: { in: ['login', 'login-failed', 'logout', 'change-password', 'session-revoke', 'session-revoke-all'] } },
    orderBy: { id: 'desc' },
    take: 30,
  });
  const logText = JSON.stringify(logs);
  report.passwordInLogs = logText.includes(nextPassword) || logText.includes(original);
  report.tokenInLogs = /tokenHash|ak_admin=/.test(logText);
  const hash = (await prisma.admin.findUnique({ where: { email } })).passwordHash;
  report.hashFormat = hash.startsWith('$2');
  report.hashMatches = await bcrypt.compare(original, hash);
  report.hashIsPlain = hash === original;
  report.cookieSampleLeaked = cookieValue(oldA, 'ak_admin').length > 0 && logText.includes(cookieValue(oldA, 'ak_admin'));
} catch (error) {
  report.error = error.message;
  if (pageA) {
    report.pageText = await pageA.evaluate(() => document.body.innerText.slice(0, 900)).catch(() => '');
  }
} finally {
  await removeProbeRows();
  await restoreOriginal();
  const admin = await prisma.admin.findUnique({ where: { email } });
  report.finalHashMatches = admin ? await bcrypt.compare(original, admin.passwordHash) : false;
  report.activeSessions = admin
    ? await prisma.adminSession.count({ where: { adminId: admin.id, revokedAt: null } })
    : null;
  report.servicesLeft = await prisma.service.count();
  report.postsLeft = await prisma.blogPost.count();
  await prisma.$disconnect();
  if (browser) await browser.close();
}

console.log(JSON.stringify(report, null, 2));
