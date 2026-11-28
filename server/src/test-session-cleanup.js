import fs from 'node:fs';
import { PrismaClient } from '@prisma/client';

for (const line of fs.readFileSync('.env', 'utf8').split(/\r?\n/)) {
  const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
  if (match && process.env[match[1]] == null) process.env[match[1]] = match[2].replace(/^"|"$/g, '');
}

const prisma = new PrismaClient();
const admin = await prisma.admin.findFirst({ select: { failedLogins: true, lockedUntil: true } });
const active = await prisma.adminSession.count({ where: { revokedAt: null } });
const probes = {
  posts: await prisma.blogPost.count({ where: { slug: 'session-verify-draft' } }),
  services: await prisma.service.count({ where: { slug: 'session-verify-service' } }),
  projects: await prisma.project.count({ where: { slug: 'session-verify-project' } }),
  faqs: await prisma.faq.count({ where: { question: 'Session verify question' } }),
  plans: await prisma.pricingPlan.count({ where: { slug: 'session-verify-plan' } }),
  quotes: await prisma.testimonial.count({ where: { clientName: 'Session verify client' } }),
};
const forgot = await fetch('http://127.0.0.1:3023/api/admin/forgot-password', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ email: 'nobody-check@example.com' }),
});
console.log(JSON.stringify({
  failedLogins: admin.failedLogins,
  locked: Boolean(admin.lockedUntil),
  active,
  probes,
  forgot: forgot.status,
  forgotBody: await forgot.text(),
}));
await prisma.$disconnect();
