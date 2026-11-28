import fs from 'node:fs';
import puppeteer from 'puppeteer-core';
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
const report = {};
const payload = '<p onclick="alert(1)">ok</p><script>alert(1)</script><img src=x onerror=alert(1)>';

async function cleanup() {
  await prisma.service.deleteMany({ where: { slug: 'session-verify-service', title: 'Session verify service' } });
  await prisma.blogPost.deleteMany({ where: { slug: 'session-verify-draft', title: 'Session verify draft' } });
  await prisma.project.deleteMany({ where: { slug: 'session-verify-project', projectName: 'Session verify project' } });
  await prisma.testimonial.deleteMany({ where: { clientName: 'Session verify client' } });
  await prisma.faq.deleteMany({ where: { question: 'Session verify question' } });
  await prisma.pricingPlan.deleteMany({ where: { slug: 'session-verify-plan', name: 'Session verify plan' } });
}

function cookieHeader(response) {
  return response.headers.getSetCookie().map((cookie) => cookie.split(';')[0]).join('; ');
}

async function login() {
  const response = await fetch(`${base}/api/admin/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: base },
    body: JSON.stringify({ email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD }),
  });
  const cookies = cookieHeader(response);
  const csrf = decodeURIComponent((cookies.match(/ak_csrf=([^;]+)/) || [])[1] || '');
  return { status: response.status, cookies, csrf };
}

async function send(session, path, options = {}) {
  const method = options.method || 'GET';
  const headers = { origin: base, cookie: session.cookies, ...(options.headers || {}) };
  if (method !== 'GET') headers['x-csrf-token'] = session.csrf;
  if (options.body) headers['content-type'] = 'application/json';
  const response = await fetch(`${base}${path}`, { ...options, headers, body: options.body ? JSON.stringify(options.body) : undefined });
  const data = await response.json().catch(() => ({}));
  return { status: response.status, data };
}

let browser;
try {
  await cleanup();
  const session = await login();
  report.login = session.status;

  const project = await send(session, '/api/admin/content/projects', { method: 'POST', body: { project_name: 'Session verify project', status: 'draft', description: 'before' } });
  const projectRow = await prisma.project.findUnique({ where: { id: project.data.id }, select: { projectName: true, description: true, status: true } });
  const projectUpdate = await send(session, `/api/admin/content/projects/${project.data.id}`, { method: 'PUT', body: { description: 'after edit' } });
  const projectSaved = await prisma.project.findUnique({ where: { id: project.data.id }, select: { description: true } });
  const projectDelete = await send(session, `/api/admin/content/projects/${project.data.id}`, { method: 'DELETE' });
  report.project = { create: project.status, saved: projectRow, update: projectUpdate.status, edited: projectSaved?.description, delete: projectDelete.status };

  const quote = await send(session, '/api/admin/content/testimonials', { method: 'POST', body: { client_name: 'Session verify client', review: 'before', status: 'draft' } });
  const quoteUpdate = await send(session, `/api/admin/content/testimonials/${quote.data.id}`, { method: 'PUT', body: { review: 'after edit' } });
  const quoteSaved = await prisma.testimonial.findUnique({ where: { id: quote.data.id }, select: { clientName: true, review: true } });
  const quoteDelete = await send(session, `/api/admin/content/testimonials/${quote.data.id}`, { method: 'DELETE' });
  report.testimonial = { create: quote.status, update: quoteUpdate.status, saved: quoteSaved, delete: quoteDelete.status };

  const faq = await send(session, '/api/admin/resources/faqs', { method: 'POST', body: { question: 'Session verify question', answer: 'before', is_active: false } });
  const faqUpdate = await send(session, `/api/admin/resources/faqs/${faq.data.id}`, { method: 'PUT', body: { answer: 'after edit' } });
  const faqSaved = await prisma.faq.findUnique({ where: { id: faq.data.id }, select: { question: true, answer: true, isActive: true } });
  const faqDelete = await send(session, `/api/admin/resources/faqs/${faq.data.id}`, { method: 'DELETE' });
  report.faq = { create: faq.status, update: faqUpdate.status, saved: faqSaved, delete: faqDelete.status };

  const plan = await send(session, '/api/admin/pricing', { method: 'POST', body: { name: 'Session verify plan', price: '1', status: 'draft' } });
  const planUpdate = await send(session, `/api/admin/pricing/${plan.data.id}`, { method: 'PUT', body: { price: '2' } });
  const planSaved = await prisma.pricingPlan.findUnique({ where: { id: plan.data.id }, select: { name: true, price: true, status: true } });
  const planDelete = await send(session, `/api/admin/pricing/${plan.data.id}`, { method: 'DELETE' });
  report.pricing = { create: plan.status, update: planUpdate.status, saved: planSaved, delete: planDelete.status };

  const post = await send(session, '/api/admin/content/posts', { method: 'POST', body: { title: 'Session verify draft', status: 'draft', content: payload } });
  const stored = await prisma.blogPost.findUnique({ where: { id: post.data.id }, select: { content: true, status: true } });
  const hidden = await fetch(`${base}/api/public/blog/session-verify-draft`);
  const published = await send(session, `/api/admin/content/posts/${post.data.id}`, { method: 'PUT', body: { status: 'published', content: stored.content } });
  const visible = await fetch(`${base}/api/public/blog/session-verify-draft`);
  const visibleBody = await visible.json().catch(() => ({}));
  const removed = await send(session, `/api/admin/content/posts/${post.data.id}`, { method: 'DELETE' });
  report.xss = {
    create: post.status,
    stored: stored.content,
    draftPublic: hidden.status,
    publish: published.status,
    publicStatus: visible.status,
    publicContent: visibleBody.content || '',
    quotedHandlerRemoved: !String(stored.content).includes('onclick'),
    scriptRemoved: !String(stored.content).includes('<script') && !String(visibleBody.content || '').includes('<script'),
    unquotedHandlerRemoved: !String(stored.content).includes('onerror') && !String(visibleBody.content || '').includes('onerror'),
    delete: removed.status,
  };

  await send(session, '/api/admin/logout', { method: 'POST' });

  browser = await puppeteer.launch({
    executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    headless: true,
    defaultViewport: { width: 1280, height: 800 },
    args: ['--no-sandbox', '--disable-gpu'],
  });
  const page = await browser.newPage();
  await page.goto(`${base}/admin`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.btn-orange');
  report.adminButton = await page.evaluate(() => ({
    theme: document.documentElement.getAttribute('data-theme'),
    button: getComputedStyle(document.querySelector('.btn-orange')).backgroundColor,
    buttonText: getComputedStyle(document.querySelector('.btn-orange')).color,
  }));
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#navbar');
  report.nav = await page.evaluate(async () => {
    const button = document.querySelector('button[aria-label="Toggle dark/light theme"]');
    const read = () => ({
      theme: document.documentElement.getAttribute('data-theme'),
      nav: getComputedStyle(document.querySelector('#navbar')).backgroundColor,
      logo: getComputedStyle(document.querySelector('.nav-logo, .nav-logo-text')).color,
    });
    const light = read();
    button.click();
    await new Promise((resolve) => setTimeout(resolve, 800));
    const dark = read();
    button.click();
    await new Promise((resolve) => setTimeout(resolve, 800));
    return { light, dark, restored: document.documentElement.getAttribute('data-theme') };
  });

  const terminals = 'C:\\Users\\Priya Sharma\\.cursor\\projects\\c-Users-Priya-Sharma-Anirudh-Kumar\\terminals';
  let serverLog = '';
  if (fs.existsSync(terminals)) {
    for (const name of fs.readdirSync(terminals)) {
      if (!name.endsWith('.txt')) continue;
      const text = fs.readFileSync(`${terminals}\\${name}`, 'utf8');
      if (text.includes('next start -p 3023')) serverLog += `\n${text}`;
    }
  }
  report.serverLogChecked = serverLog.length > 0;
  report.serverLogHasTempPassword = serverLog.includes('VerifySession27');
  report.serverLogHasPassword = Boolean(process.env.ADMIN_PASSWORD) && serverLog.includes(process.env.ADMIN_PASSWORD);
} catch (error) {
  report.error = error.message;
} finally {
  await cleanup();
  report.counts = {
    services: await prisma.service.count(),
    projects: await prisma.project.count(),
    posts: await prisma.blogPost.count(),
    testimonials: await prisma.testimonial.count(),
    faqs: await prisma.faq.count(),
    pricing: await prisma.pricingPlan.count(),
    enquiries: await prisma.contactEnquiry.count(),
  };
  await prisma.$disconnect();
  if (browser) await browser.close();
}

console.log(JSON.stringify(report, null, 2));
