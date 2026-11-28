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

function cookieHeader(response) {
  return response.headers.getSetCookie().map((cookie) => cookie.split(';')[0]).join('; ');
}

function sum(rows) {
  return (rows || []).reduce((total, row) => total + Number(row.count || 0), 0);
}

const report = {};

try {
  const login = await fetch(`${base}/api/admin/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: base },
    body: JSON.stringify({ email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD }),
  });
  const cookies = cookieHeader(login);
  const dash = await fetch(`${base}/api/admin/dashboard`, { headers: { cookie: cookies } });
  const data = await dash.json();
  const [posts, services, projects, testimonials, enquiries, activity] = await Promise.all([
    prisma.blogPost.groupBy({ by: ['status'], _count: { _all: true } }),
    prisma.service.groupBy({ by: ['status'], _count: { _all: true } }),
    prisma.project.groupBy({ by: ['status'], _count: { _all: true } }),
    prisma.testimonial.groupBy({ by: ['status'], _count: { _all: true } }),
    prisma.contactEnquiry.groupBy({ by: ['status'], _count: { _all: true } }),
    prisma.activityLog.count(),
  ]);
  const total = (rows) => rows.reduce((count, row) => count + row._count._all, 0);
  const body = JSON.stringify(data);
  report.login = login.status;
  report.dashboard = dash.status;
  report.posts = data.counts?.posts === total(posts) && sum(data.charts?.posts) === total(posts);
  report.services = data.counts?.services === total(services) && sum(data.charts?.services) === total(services);
  report.caseStudies = data.counts?.case_studies === total(projects) && sum(data.charts?.caseStudies) === total(projects);
  report.testimonials = data.counts?.testimonials === total(testimonials) && sum(data.charts?.testimonials) === total(testimonials);
  report.enquiries = data.counts?.enquiries === total(enquiries) && sum(data.charts?.enquiriesByStatus) === total(enquiries);
  report.enquiryDates = total(enquiries) === 0 ? data.charts?.enquiriesByDate?.length === 0 : sum(data.charts?.enquiriesByDate) === total(enquiries);
  report.activityCount = data.activity?.length === Math.min(8, activity);
  report.activityHidesAdmin = !data.activity?.some((item) => item.admin || item.email);
  report.labelsUnavailable = Array.isArray(data.unavailable) && data.unavailable.length === 3;
  report.noFabricatedMetric = !/("visitors"|"revenue"|"growthPercent")/.test(body);
  report.draftShown = data.charts?.posts?.some((row) => row.status === 'draft' && row.count === 0) === true;
  report.publishedPosts = data.charts?.posts?.find((row) => row.status === 'published')?.count;
  report.counts = {
    posts: total(posts),
    services: total(services),
    caseStudies: total(projects),
    testimonials: total(testimonials),
    enquiries: total(enquiries),
  };
  console.log(JSON.stringify(report));
} finally {
  await prisma.$disconnect();
}
