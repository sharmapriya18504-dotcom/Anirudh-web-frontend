import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const counts = {
  admins: await prisma.admin.count(),
  profiles: await prisma.profile.count(),
  services: await prisma.service.count(),
  projects: await prisma.project.count(),
  posts: await prisma.blogPost.count(),
  categories: await prisma.category.count(),
  tags: await prisma.tag.count(),
  testimonials: await prisma.testimonial.count(),
  enquiries: await prisma.contactEnquiry.count(),
  media: await prisma.media.count(),
  contactSettings: await prisma.contactSetting.count(),
  footerSettings: await prisma.footerSetting.count(),
  appearance: await prisma.appearanceSetting.count(),
  seoPages: await prisma.seoPage.count(),
};

const migrations = await prisma.$queryRaw`SELECT migration_name FROM _prisma_migrations`;
console.log(JSON.stringify({ counts, migrations: migrations.map((row) => row.migration_name) }, null, 2));
await prisma.$disconnect();
