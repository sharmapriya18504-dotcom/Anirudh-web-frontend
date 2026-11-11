import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { query } from '../db.js';
import { text } from '../util.js';
import { sendMail } from '../mail.js';

const router = Router();

const contactLimit = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 8,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many messages. Please try again shortly.' },
});

const PUBLISHED = `(
  (p.status = 'published' AND (p.publish_at IS NULL OR p.publish_at <= NOW()))
  OR (p.status = 'scheduled' AND p.publish_at IS NOT NULL AND p.publish_at <= NOW())
)`;

async function publishedPosts() {
  const posts = await query(
    `SELECT p.*, c.name AS category_name, c.slug AS category_slug
     FROM blog_posts p
     LEFT JOIN blog_categories c ON c.id = p.category_id
     WHERE ${PUBLISHED}
     ORDER BY COALESCE(p.publish_at, p.created_at) DESC`
  );
  const tags = await query(
    `SELECT pt.post_id, t.name
     FROM blog_post_tags pt
     JOIN blog_tags t ON t.id = pt.tag_id`
  );
  const byPost = new Map();
  for (const tag of tags) {
    if (!byPost.has(tag.post_id)) byPost.set(tag.post_id, []);
    byPost.get(tag.post_id).push(tag.name);
  }
  return posts.map((post) => ({ ...post, tags: byPost.get(post.id) || [] }));
}

router.get('/content', async (_req, res, next) => {
  try {
    const [hero] = await query('SELECT * FROM hero_content WHERE id = 1');
    const [about] = await query('SELECT * FROM about_content WHERE id = 1');
    const [footer] = await query('SELECT * FROM footer_settings WHERE id = 1');
    const [contact] = await query('SELECT * FROM contact_settings WHERE id = 1');
    const [appearance] = await query('SELECT * FROM appearance_settings WHERE id = 1');
    const [interaction] = await query('SELECT * FROM interaction_settings WHERE id = 1');
    const services = await query("SELECT * FROM services WHERE status = 'published' ORDER BY sort_order, id");
    const skills = await query('SELECT * FROM skills WHERE is_active = 1 ORDER BY sort_order, id');
    const caseStudies = await query("SELECT * FROM case_studies WHERE status = 'published' ORDER BY sort_order, id");
    const caseImages = await query('SELECT * FROM case_study_images ORDER BY sort_order, id');
    const steps = await query('SELECT * FROM process_steps WHERE is_active = 1 ORDER BY sort_order, id');
    const plans = await query("SELECT * FROM pricing_plans WHERE status = 'published' ORDER BY sort_order, id");
    const features = await query('SELECT * FROM pricing_features ORDER BY sort_order, id');
    const testimonials = await query("SELECT * FROM testimonials WHERE status = 'published' ORDER BY sort_order, id");
    const faqs = await query('SELECT * FROM faqs WHERE is_active = 1 ORDER BY sort_order, id');
    const navigation = await query('SELECT * FROM navigation_items WHERE is_visible = 1 ORDER BY sort_order, id');
    const seo = await query('SELECT * FROM seo_pages');
    const posts = await publishedPosts();
    const imagesByCase = new Map();
    for (const image of caseImages) {
      if (!imagesByCase.has(image.case_study_id)) imagesByCase.set(image.case_study_id, []);
      imagesByCase.get(image.case_study_id).push(image);
    }
    const featuresByPlan = new Map();
    for (const feature of features) {
      if (!featuresByPlan.has(feature.plan_id)) featuresByPlan.set(feature.plan_id, []);
      featuresByPlan.get(feature.plan_id).push(feature);
    }
    res.json({
      hero: hero || null,
      about: about || null,
      footer: footer || null,
      contact: contact || null,
      appearance: appearance || null,
      interaction: interaction || null,
      services,
      skills,
      caseStudies: caseStudies.map((item) => ({ ...item, gallery: imagesByCase.get(item.id) || [] })),
      steps,
      pricing: plans.map((plan) => ({ ...plan, features: featuresByPlan.get(plan.id) || [] })),
      testimonials,
      faqs,
      navigation,
      seo,
      posts,
    });
  } catch (error) {
    next(error);
  }
});

router.get('/blog/:slug', async (req, res, next) => {
  try {
    const posts = await publishedPosts();
    const post = posts.find((item) => item.slug === req.params.slug);
    if (!post) return res.status(404).json({ error: 'Post not found.' });
    res.json(post);
  } catch (error) {
    next(error);
  }
});

router.post('/contact', contactLimit, async (req, res, next) => {
  try {
    if (req.body?._gotcha) return res.json({ ok: true });
    const name = text(req.body?.name, 120);
    const phone = text(req.body?.phone, 40);
    const email = text(req.body?.email, 190);
    const website = text(req.body?.website, 255);
    const service = text(req.body?.service, 120);
    const message = text(req.body?.message, 4000);
    if (!name || !phone) return res.status(400).json({ error: 'Name and phone number are required.' });
    const result = await query(
      `INSERT INTO contact_enquiries (name, phone, email, website, service, message)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [name, phone, email, website, service, message]
    );
    if (process.env.SMTP_HOST && process.env.NOTIFY_EMAIL) {
      try {
        await sendMail({
          to: process.env.NOTIFY_EMAIL,
          subject: `New enquiry from ${name}`,
          text: `${name}\n${phone}\n${email || ''}\n${website || ''}\n${service || ''}\n\n${message || ''}`,
        });
      } catch (error) {
        console.error('Enquiry email failed:', error.message);
      }
    }
    res.status(201).json({ ok: true, id: result.insertId });
  } catch (error) {
    next(error);
  }
});

const STATIC_PATHS = [
  '/',
  '/about',
  '/services',
  '/case-studies',
  '/pricing',
  '/blog',
  '/contact',
  '/seo-expert-lucknow',
  '/seo-expert-kanpur',
  '/seo-expert-noida',
  '/remote-seo-services',
];

router.get('/sitemap.xml', async (req, res, next) => {
  try {
    const posts = await query(`SELECT p.slug, p.updated_at FROM blog_posts p WHERE ${PUBLISHED}`);
    const origin = process.env.PUBLIC_SITE_URL || `${req.protocol}://${req.get('host')}`;
    const urls = [
      ...STATIC_PATHS.map((item) => `${origin}${item}`),
      ...posts.map((post) => `${origin}/blog-post?post=${encodeURIComponent(post.slug)}`),
    ];
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
      .map((url) => `  <url><loc>${url}</loc></url>`)
      .join('\n')}\n</urlset>\n`;
    res.type('application/xml').send(xml);
  } catch (error) {
    next(error);
  }
});

router.get('/robots.txt', (req, res) => {
  const origin = process.env.PUBLIC_SITE_URL || `${req.protocol}://${req.get('host')}`;
  res.type('text/plain').send(`User-agent: *\nAllow: /\nDisallow: /admin\nSitemap: ${origin}/sitemap.xml\n`);
});

export default router;
