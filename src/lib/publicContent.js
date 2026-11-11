import { prisma } from './prisma.js';

function html(value) {
  if (!value) return value;
  return String(value)
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/\son\w+\s*=\s*(['"]).*?\1/gi, '');
}

function publishedPostWhere(now = new Date()) {
  return {
    OR: [
      { AND: [{ status: 'published' }, { OR: [{ publishAt: null }, { publishAt: { lte: now } }] }] },
      { AND: [{ status: 'scheduled' }, { publishAt: { lte: now } }] },
    ],
  };
}

const postInclude = { category: true, tags: { include: { tag: true } } };

function presentPost(post) {
  return {
    id: post.id,
    title: post.title,
    slug: post.slug,
    excerpt: post.excerpt,
    content: html(post.content),
    image: post.image,
    image_alt: post.imageAlt,
    author: post.author,
    category_name: post.category?.name || 'Blog',
    category_slug: post.category?.slug || '',
    reading_time: post.readingTime,
    display_date: post.displayDate,
    toc_enabled: post.tocEnabled ? 1 : 0,
    seo_title: post.seoTitle,
    seo_description: post.seoDescription,
    canonical_url: safeCanonical(post.canonicalUrl, `/blog-post?post=${post.slug}`),
    og_image: post.ogImage,
    status: post.status,
    publish_at: post.publishAt,
    updated_at: post.updatedAt,
    tags: (post.tags || []).map((item) => item.tag?.name).filter(Boolean),
  };
}

export function safeCanonical(value, fallbackPath) {
  const raw = String(value || '').trim();
  if (!raw) return fallbackPath;
  if (raw.startsWith('/')) return raw;
  try {
    const url = new URL(raw);
    if (url.hostname === 'anirudhkumar.in') return url.pathname + url.search;
  } catch {
    return fallbackPath;
  }
  return fallbackPath;
}

export async function publishedPosts() {
  const rows = await prisma.blogPost.findMany({
    where: publishedPostWhere(),
    include: postInclude,
    orderBy: [{ publishAt: 'desc' }, { createdAt: 'desc' }],
  });
  return rows.map(presentPost);
}

export async function publishedPostBySlug(slug) {
  if (!slug) return null;
  const row = await prisma.blogPost.findUnique({ where: { slug }, include: postInclude });
  if (!row) return null;
  const visible = (await publishedPosts()).some((post) => post.id === row.id);
  return visible ? presentPost(row) : null;
}

export async function seoForPath(path) {
  const row = await prisma.seoPage.findUnique({ where: { path } });
  if (!row) return null;
  return {
    path: row.path,
    title: row.title,
    description: row.description,
    canonical: safeCanonical(row.canonical, row.path),
    og_title: row.ogTitle,
    og_description: row.ogDescription,
    og_image: row.ogImage,
    robots: row.robots,
  };
}

export async function getPublicContent() {
  const [
    hero,
    about,
    footer,
    contact,
    appearance,
    interaction,
    services,
    skills,
    projects,
    steps,
    plans,
    testimonials,
    faqs,
    navigation,
    seo,
    posts,
  ] = await Promise.all([
    prisma.hero.findUnique({ where: { id: 1 } }),
    prisma.profile.findUnique({ where: { id: 1 } }),
    prisma.footerSetting.findUnique({ where: { id: 1 } }),
    prisma.contactSetting.findUnique({ where: { id: 1 } }),
    prisma.appearanceSetting.findUnique({ where: { id: 1 } }),
    prisma.interactionSetting.findUnique({ where: { id: 1 } }),
    prisma.service.findMany({ where: { status: 'published' }, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] }),
    prisma.skill.findMany({ where: { isActive: true }, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] }),
    prisma.project.findMany({
      where: { status: 'published' },
      include: { images: { orderBy: { sortOrder: 'asc' } } },
      orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    }),
    prisma.processStep.findMany({ where: { isActive: true }, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] }),
    prisma.pricingPlan.findMany({
      where: { status: 'published' },
      include: { features: { orderBy: { sortOrder: 'asc' } } },
      orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    }),
    prisma.testimonial.findMany({ where: { status: 'published' }, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] }),
    prisma.faq.findMany({ where: { isActive: true }, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] }),
    prisma.navigationItem.findMany({ where: { isVisible: true }, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] }),
    prisma.seoPage.findMany(),
    publishedPosts(),
  ]);

  return {
    hero: hero && {
      eyebrow: hero.eyebrow,
      heading: hero.heading,
      highlight: hero.highlight,
      description: html(hero.description),
      portrait: hero.portrait,
      background_image: hero.backgroundImage,
      cta_text: hero.ctaText,
      cta_url: hero.ctaUrl,
      secondary_text: hero.secondaryText,
      secondary_url: hero.secondaryUrl,
      socials: hero.socials || [],
      expertise: hero.expertise || [],
    },
    about: about && {
      heading: about.heading,
      description: html(about.description),
      image: about.image,
      bullets: about.bullets || [],
      experience: about.experience,
      location: about.location,
      socials: about.socials || [],
    },
    footer: footer && {
      about_text: footer.aboutText,
      copyright: footer.copyright,
      socials: footer.socials || [],
      columns: footer.columns || [],
    },
    contact: contact && {
      phone: contact.phone,
      email: contact.email,
      whatsapp: contact.whatsapp,
      location: contact.location,
      hours: contact.hours,
      socials: contact.socials || [],
      cta_text: contact.ctaText,
    },
    appearance: appearance && { accent: appearance.accent, logo: appearance.logo, favicon: appearance.favicon },
    interaction: interaction && {
      animations_enabled: interaction.animationsEnabled ? 1 : 0,
      animation_style: interaction.animationStyle,
      sound_enabled: interaction.soundEnabled ? 1 : 0,
      sound_volume: Number(interaction.soundVolume),
    },
    services: services.map((item) => ({
      id: item.id,
      title: item.title,
      slug: item.slug,
      summary: item.summary,
      description: item.description,
      details: item.details || [],
      image: item.image,
      icon: item.icon,
      badge: item.badge,
      tag: item.tag,
      link_url: item.linkUrl,
      pills: item.pills || [],
    })),
    skills: skills.map((item) => ({
      id: item.id,
      name: item.name,
      level_label: item.levelLabel,
      percentage: item.percentage,
    })),
    caseStudies: projects.map((item) => ({
      id: item.id,
      slug: item.slug,
      project_name: item.projectName,
      client_name: item.clientName,
      category: item.category,
      location: item.location,
      thumbnail: item.thumbnail,
      description: item.description,
      challenge: item.challenge,
      strategy: item.strategy,
      results: item.results,
      metrics: item.metrics || {},
      project_url: item.projectUrl,
      featured: item.featured,
      gallery: item.images.map((image) => ({ url: image.url, alt_text: image.altText })),
    })),
    steps: steps.map((item) => ({
      id: item.id,
      step_label: item.stepLabel,
      title: item.title,
      subtitle: item.subtitle,
      icon: item.icon,
      description: item.description,
      deliverables: item.deliverables || [],
    })),
    pricing: plans.map((plan) => ({
      id: plan.id,
      name: plan.name,
      slug: plan.slug,
      price: plan.price,
      period: plan.period,
      description: plan.description,
      cta_label: plan.ctaLabel,
      cta_url: plan.ctaUrl,
      featured: plan.featured,
      features: plan.features.map((feature) => ({ feature: feature.feature, included: feature.included })),
    })),
    testimonials: testimonials.map((item) => ({
      id: item.id,
      client_name: item.clientName,
      designation: item.designation,
      city: item.city,
      photo: item.photo,
      review: item.review,
      rating: item.rating,
    })),
    faqs: faqs.map((item) => ({ id: item.id, question: item.question, answer: item.answer })),
    navigation: navigation.map((item) => ({
      id: item.id,
      label: item.label,
      url: item.url,
      parent_id: item.parentId,
      is_visible: item.isVisible ? 1 : 0,
    })),
    seo: seo.map((item) => ({
      path: item.path,
      title: item.title,
      description: item.description,
      canonical: safeCanonical(item.canonical, item.path),
      og_title: item.ogTitle,
      og_description: item.ogDescription,
      og_image: item.ogImage,
      robots: item.robots,
    })),
    posts,
  };
}
