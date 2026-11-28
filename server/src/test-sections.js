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

async function exercise(session, name, createBody, updateBody, invalidBody) {
  const created = await send(session, 'POST', `/api/admin/resources/${name}`, createBody);
  const edited = await send(session, 'PUT', `/api/admin/resources/${name}/${created.data.id}`, updateBody);
  const invalid = await send(session, 'POST', `/api/admin/resources/${name}`, invalidBody);
  const moved = await send(session, 'POST', `/api/admin/resources/${name}/reorder`, { ids: [created.data.id] });
  const removed = await send(session, 'DELETE', `/api/admin/resources/${name}/${created.data.id}`);
  const list = await send(session, 'GET', `/api/admin/resources/${name}`);
  return {
    create: created.status,
    edit: edited.status,
    invalid: invalid.status,
    reorder: moved.status,
    delete: removed.status,
    remaining: Array.isArray(list.data) ? list.data.length : null,
    edited,
  };
}

const prisma = new PrismaClient();
await prisma.skill.deleteMany({ where: { name: { startsWith: 'Phase skill' } } });
await prisma.processStep.deleteMany({ where: { title: { startsWith: 'Phase step' } } });
await prisma.faq.deleteMany({ where: { question: { startsWith: 'Phase question' } } });
await prisma.navigationItem.deleteMany({ where: { label: { startsWith: 'Phase nav' } } });
await prisma.pricingPlan.deleteMany({ where: { name: { startsWith: 'Phase plan' } } });

const anon = await fetch(`${base}/api/admin/resources/skills`);
const session = await login();
const report = { unauthorized: anon.status, login: session.status };

const skill = await exercise(
  session,
  'skills',
  { name: `Phase skill ${stamp}`, level_label: 'Test', percentage: 40, is_active: false },
  { name: `Phase skill edited ${stamp}`, level_label: 'Edited', percentage: 55, is_active: true },
  { name: '', percentage: 140 }
);
report.skills = {
  ...skill,
  hidden: skill.edited ? undefined : undefined,
  createStatus: skill.edited.status,
};
const createdSkill = await send(session, 'POST', '/api/admin/resources/skills', {
  name: `Phase skill ${stamp}`,
  percentage: 40,
  is_active: false,
});
report.skills = {
  create: createdSkill.status,
  hidden: createdSkill.data.is_active,
  edit: (await send(session, 'PUT', `/api/admin/resources/skills/${createdSkill.data.id}`, { name: `Phase skill edited ${stamp}`, percentage: 55, is_active: true })).status,
  active: null,
  invalid: skill.invalid,
  reorder: (await send(session, 'POST', '/api/admin/resources/skills/reorder', { ids: [createdSkill.data.id] })).status,
  delete: (await send(session, 'DELETE', `/api/admin/resources/skills/${createdSkill.data.id}`)).status,
  remaining: (await send(session, 'GET', '/api/admin/resources/skills')).data.length,
};
const editedSkill = await prisma.skill.findFirst({ where: { name: { startsWith: 'Phase skill' } } });
report.skills.leftover = Boolean(editedSkill);

const step = await send(session, 'POST', '/api/admin/resources/steps', {
  step_label: '99',
  title: `Phase step ${stamp}`,
  description: 'Temporary',
  deliverables: ['One', 'Two'],
  is_active: true,
});
const stepEdit = await send(session, 'PUT', `/api/admin/resources/steps/${step.data.id}`, {
  title: `Phase step edited ${stamp}`,
  deliverables: ['Only one'],
  is_active: false,
});
report.steps = {
  create: step.status,
  points: step.data.deliverables?.length,
  edit: stepEdit.status,
  hidden: stepEdit.data.is_active,
  invalid: (await send(session, 'POST', '/api/admin/resources/steps', { title: '' })).status,
  delete: (await send(session, 'DELETE', `/api/admin/resources/steps/${step.data.id}`)).status,
  remaining: (await send(session, 'GET', '/api/admin/resources/steps')).data.length,
};

const faq = await send(session, 'POST', '/api/admin/resources/faqs', {
  question: `Phase question ${stamp}`,
  answer: 'Temporary answer',
  is_active: true,
});
report.faqs = {
  create: faq.status,
  edit: (await send(session, 'PUT', `/api/admin/resources/faqs/${faq.data.id}`, { question: `Phase question edited ${stamp}`, answer: 'Updated answer', is_active: false })).status,
  invalid: (await send(session, 'POST', '/api/admin/resources/faqs', { question: 'Missing answer' })).status,
  delete: (await send(session, 'DELETE', `/api/admin/resources/faqs/${faq.data.id}`)).status,
  remaining: (await send(session, 'GET', '/api/admin/resources/faqs')).data.length,
};

const parent = await send(session, 'POST', '/api/admin/resources/navigation', {
  label: `Phase nav parent ${stamp}`,
  url: '/phase-test',
  is_visible: true,
});
const child = await send(session, 'POST', '/api/admin/resources/navigation', {
  label: `Phase nav child ${stamp}`,
  url: '/phase-test-child',
  parent_id: parent.data.id,
  is_visible: false,
});
report.navigation = {
  create: parent.status,
  child: child.status,
  hidden: child.data.is_visible,
  blockedDelete: (await send(session, 'DELETE', `/api/admin/resources/navigation/${parent.data.id}`)).status,
  badUrl: (await send(session, 'POST', '/api/admin/resources/navigation', { label: 'Bad', url: 'javascript:alert(1)' })).status,
  selfParent: (await send(session, 'PUT', `/api/admin/resources/navigation/${parent.data.id}`, { label: parent.data.label, url: parent.data.url, parent_id: parent.data.id })).status,
  deleteChild: (await send(session, 'DELETE', `/api/admin/resources/navigation/${child.data.id}`)).status,
  deleteParent: (await send(session, 'DELETE', `/api/admin/resources/navigation/${parent.data.id}`)).status,
  remaining: (await send(session, 'GET', '/api/admin/resources/navigation')).data.length,
};

const plan = await send(session, 'POST', '/api/admin/pricing', {
  name: `Phase plan ${stamp}`,
  price: '₹1',
  status: 'draft',
  features: [{ feature: 'Included item', included: 1 }, { feature: 'Excluded item', included: 0 }],
});
const planEdit = await send(session, 'PUT', `/api/admin/pricing/${plan.data.id}`, {
  name: `Phase plan edited ${stamp}`,
  price: '₹2',
  status: 'unpublished',
  features: [{ feature: 'Updated item', included: 1 }],
});
report.pricing = {
  create: plan.status,
  features: plan.data.features?.length,
  edit: planEdit.status,
  status: planEdit.data.status,
  featureCount: planEdit.data.features?.length,
  invalid: (await send(session, 'POST', '/api/admin/pricing', { name: 'No price' })).status,
  delete: (await send(session, 'DELETE', `/api/admin/pricing/${plan.data.id}`)).status,
  remaining: (await send(session, 'GET', '/api/admin/pricing')).data.length,
};

await prisma.$disconnect();
console.log(JSON.stringify(report, null, 2));
