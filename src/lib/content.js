import { prisma } from './prisma.js';
import { sanitizeRichText } from './sanitizeHtml.js';

function fail(status, message) {
  const error = new Error(message);
  error.status = status;
  throw error;
}

function text(value, max = 500) {
  if (value == null) return null;
  const clean = String(value).replace(/\u0000/g, '').trim();
  return clean ? clean.slice(0, max) : null;
}

function richText(value, max = 200000) {
  return sanitizeRichText(value, max);
}

function slugify(value) {
  const slug = String(value || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 180);
  return slug || 'item';
}

function integer(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.round(number) : fallback;
}

function flag(value) {
  return value === true || value === 1 || value === '1' || value === 'true';
}

function pick(body, ...names) {
  for (const name of names) {
    if (body && body[name] !== undefined) return body[name];
  }
  return undefined;
}

function oneOf(value, allowed, fallback) {
  return allowed.includes(value) ? value : fallback;
}

function stringList(value) {
  if (!Array.isArray(value)) return [];
  return value.map((item) => text(item, 180)).filter(Boolean);
}

function when(value) {
  if (value == null || value === '') return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) fail(400, 'Publish date is not valid.');
  return date;
}

export async function recordActivity(admin, action, entity, entityId, detail) {
  await prisma.activityLog.create({
    data: {
      adminId: admin.id,
      action,
      entity,
      entityId: entityId == null ? null : String(entityId),
      detail: detail ? String(detail).slice(0, 500) : null,
    },
  });
}

function serviceData(body, current = {}) {
  const title = text(pick(body, 'title') ?? current.title, 180);
  if (!title) fail(400, 'Title is required.');
  return {
    title,
    slug: slugify(pick(body, 'slug') || title),
    summary: text(pick(body, 'summary'), 500),
    description: text(pick(body, 'description'), 4000),
    details: stringList(pick(body, 'details') ?? current.details),
    image: text(pick(body, 'image'), 500),
    icon: text(pick(body, 'icon'), 80),
    badge: text(pick(body, 'badge'), 80),
    tag: text(pick(body, 'tag'), 80),
    linkUrl: text(pick(body, 'linkUrl', 'link_url'), 500),
    pills: stringList(pick(body, 'pills') ?? current.pills),
    seoTitle: text(pick(body, 'seoTitle', 'seo_title'), 180),
    seoDescription: text(pick(body, 'seoDescription', 'seo_description'), 300),
    sortOrder: integer(pick(body, 'sortOrder', 'sort_order'), current.sortOrder || 0),
    status: oneOf(pick(body, 'status'), ['draft', 'published', 'unpublished'], current.status || 'draft'),
  };
}

export function listServices() {
  return prisma.service.findMany({ orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] });
}

export async function createService(admin, body) {
  const row = await prisma.service.create({ data: serviceData(body) });
  await recordActivity(admin, 'create', 'services', row.id, row.title);
  return row;
}

export async function updateService(admin, id, body) {
  const current = await prisma.service.findUnique({ where: { id } });
  if (!current) fail(404, 'Service not found.');
  const row = await prisma.service.update({ where: { id }, data: serviceData(body, current) });
  await recordActivity(admin, 'update', 'services', id, row.title);
  return row;
}

export async function deleteService(admin, id) {
  const current = await prisma.service.findUnique({ where: { id } });
  if (!current) fail(404, 'Service not found.');
  await prisma.service.delete({ where: { id } });
  await recordActivity(admin, 'delete', 'services', id, current.title);
  return { ok: true };
}

function projectData(body, current = {}) {
  const projectName = text(pick(body, 'projectName', 'project_name') ?? current.projectName, 180);
  if (!projectName) fail(400, 'Project name is required.');
  return {
    projectName,
    slug: slugify(pick(body, 'slug') || projectName),
    clientName: text(pick(body, 'clientName', 'client_name'), 180),
    category: text(pick(body, 'category'), 120),
    location: text(pick(body, 'location'), 120),
    thumbnail: text(pick(body, 'thumbnail'), 500),
    description: text(pick(body, 'description'), 4000),
    challenge: text(pick(body, 'challenge'), 4000),
    strategy: text(pick(body, 'strategy'), 4000),
    implementation: text(pick(body, 'implementation'), 4000),
    results: text(pick(body, 'results'), 4000),
    metrics: pick(body, 'metrics') && typeof pick(body, 'metrics') === 'object' ? pick(body, 'metrics') : current.metrics || {},
    projectUrl: text(pick(body, 'projectUrl', 'project_url'), 500),
    featured: flag(pick(body, 'featured')),
    sortOrder: integer(pick(body, 'sortOrder', 'sort_order'), current.sortOrder || 0),
    status: oneOf(pick(body, 'status'), ['draft', 'published', 'unpublished'], current.status || 'draft'),
  };
}

function galleryData(body) {
  const gallery = Array.isArray(body.gallery) ? body.gallery : [];
  return gallery
    .map((item, index) => {
      const url = text(item?.url ?? item, 500);
      if (!url) return null;
      return { url, altText: text(item?.altText || item?.alt_text, 255), sortOrder: index + 1 };
    })
    .filter(Boolean);
}

const projectInclude = { images: { orderBy: { sortOrder: 'asc' } } };

function projectAdmin(row) {
  return {
    ...row,
    project_name: row.projectName,
    client_name: row.clientName,
    project_url: row.projectUrl,
    sort_order: row.sortOrder,
    gallery: row.images || [],
  };
}

export function listProjects() {
  return prisma.project.findMany({ include: projectInclude, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] }).then((rows) => rows.map(projectAdmin));
}

export async function createProject(admin, body) {
  const row = await prisma.project.create({
    data: { ...projectData(body), images: { create: galleryData(body) } },
    include: projectInclude,
  });
  await recordActivity(admin, 'create', 'case_studies', row.id, row.projectName);
  return projectAdmin(row);
}

export async function updateProject(admin, id, body) {
  const current = await prisma.project.findUnique({ where: { id } });
  if (!current) fail(404, 'Project not found.');
  await prisma.projectImage.deleteMany({ where: { caseStudyId: id } });
  const row = await prisma.project.update({
    where: { id },
    data: { ...projectData(body, current), images: { create: galleryData(body) } },
    include: projectInclude,
  });
  await recordActivity(admin, 'update', 'case_studies', id, row.projectName);
  return projectAdmin(row);
}

export async function deleteProject(admin, id) {
  const current = await prisma.project.findUnique({ where: { id } });
  if (!current) fail(404, 'Project not found.');
  await prisma.project.delete({ where: { id } });
  await recordActivity(admin, 'delete', 'case_studies', id, current.projectName);
  return { ok: true };
}

const postInclude = {
  category: { select: { id: true, name: true, slug: true } },
  tags: { include: { tag: { select: { id: true, name: true, slug: true } } } },
};

function presentPost(row) {
  if (!row) return null;
  return {
    ...row,
    tags: row.tags.map((item) => item.tag.name),
    image_alt: row.imageAlt,
    reading_time: row.readingTime,
    display_date: row.displayDate,
    publish_at: row.publishAt,
    toc_enabled: row.tocEnabled,
    seo_title: row.seoTitle,
    seo_description: row.seoDescription,
    canonical_url: row.canonicalUrl,
    og_image: row.ogImage,
    category_name: row.category?.name || '',
  };
}

async function categoryId(name) {
  const label = text(name, 120);
  if (!label) return null;
  const slug = slugify(label);
  const existing = await prisma.category.findUnique({ where: { slug } });
  if (existing) return existing.id;
  const created = await prisma.category.create({ data: { name: label, slug } });
  return created.id;
}

async function syncTags(postId, tags) {
  await prisma.blogPostTag.deleteMany({ where: { postId } });
  const names = Array.isArray(tags) ? tags : String(tags || '').split(',');
  for (const name of names) {
    const label = text(name, 80);
    if (!label) continue;
    const slug = slugify(label);
    const tag = await prisma.tag.upsert({
      where: { slug },
      update: {},
      create: { name: label, slug },
    });
    await prisma.blogPostTag.create({ data: { postId, tagId: tag.id } });
  }
}

function postData(body, current = {}) {
  const title = text(pick(body, 'title') ?? current.title, 255);
  if (!title) fail(400, 'Title is required.');
  return {
    title,
    slug: slugify(pick(body, 'slug') || title),
    excerpt: text(pick(body, 'excerpt'), 2000),
    content: richText(pick(body, 'content')),
    image: text(pick(body, 'image'), 500),
    imageAlt: text(pick(body, 'imageAlt', 'image_alt'), 255),
    author: text(pick(body, 'author'), 120) || current.author || 'Anirudh Kumar',
    readingTime: text(pick(body, 'readingTime', 'reading_time'), 40),
    displayDate: text(pick(body, 'displayDate', 'display_date'), 40),
    tocEnabled: flag(pick(body, 'tocEnabled', 'toc_enabled') ?? current.tocEnabled ?? true),
    seoTitle: text(pick(body, 'seoTitle', 'seo_title'), 180),
    seoDescription: text(pick(body, 'seoDescription', 'seo_description'), 300),
    canonicalUrl: text(pick(body, 'canonicalUrl', 'canonical_url'), 500),
    ogImage: text(pick(body, 'ogImage', 'og_image'), 500),
    status: oneOf(pick(body, 'status'), ['draft', 'published', 'unpublished', 'scheduled'], current.status || 'draft'),
    publishAt: when(pick(body, 'publishAt', 'publish_at')),
  };
}

export async function listPosts(filters = {}) {
  const where = {};
  if (['draft', 'published', 'unpublished', 'scheduled'].includes(filters.status)) where.status = filters.status;
  const q = text(filters.q, 80);
  if (q) where.OR = [{ title: { contains: q } }, { slug: { contains: q } }];
  return prisma.blogPost.findMany({
    where,
    orderBy: { updatedAt: 'desc' },
    select: {
      id: true,
      title: true,
      slug: true,
      status: true,
      displayDate: true,
      publishAt: true,
      updatedAt: true,
      category: { select: { id: true, name: true } },
    },
  });
}

export async function getPost(id) {
  const row = await prisma.blogPost.findUnique({ where: { id }, include: postInclude });
  if (!row) fail(404, 'Post not found.');
  return presentPost(row);
}

export async function createPost(admin, body) {
  const data = postData(body);
  data.categoryId = await categoryId(pick(body, 'category'));
  const row = await prisma.blogPost.create({ data });
  await syncTags(row.id, pick(body, 'tags'));
  await recordActivity(admin, 'create', 'blog_posts', row.id, row.title);
  return getPost(row.id);
}

export async function updatePost(admin, id, body) {
  const current = await prisma.blogPost.findUnique({ where: { id } });
  if (!current) fail(404, 'Post not found.');
  const data = postData(body, current);
  data.categoryId = await categoryId(pick(body, 'category'));
  await prisma.blogPost.update({ where: { id }, data });
  await syncTags(id, pick(body, 'tags'));
  await recordActivity(admin, 'update', 'blog_posts', id, data.title);
  return getPost(id);
}

export async function deletePost(admin, id) {
  const current = await prisma.blogPost.findUnique({ where: { id } });
  if (!current) fail(404, 'Post not found.');
  await prisma.blogPost.delete({ where: { id } });
  await recordActivity(admin, 'delete', 'blog_posts', id, current.title);
  return { ok: true };
}

function testimonialData(body, current = {}) {
  const clientName = text(pick(body, 'clientName', 'client_name') ?? current.clientName, 120);
  const review = text(pick(body, 'review') ?? current.review, 4000);
  if (!clientName || !review) fail(400, 'Client name and review are required.');
  const rating = pick(body, 'rating');
  return {
    clientName,
    designation: text(pick(body, 'designation'), 160),
    city: text(pick(body, 'city'), 120),
    photo: text(pick(body, 'photo'), 500),
    review,
    rating: rating == null || rating === '' ? null : Math.min(5, Math.max(1, integer(rating, 5))),
    sortOrder: integer(pick(body, 'sortOrder', 'sort_order'), current.sortOrder || 0),
    status: oneOf(pick(body, 'status'), ['draft', 'published', 'unpublished'], current.status || 'draft'),
  };
}

function testimonialRow(row) {
  return {
    id: row.id,
    client_name: row.clientName,
    designation: row.designation,
    city: row.city,
    photo: row.photo,
    review: row.review,
    rating: row.rating,
    sort_order: row.sortOrder,
    status: row.status,
  };
}

export function listTestimonials() {
  return prisma.testimonial.findMany({ orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] });
}

export async function createTestimonial(admin, body) {
  const row = await prisma.testimonial.create({ data: testimonialData(body) });
  await recordActivity(admin, 'create', 'testimonials', row.id, row.clientName);
  return row;
}

export async function updateTestimonial(admin, id, body) {
  const current = await prisma.testimonial.findUnique({ where: { id } });
  if (!current) fail(404, 'Testimonial not found.');
  const row = await prisma.testimonial.update({ where: { id }, data: testimonialData(body, current) });
  await recordActivity(admin, 'update', 'testimonials', id, row.clientName);
  return row;
}

export async function deleteTestimonial(admin, id) {
  const current = await prisma.testimonial.findUnique({ where: { id } });
  if (!current) fail(404, 'Testimonial not found.');
  await prisma.testimonial.delete({ where: { id } });
  await recordActivity(admin, 'delete', 'testimonials', id, current.clientName);
  return { ok: true };
}

function enquiryData(body) {
  const name = text(pick(body, 'name'), 120);
  const phone = text(pick(body, 'phone'), 40);
  const email = text(pick(body, 'email'), 190);
  if (!name || !phone) fail(400, 'Name and phone are required.');
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(400, 'Email is not valid.');
  return {
    name,
    phone,
    email,
    website: text(pick(body, 'website'), 255),
    service: text(pick(body, 'service', 'subject'), 120),
    message: text(pick(body, 'message'), 5000),
    status: 'new',
  };
}

export function listEnquiries(filters = {}) {
  const where = {};
  if (['new', 'read', 'in_progress', 'replied', 'closed'].includes(filters.status)) where.status = filters.status;
  const q = text(filters.q, 80);
  if (q) {
    where.OR = [
      { name: { contains: q } },
      { phone: { contains: q } },
      { email: { contains: q } },
      { service: { contains: q } },
      { message: { contains: q } },
    ];
  }
  return prisma.contactEnquiry.findMany({ where, orderBy: { id: 'desc' } });
}

export async function createEnquiry(admin, body) {
  const row = await prisma.contactEnquiry.create({ data: enquiryData(body) });
  await recordActivity(admin, 'create', 'contact_enquiries', row.id, row.name);
  return row;
}

export async function createPublicEnquiry(body) {
  const data = enquiryData(body);
  data.message = data.message ? data.message.replace(/<[^>]*>/g, '') : null;
  return prisma.contactEnquiry.create({ data });
}

export async function updateEnquiry(admin, id, body) {
  const current = await prisma.contactEnquiry.findUnique({ where: { id } });
  if (!current) fail(404, 'Enquiry not found.');
  const status = oneOf(pick(body, 'status'), ['new', 'read', 'in_progress', 'replied', 'closed'], current.status);
  const data = { status };
  if (pick(body, 'notes') !== undefined) data.notes = text(pick(body, 'notes'), 5000);
  const row = await prisma.contactEnquiry.update({ where: { id }, data });
  await recordActivity(admin, 'update', 'contact_enquiries', id, status);
  return row;
}

export async function deleteEnquiry(admin, id) {
  const current = await prisma.contactEnquiry.findUnique({ where: { id } });
  if (!current) fail(404, 'Enquiry not found.');
  await prisma.contactEnquiry.delete({ where: { id } });
  await recordActivity(admin, 'delete', 'contact_enquiries', id, current.name);
  return { ok: true };
}

export function getProfile() {
  return prisma.profile.findUnique({ where: { id: 1 } });
}

export async function saveProfile(admin, body) {
  const data = {
    heading: text(pick(body, 'heading'), 255),
    description: richText(pick(body, 'description')),
    image: text(pick(body, 'image'), 500),
    bullets: Array.isArray(body.bullets) ? body.bullets : [],
    experience: text(pick(body, 'experience'), 255),
    location: text(pick(body, 'location'), 255),
    socials: Array.isArray(body.socials) ? body.socials : [],
  };
  const row = await prisma.profile.update({ where: { id: 1 }, data });
  await recordActivity(admin, 'update', 'about_content', 1, row.heading);
  return row;
}

export function getHero() {
  return prisma.hero.findUnique({ where: { id: 1 } });
}

export async function saveHero(admin, body) {
  const data = {
    eyebrow: text(pick(body, 'eyebrow'), 180),
    heading: text(pick(body, 'heading'), 255),
    highlight: text(pick(body, 'highlight'), 255),
    description: richText(pick(body, 'description')),
    portrait: text(pick(body, 'portrait'), 500),
    backgroundImage: text(pick(body, 'backgroundImage', 'background_image'), 500),
    ctaText: text(pick(body, 'ctaText', 'cta_text'), 120),
    ctaUrl: text(pick(body, 'ctaUrl', 'cta_url'), 500),
    secondaryText: text(pick(body, 'secondaryText', 'secondary_text'), 120),
    secondaryUrl: text(pick(body, 'secondaryUrl', 'secondary_url'), 500),
    socials: Array.isArray(body.socials) ? body.socials : [],
    expertise: Array.isArray(body.expertise) ? body.expertise : [],
  };
  const row = await prisma.hero.update({ where: { id: 1 }, data });
  await recordActivity(admin, 'update', 'hero_content', 1, row.heading);
  return row;
}

const settings = {
  contact: {
    read: () => prisma.contactSetting.findUnique({ where: { id: 1 } }),
    async save(admin, body) {
      const data = {
        phone: text(pick(body, 'phone'), 40),
        email: text(pick(body, 'email'), 190),
        whatsapp: text(pick(body, 'whatsapp'), 40),
        location: text(pick(body, 'location'), 500),
        hours: text(pick(body, 'hours'), 180),
        socials: body.socials ?? [],
        formLabels: body.formLabels ?? body.form_labels ?? {},
        ctaText: text(pick(body, 'ctaText', 'cta_text'), 180),
      };
      const row = await prisma.contactSetting.update({ where: { id: 1 }, data });
      await recordActivity(admin, 'update', 'contact_settings', 1, null);
      return row;
    },
  },
  footer: {
    read: () => prisma.footerSetting.findUnique({ where: { id: 1 } }),
    async save(admin, body) {
      const data = {
        aboutText: text(pick(body, 'aboutText', 'about_text'), 2000),
        copyright: text(pick(body, 'copyright'), 255),
        socials: body.socials ?? [],
        columns: body.columns ?? [],
      };
      const row = await prisma.footerSetting.update({ where: { id: 1 }, data });
      await recordActivity(admin, 'update', 'footer_settings', 1, null);
      return row;
    },
  },
  appearance: {
    read: () => prisma.appearanceSetting.findUnique({ where: { id: 1 } }),
    async save(admin, body) {
      const accent = pick(body, 'accent');
      const data = {
        accent: /^#[0-9a-fA-F]{6}$/.test(accent || '') ? accent : '#FF6B00',
        logo: text(pick(body, 'logo'), 500),
        favicon: text(pick(body, 'favicon'), 500),
        lightBg: text(pick(body, 'lightBg', 'light_bg'), 20),
        darkBg: text(pick(body, 'darkBg', 'dark_bg'), 20),
        font: text(pick(body, 'font'), 80),
        buttonRadius: text(pick(body, 'buttonRadius', 'button_radius'), 20),
      };
      const row = await prisma.appearanceSetting.update({ where: { id: 1 }, data });
      await recordActivity(admin, 'update', 'appearance_settings', 1, null);
      return row;
    },
  },
  interaction: {
    read: () => prisma.interactionSetting.findUnique({ where: { id: 1 } }),
    async save(admin, body) {
      const volume = Number(pick(body, 'soundVolume', 'sound_volume'));
      const data = {
        animationsEnabled: Boolean(pick(body, 'animationsEnabled', 'animations_enabled')),
        animationStyle: oneOf(pick(body, 'animationStyle', 'animation_style'), ['soft', 'none'], 'soft'),
        intensity: oneOf(pick(body, 'intensity'), ['low', 'normal'], 'normal'),
        hoverEnabled: Boolean(pick(body, 'hoverEnabled', 'hover_enabled')),
        scrollReveal: Boolean(pick(body, 'scrollReveal', 'scroll_reveal')),
        soundEnabled: Boolean(pick(body, 'soundEnabled', 'sound_enabled')),
        soundVolume: Number.isFinite(volume) ? Math.min(1, Math.max(0, volume)) : 1,
        soundUrl: text(pick(body, 'soundUrl', 'sound_url'), 500),
      };
      const row = await prisma.interactionSetting.update({ where: { id: 1 }, data });
      await recordActivity(admin, 'update', 'interaction_settings', 1, null);
      return row;
    },
  },
};

export function readSettings(name) {
  const item = settings[name];
  if (!item) fail(404, 'Unknown settings.');
  return item.read();
}

export function saveSettings(admin, name, body) {
  const item = settings[name];
  if (!item) fail(404, 'Unknown settings.');
  return item.save(admin, body);
}

export function listSeo() {
  return prisma.seoPage.findMany({ orderBy: { path: 'asc' } });
}

export async function saveSeo(admin, body) {
  const path = text(pick(body, 'path'), 190);
  if (!path || !path.startsWith('/')) fail(400, 'Path must start with /.');
  const data = {
    title: text(pick(body, 'title'), 180),
    description: text(pick(body, 'description'), 300),
    canonical: text(pick(body, 'canonical'), 500),
    ogTitle: text(pick(body, 'ogTitle', 'og_title'), 180),
    ogDescription: text(pick(body, 'ogDescription', 'og_description'), 300),
    ogImage: text(pick(body, 'ogImage', 'og_image'), 500),
    robots: text(pick(body, 'robots'), 40) || 'index,follow',
  };
  const row = await prisma.seoPage.upsert({ where: { path }, update: data, create: { path, ...data } });
  await recordActivity(admin, 'update', 'seo_pages', path, row.title);
  return row;
}

export async function deleteSeo(admin, path) {
  const key = text(decodeURIComponent(path), 190);
  if (key === '/') fail(400, 'The homepage SEO record stays in place.');
  const current = await prisma.seoPage.findUnique({ where: { path: key } });
  if (!current) fail(404, 'SEO record not found.');
  await prisma.seoPage.delete({ where: { path: key } });
  await recordActivity(admin, 'delete', 'seo_pages', key, null);
  return { ok: true };
}

function onOff(value) {
  return value ? 1 : 0;
}

function percent(value) {
  if (value == null || value === '') return null;
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0 || number > 100) fail(400, 'Percentage must be from 0 to 100.');
  return Math.round(number);
}

function skillRow(row) {
  return {
    id: row.id,
    name: row.name,
    level_label: row.levelLabel,
    percentage: row.percentage,
    sort_order: row.sortOrder,
    is_active: onOff(row.isActive),
  };
}

function skillData(body, current = {}) {
  const name = text(pick(body, 'name') ?? current.name, 120);
  if (!name) fail(400, 'Skill name is required.');
  const order = pick(body, 'sort_order', 'sortOrder');
  return {
    name,
    levelLabel: text(pick(body, 'level_label', 'levelLabel') ?? current.levelLabel, 80),
    percentage: percent(pick(body, 'percentage') ?? current.percentage),
    sortOrder: order == null || order === '' ? current.sortOrder || 0 : integer(order, 0),
    isActive: flag(pick(body, 'is_active', 'isActive') ?? current.isActive ?? true),
  };
}

function stepRow(row) {
  return {
    id: row.id,
    step_label: row.stepLabel,
    title: row.title,
    subtitle: row.subtitle,
    description: row.description,
    deliverables: row.deliverables || [],
    icon: row.icon,
    sort_order: row.sortOrder,
    is_active: onOff(row.isActive),
  };
}

function stepData(body, current = {}) {
  const title = text(pick(body, 'title') ?? current.title, 180);
  if (!title) fail(400, 'Step title is required.');
  const order = pick(body, 'sort_order', 'sortOrder');
  return {
    stepLabel: text(pick(body, 'step_label', 'stepLabel') ?? current.stepLabel, 20),
    title,
    subtitle: text(pick(body, 'subtitle') ?? current.subtitle, 255),
    description: text(pick(body, 'description') ?? current.description, 4000),
    deliverables: Array.isArray(pick(body, 'deliverables')) ? stringList(pick(body, 'deliverables')) : current.deliverables || [],
    icon: text(pick(body, 'icon') ?? current.icon, 80),
    sortOrder: order == null || order === '' ? current.sortOrder || 0 : integer(order, 0),
    isActive: flag(pick(body, 'is_active', 'isActive') ?? current.isActive ?? true),
  };
}

function faqRow(row) {
  return {
    id: row.id,
    question: row.question,
    answer: row.answer,
    sort_order: row.sortOrder,
    is_active: onOff(row.isActive),
  };
}

function faqData(body, current = {}) {
  const question = text(pick(body, 'question') ?? current.question, 300);
  const answer = text(pick(body, 'answer') ?? current.answer, 5000);
  if (!question || !answer) fail(400, 'Question and answer are required.');
  const order = pick(body, 'sort_order', 'sortOrder');
  return {
    question,
    answer,
    sortOrder: order == null || order === '' ? current.sortOrder || 0 : integer(order, 0),
    isActive: flag(pick(body, 'is_active', 'isActive') ?? current.isActive ?? true),
  };
}

function navRow(row) {
  return {
    id: row.id,
    label: row.label,
    url: row.url,
    icon: row.icon,
    parent_id: row.parentId,
    sort_order: row.sortOrder,
    is_visible: onOff(row.isVisible),
  };
}

function navUrl(value) {
  const url = text(value, 500);
  if (!url) fail(400, 'Label and URL are required.');
  if (/^javascript:/i.test(url)) fail(400, 'That URL is not allowed.');
  if (!(url.startsWith('/') || url.startsWith('#') || url.startsWith('http://') || url.startsWith('https://'))) {
    fail(400, 'URL must start with /, #, http://, or https://.');
  }
  return url;
}

async function navData(body, current = {}) {
  const label = text(pick(body, 'label') ?? current.label, 120);
  if (!label) fail(400, 'Label and URL are required.');
  const parentRaw = pick(body, 'parent_id', 'parentId');
  const parentId = parentRaw == null || parentRaw === '' ? null : integer(parentRaw, 0);
  if (parentId && current.id && parentId === current.id) fail(400, 'A link cannot be its own parent.');
  if (parentId) {
    const parent = await prisma.navigationItem.findUnique({ where: { id: parentId } });
    if (!parent) fail(400, 'Parent link was not found.');
  }
  const order = pick(body, 'sort_order', 'sortOrder');
  return {
    label,
    url: navUrl(pick(body, 'url') ?? current.url),
    icon: text(pick(body, 'icon') ?? current.icon, 80),
    parentId: parentId || null,
    sortOrder: order == null || order === '' ? current.sortOrder || 0 : integer(order, 0),
    isVisible: flag(pick(body, 'is_visible', 'isVisible') ?? current.isVisible ?? true),
  };
}

function planRow(row) {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    price: row.price,
    period: row.period,
    description: row.description,
    cta_label: row.ctaLabel,
    cta_url: row.ctaUrl,
    featured: onOff(row.featured),
    sort_order: row.sortOrder,
    status: row.status,
    features: (row.features || []).map((item) => ({
      id: item.id,
      feature: item.feature,
      included: onOff(item.included),
      sort_order: item.sortOrder,
    })),
  };
}

function planData(body, current = {}) {
  const name = text(pick(body, 'name') ?? current.name, 120);
  const price = text(pick(body, 'price') ?? current.price, 40);
  if (!name || !price) fail(400, 'Package name and price are required.');
  const status = oneOf(pick(body, 'status'), ['draft', 'published', 'unpublished'], current.status || 'draft');
  return {
    name,
    slug: slugify(pick(body, 'slug') || name),
    price,
    period: text(pick(body, 'period'), 40) || '/month',
    description: text(pick(body, 'description'), 2000),
    ctaLabel: text(pick(body, 'cta_label', 'ctaLabel'), 120),
    ctaUrl: text(pick(body, 'cta_url', 'ctaUrl'), 500) || '/contact',
    featured: flag(pick(body, 'featured')),
    sortOrder: integer(pick(body, 'sort_order', 'sortOrder'), current.sortOrder || 0),
    status,
  };
}

function featureRows(body) {
  const list = Array.isArray(body.features) ? body.features : [];
  return list
    .map((item, index) => {
      const feature = text(item?.feature ?? item, 255);
      if (!feature) return null;
      return { feature, included: flag(item?.included ?? true), sortOrder: index + 1 };
    })
    .filter(Boolean);
}

function serviceAdmin(row) {
  return {
    id: row.id,
    title: row.title,
    slug: row.slug,
    summary: row.summary,
    description: row.description,
    details: Array.isArray(row.details) ? row.details : [],
    pills: Array.isArray(row.pills) ? row.pills : [],
    image: row.image,
    icon: row.icon,
    badge: row.badge,
    tag: row.tag,
    link_url: row.linkUrl,
    seo_title: row.seoTitle,
    seo_description: row.seoDescription,
    sort_order: row.sortOrder,
    status: row.status,
  };
}

const sections = {
  services: {
    list: async () => (await listServices()).map(serviceAdmin),
    async create(admin, body) {
      return serviceAdmin(await createService(admin, body));
    },
    async update(admin, id, body) {
      return serviceAdmin(await updateService(admin, id, body));
    },
    async remove(admin, id) {
      return deleteService(admin, id);
    },
  },
  skills: {
    list: () => prisma.skill.findMany({ orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] }).then((rows) => rows.map(skillRow)),
    async create(admin, body) {
      const row = await prisma.skill.create({ data: skillData(body) });
      await recordActivity(admin, 'create', 'skills', row.id, row.name);
      return skillRow(row);
    },
    async update(admin, id, body) {
      const current = await prisma.skill.findUnique({ where: { id } });
      if (!current) fail(404, 'Skill not found.');
      const row = await prisma.skill.update({ where: { id }, data: skillData(body, current) });
      await recordActivity(admin, 'update', 'skills', id, row.name);
      return skillRow(row);
    },
    async remove(admin, id) {
      const current = await prisma.skill.findUnique({ where: { id } });
      if (!current) fail(404, 'Skill not found.');
      await prisma.skill.delete({ where: { id } });
      await recordActivity(admin, 'delete', 'skills', id, current.name);
      return { ok: true };
    },
  },
  steps: {
    list: () => prisma.processStep.findMany({ orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] }).then((rows) => rows.map(stepRow)),
    async create(admin, body) {
      const row = await prisma.processStep.create({ data: stepData(body) });
      await recordActivity(admin, 'create', 'process_steps', row.id, row.title);
      return stepRow(row);
    },
    async update(admin, id, body) {
      const current = await prisma.processStep.findUnique({ where: { id } });
      if (!current) fail(404, 'Step not found.');
      const row = await prisma.processStep.update({ where: { id }, data: stepData(body, current) });
      await recordActivity(admin, 'update', 'process_steps', id, row.title);
      return stepRow(row);
    },
    async remove(admin, id) {
      const current = await prisma.processStep.findUnique({ where: { id } });
      if (!current) fail(404, 'Step not found.');
      await prisma.processStep.delete({ where: { id } });
      await recordActivity(admin, 'delete', 'process_steps', id, current.title);
      return { ok: true };
    },
  },
  faqs: {
    list: () => prisma.faq.findMany({ orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] }).then((rows) => rows.map(faqRow)),
    async create(admin, body) {
      const row = await prisma.faq.create({ data: faqData(body) });
      await recordActivity(admin, 'create', 'faqs', row.id, row.question);
      return faqRow(row);
    },
    async update(admin, id, body) {
      const current = await prisma.faq.findUnique({ where: { id } });
      if (!current) fail(404, 'FAQ not found.');
      const row = await prisma.faq.update({ where: { id }, data: faqData(body, current) });
      await recordActivity(admin, 'update', 'faqs', id, row.question);
      return faqRow(row);
    },
    async remove(admin, id) {
      const current = await prisma.faq.findUnique({ where: { id } });
      if (!current) fail(404, 'FAQ not found.');
      await prisma.faq.delete({ where: { id } });
      await recordActivity(admin, 'delete', 'faqs', id, current.question);
      return { ok: true };
    },
  },
  testimonials: {
    list: async () => (await listTestimonials()).map(testimonialRow),
    async create(admin, body) {
      return testimonialRow(await createTestimonial(admin, body));
    },
    async update(admin, id, body) {
      return testimonialRow(await updateTestimonial(admin, id, body));
    },
    remove: (admin, id) => deleteTestimonial(admin, id),
  },
  navigation: {
    list: () => prisma.navigationItem.findMany({ orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] }).then((rows) => rows.map(navRow)),
    async create(admin, body) {
      const row = await prisma.navigationItem.create({ data: await navData(body) });
      await recordActivity(admin, 'create', 'navigation_items', row.id, row.label);
      return navRow(row);
    },
    async update(admin, id, body) {
      const current = await prisma.navigationItem.findUnique({ where: { id } });
      if (!current) fail(404, 'Navigation link not found.');
      const row = await prisma.navigationItem.update({ where: { id }, data: await navData(body, current) });
      await recordActivity(admin, 'update', 'navigation_items', id, row.label);
      return navRow(row);
    },
    async remove(admin, id) {
      const current = await prisma.navigationItem.findUnique({ where: { id }, include: { children: true } });
      if (!current) fail(404, 'Navigation link not found.');
      if (current.children.length) fail(400, 'Move or delete the child links before deleting this one.');
      await prisma.navigationItem.delete({ where: { id } });
      await recordActivity(admin, 'delete', 'navigation_items', id, current.label);
      return { ok: true };
    },
  },
};

function section(name) {
  const item = sections[name];
  if (!item) fail(404, 'Unknown section.');
  return item;
}

export function listSection(name) {
  return section(name).list();
}

export function createSection(admin, name, body) {
  return section(name).create(admin, body);
}

export function updateSection(admin, name, id, body) {
  return section(name).update(admin, id, body);
}

export function deleteSection(admin, name, id) {
  return section(name).remove(admin, id);
}

export async function reorderSection(admin, name, ids) {
  const item = section(name);
  const clean = (Array.isArray(ids) ? ids : []).map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 0);
  if (!clean.length) fail(400, 'Choose the items to reorder.');
  for (let index = 0; index < clean.length; index += 1) {
    try {
      if (name === 'services') await prisma.service.update({ where: { id: clean[index] }, data: { sortOrder: index + 1 } });
      if (name === 'skills') await prisma.skill.update({ where: { id: clean[index] }, data: { sortOrder: index + 1 } });
      if (name === 'steps') await prisma.processStep.update({ where: { id: clean[index] }, data: { sortOrder: index + 1 } });
      if (name === 'faqs') await prisma.faq.update({ where: { id: clean[index] }, data: { sortOrder: index + 1 } });
      if (name === 'testimonials') await prisma.testimonial.update({ where: { id: clean[index] }, data: { sortOrder: index + 1 } });
      if (name === 'navigation') await prisma.navigationItem.update({ where: { id: clean[index] }, data: { sortOrder: index + 1 } });
    } catch (error) {
      if (error.code === 'P2025') fail(404, 'One of the items no longer exists.');
      throw error;
    }
  }
  await recordActivity(admin, 'reorder', name, null, null);
  return item.list();
}

export function listPricing() {
  return prisma.pricingPlan.findMany({
    include: { features: { orderBy: { sortOrder: 'asc' } } },
    orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
  }).then((rows) => rows.map(planRow));
}

export async function createPricing(admin, body) {
  const row = await prisma.pricingPlan.create({
    data: { ...planData(body), features: { create: featureRows(body) } },
    include: { features: { orderBy: { sortOrder: 'asc' } } },
  });
  await recordActivity(admin, 'create', 'pricing_plans', row.id, row.name);
  return planRow(row);
}

export async function updatePricing(admin, id, body) {
  const current = await prisma.pricingPlan.findUnique({ where: { id } });
  if (!current) fail(404, 'Package not found.');
  await prisma.pricingFeature.deleteMany({ where: { planId: id } });
  const row = await prisma.pricingPlan.update({
    where: { id },
    data: { ...planData(body, current), features: { create: featureRows(body) } },
    include: { features: { orderBy: { sortOrder: 'asc' } } },
  });
  await recordActivity(admin, 'update', 'pricing_plans', id, row.name);
  return planRow(row);
}

export async function deletePricing(admin, id) {
  const current = await prisma.pricingPlan.findUnique({ where: { id } });
  if (!current) fail(404, 'Package not found.');
  await prisma.pricingPlan.delete({ where: { id } });
  await recordActivity(admin, 'delete', 'pricing_plans', id, current.name);
  return { ok: true };
}

function statusCounts(rows, statuses) {
  const counts = new Map(rows.map((row) => [row.status, row._count._all]));
  const total = [...counts.values()].reduce((sum, count) => sum + count, 0);
  if (total === 0) return [];
  return statuses.map((status) => ({ status, count: counts.get(status) || 0 }));
}

const contentStatuses = ['draft', 'published', 'unpublished'];
const postStatuses = [...contentStatuses, 'scheduled'];
const enquiryStatuses = ['new', 'read', 'in_progress', 'replied', 'closed'];

export async function dashboard() {
  const [posts, published, drafts, projects, services, testimonials, enquiries, newEnquiries, messages, activity, postStatus, serviceStatus, projectStatus, testimonialStatus, enquiryStatus, enquiryDates] = await Promise.all([
    prisma.blogPost.count(),
    prisma.blogPost.count({ where: { status: 'published' } }),
    prisma.blogPost.count({ where: { status: 'draft' } }),
    prisma.project.count(),
    prisma.service.count(),
    prisma.testimonial.count(),
    prisma.contactEnquiry.count(),
    prisma.contactEnquiry.count({ where: { status: 'new' } }),
    prisma.contactEnquiry.findMany({ orderBy: { id: 'desc' }, take: 5, select: { id: true, name: true, phone: true, status: true } }),
    prisma.activityLog.findMany({
      orderBy: { id: 'desc' },
      take: 8,
      select: { id: true, action: true, entity: true, detail: true, createdAt: true },
    }),
    prisma.blogPost.groupBy({ by: ['status'], _count: { _all: true } }),
    prisma.service.groupBy({ by: ['status'], _count: { _all: true } }),
    prisma.project.groupBy({ by: ['status'], _count: { _all: true } }),
    prisma.testimonial.groupBy({ by: ['status'], _count: { _all: true } }),
    prisma.contactEnquiry.groupBy({ by: ['status'], _count: { _all: true } }),
    prisma.contactEnquiry.findMany({ select: { createdAt: true }, orderBy: { createdAt: 'asc' } }),
  ]);
  const enquiriesByDate = [];
  for (const row of enquiryDates) {
    if (!row.createdAt) continue;
    const day = row.createdAt.toISOString().slice(0, 10);
    const current = enquiriesByDate.find((item) => item.date === day);
    if (current) current.count += 1;
    else enquiriesByDate.push({ date: day, count: 1 });
  }
  return {
    posts, published, drafts, projects, services, enquiries, activity,
    counts: {
      posts,
      published_posts: published,
      draft_posts: drafts,
      services,
      case_studies: projects,
      testimonials,
      enquiries,
      new_enquiries: newEnquiries,
    },
    messages,
    charts: {
      posts: statusCounts(postStatus, postStatuses),
      services: statusCounts(serviceStatus, contentStatuses),
      caseStudies: statusCounts(projectStatus, contentStatuses),
      testimonials: statusCounts(testimonialStatus, contentStatuses),
      enquiriesByStatus: statusCounts(enquiryStatus, enquiryStatuses),
      enquiriesByDate,
    },
    unavailable: [
      'Visitor counts are not tracked.',
      'Revenue is not tracked.',
      'Growth percentages are not tracked.',
    ],
  };
}
