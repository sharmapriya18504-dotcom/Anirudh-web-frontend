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
let profileSnapshot = null;
let contactSnapshot = null;
let appearanceSnapshot = null;
let interactionSnapshot = null;

function cookiesOf(response) {
  return response.headers.getSetCookie().map((cookie) => cookie.split(';')[0]).join('; ');
}

async function login() {
  const response = await fetch(`${base}/api/admin/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: base },
    body: JSON.stringify({ email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD }),
  });
  const cookies = cookiesOf(response);
  const csrf = decodeURIComponent((cookies.match(/ak_csrf=([^;]+)/) || [])[1] || '');
  return { status: response.status, cookies, csrf };
}

async function send(session, path, method, body) {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: {
      origin: base,
      cookie: session.cookies,
      'content-type': 'application/json',
      'x-csrf-token': session.csrf,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  return { status: response.status, data };
}

async function cleanup() {
  const post = await prisma.blogPost.findFirst({ where: { slug: 'security-probe-taxonomy', title: 'Security probe taxonomy' } });
  if (post) await prisma.blogPost.delete({ where: { id: post.id } });
  const category = await prisma.category.findUnique({ where: { slug: 'security-probe-category' } });
  if (category) {
    const uses = await prisma.blogPost.count({ where: { categoryId: category.id } });
    if (uses === 0) await prisma.category.delete({ where: { id: category.id } });
  }
  const tag = await prisma.tag.findUnique({ where: { slug: 'securityprobetag' } });
  if (tag) {
    const uses = await prisma.blogPostTag.count({ where: { tagId: tag.id } });
    if (uses === 0) await prisma.tag.delete({ where: { id: tag.id } });
  }
  await prisma.processStep.deleteMany({ where: { title: 'Security probe step' } });
  await prisma.navigationItem.deleteMany({ where: { label: 'Security probe link' } });
}

try {
  await cleanup();
  const session = await login();
  report.login = session.status;

  const created = await send(session, '/api/admin/content/posts', 'POST', {
    title: 'Security probe taxonomy',
    status: 'draft',
    category: 'Security probe category',
    tags: 'securityprobetag',
    content: '<h2>Kept</h2><svg><script>alert(1)</script></svg><a href="javascript:alert(1)">x</a>',
  });
  const stored = created.data?.id
    ? await prisma.blogPost.findUnique({
      where: { id: created.data.id },
      include: { category: true, tags: { include: { tag: true } } },
    })
    : null;
  const reread = stored
    ? await send(session, `/api/admin/content/posts/${stored.id}`, 'GET')
    : { status: 0, data: {} };
  report.taxonomy = {
    create: created.status,
    category: stored?.category?.name || '',
    tag: stored?.tags?.[0]?.tag?.name || '',
    content: stored?.content || '',
    reread: reread.status,
    rereadTitle: reread.data?.title || '',
  };
  if (stored) await send(session, `/api/admin/content/posts/${stored.id}`, 'DELETE');

  const step = await send(session, '/api/admin/resources/steps', 'POST', { title: 'Security probe step', description: 'before', is_active: false });
  const stepEdit = step.data?.id
    ? await send(session, `/api/admin/resources/steps/${step.data.id}`, 'PUT', { description: 'after edit' })
    : { status: 0 };
  const stepRow = step.data?.id
    ? await prisma.processStep.findUnique({ where: { id: step.data.id }, select: { title: true, description: true } })
    : null;
  if (step.data?.id) await send(session, `/api/admin/resources/steps/${step.data.id}`, 'DELETE');
  report.step = { create: step.status, update: stepEdit.status, saved: stepRow };

  const link = await send(session, '/api/admin/resources/navigation', 'POST', { label: 'Security probe link', url: '/security-probe', is_visible: false });
  const linkEdit = link.data?.id
    ? await send(session, `/api/admin/resources/navigation/${link.data.id}`, 'PUT', { url: '/security-probe-edited' })
    : { status: 0 };
  const linkRow = link.data?.id
    ? await prisma.navigationItem.findUnique({ where: { id: link.data.id }, select: { label: true, url: true } })
    : null;
  if (link.data?.id) await send(session, `/api/admin/resources/navigation/${link.data.id}`, 'DELETE');
  report.navigation = { create: link.status, update: linkEdit.status, saved: linkRow };

  profileSnapshot = await prisma.profile.findUnique({ where: { id: 1 } });
  const profileWrite = await send(session, '/api/admin/site/profile', 'PUT', {
    heading: profileSnapshot.heading,
    description: profileSnapshot.description,
    image: profileSnapshot.image,
    bullets: profileSnapshot.bullets || [],
    experience: profileSnapshot.experience,
    location: profileSnapshot.location,
    socials: profileSnapshot.socials || [],
  });
  const profileAfter = await prisma.profile.findUnique({ where: { id: 1 } });
  report.profile = { status: profileWrite.status, headingMatches: profileAfter.heading === profileSnapshot.heading };

  contactSnapshot = await prisma.contactSetting.findUnique({ where: { id: 1 } });
  const contactWrite = await send(session, '/api/admin/settings/contact', 'PUT', {
    phone: contactSnapshot.phone,
    email: contactSnapshot.email,
    whatsapp: contactSnapshot.whatsapp,
    location: contactSnapshot.location,
    hours: contactSnapshot.hours,
    socials: contactSnapshot.socials || [],
    formLabels: contactSnapshot.formLabels || {},
    ctaText: contactSnapshot.ctaText,
  });
  const contactAfter = await prisma.contactSetting.findUnique({ where: { id: 1 } });
  report.contact = { status: contactWrite.status, phoneMatches: contactAfter.phone === contactSnapshot.phone };

  appearanceSnapshot = await prisma.appearanceSetting.findUnique({ where: { id: 1 } });
  const appearanceWrite = await send(session, '/api/admin/settings/appearance', 'PUT', {
    accent: appearanceSnapshot.accent,
    logo: appearanceSnapshot.logo,
    favicon: appearanceSnapshot.favicon,
    lightBg: appearanceSnapshot.lightBg,
    darkBg: appearanceSnapshot.darkBg,
    font: appearanceSnapshot.font,
    buttonRadius: appearanceSnapshot.buttonRadius,
  });
  report.appearance = { status: appearanceWrite.status, accent: (await prisma.appearanceSetting.findUnique({ where: { id: 1 } })).accent };

  interactionSnapshot = await prisma.interactionSetting.findUnique({ where: { id: 1 } });
  const interactionWrite = await send(session, '/api/admin/settings/interaction', 'PUT', {
    animationsEnabled: interactionSnapshot.animationsEnabled,
    animationStyle: interactionSnapshot.animationStyle,
    intensity: interactionSnapshot.intensity,
    hoverEnabled: interactionSnapshot.hoverEnabled,
    scrollReveal: interactionSnapshot.scrollReveal,
    soundEnabled: interactionSnapshot.soundEnabled,
    soundVolume: interactionSnapshot.soundVolume,
    soundUrl: interactionSnapshot.soundUrl,
  });
  const interactionAfter = await prisma.interactionSetting.findUnique({ where: { id: 1 } });
  report.interaction = {
    status: interactionWrite.status,
    soundMatches: interactionAfter.soundEnabled === interactionSnapshot.soundEnabled,
  };

  const browser = await puppeteer.launch({
    executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    headless: true,
    defaultViewport: { width: 1280, height: 800 },
    args: ['--no-sandbox', '--disable-gpu'],
  });
  const page = await browser.newPage();
  const messages = [];
  page.on('pageerror', (error) => messages.push(`pageerror ${error.message}`));
  page.on('console', (entry) => {
    if (entry.type() === 'error') messages.push(entry.text());
  });
  await page.goto(`${base}/`, { waitUntil: 'networkidle0' });
  await page.goto(`${base}/admin`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('h1');
  report.browser = { errors: messages, adminTitle: await page.$eval('h1', (node) => node.textContent) };
  await browser.close();
  await send(session, '/api/admin/logout', 'POST', {});
} catch (error) {
  report.error = error.message;
} finally {
  if (profileSnapshot) {
    await prisma.profile.update({
      where: { id: 1 },
      data: {
        heading: profileSnapshot.heading,
        description: profileSnapshot.description,
        image: profileSnapshot.image,
        bullets: profileSnapshot.bullets || [],
        experience: profileSnapshot.experience,
        location: profileSnapshot.location,
        socials: profileSnapshot.socials || [],
      },
    });
  }
  if (contactSnapshot) {
    await prisma.contactSetting.update({
      where: { id: 1 },
      data: {
        phone: contactSnapshot.phone,
        email: contactSnapshot.email,
        whatsapp: contactSnapshot.whatsapp,
        location: contactSnapshot.location,
        hours: contactSnapshot.hours,
        socials: contactSnapshot.socials || [],
        formLabels: contactSnapshot.formLabels || {},
        ctaText: contactSnapshot.ctaText,
      },
    });
  }
  if (appearanceSnapshot) {
    await prisma.appearanceSetting.update({
      where: { id: 1 },
      data: {
        accent: appearanceSnapshot.accent,
        logo: appearanceSnapshot.logo,
        favicon: appearanceSnapshot.favicon,
        lightBg: appearanceSnapshot.lightBg,
        darkBg: appearanceSnapshot.darkBg,
        font: appearanceSnapshot.font,
        buttonRadius: appearanceSnapshot.buttonRadius,
      },
    });
  }
  if (interactionSnapshot) {
    await prisma.interactionSetting.update({
      where: { id: 1 },
      data: {
        animationsEnabled: interactionSnapshot.animationsEnabled,
        animationStyle: interactionSnapshot.animationStyle,
        intensity: interactionSnapshot.intensity,
        hoverEnabled: interactionSnapshot.hoverEnabled,
        scrollReveal: interactionSnapshot.scrollReveal,
        soundEnabled: interactionSnapshot.soundEnabled,
        soundVolume: interactionSnapshot.soundVolume,
        soundUrl: interactionSnapshot.soundUrl,
      },
    });
  }
  await cleanup();
  report.counts = {
    posts: await prisma.blogPost.count(),
    categories: await prisma.category.count(),
    tags: await prisma.tag.count(),
    steps: await prisma.processStep.count(),
    navigation: await prisma.navigationItem.count(),
    enquiries: await prisma.contactEnquiry.count(),
  };
  await prisma.$disconnect();
}
console.log(JSON.stringify(report, null, 2));
