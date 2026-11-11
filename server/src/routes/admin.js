import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import multer from 'multer';
import rateLimit from 'express-rate-limit';
import { query } from '../db.js';
import { sendMail } from '../mail.js';
import {
  assertCsrf,
  authCookieOptions,
  flag,
  html,
  httpError,
  insertRow,
  integer,
  issueCsrf,
  jsonValue,
  logActivity,
  readAdminToken,
  signAdmin,
  slugify,
  text,
  updateRow,
} from '../util.js';

const router = Router();
const uploadDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../uploads');
fs.mkdirSync(uploadDir, { recursive: true });

const loginLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 8,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many login attempts. Try again in 15 minutes.' },
});

const resetLimit = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  message: { error: 'Too many reset attempts. Try again later.' },
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.mimetype)) cb(null, true);
    else cb(httpError(400, 'Upload a JPG, PNG, WEBP, or GIF under 5 MB.'));
  },
});

async function requireAdmin(req, res, next) {
  try {
    const token = req.cookies.ak_admin;
    if (!token) return res.status(401).json({ error: 'Sign in required.' });
    const payload = readAdminToken(token);
    const [admin] = await query('SELECT id, email FROM admins WHERE id = ?', [payload.sub]);
    if (!admin) return res.status(401).json({ error: 'Sign in required.' });
    req.admin = admin;
    next();
  } catch {
    res.status(401).json({ error: 'Sign in required.' });
  }
}

function guardWrite(req, res, next) {
  try {
    assertCsrf(req);
    next();
  } catch (error) {
    res.status(error.status || 403).json({ error: error.message });
  }
}

const RESOURCES = {
  services: {
    table: 'services',
    order: 'sort_order, id',
    build(body, current = {}) {
      const title = text(body.title ?? current.title, 180);
      if (!title) throw httpError(400, 'Title is required.');
      return {
        title,
        slug: slugify(body.slug || title),
        summary: text(body.summary, 500),
        description: text(body.description, 4000),
        details: jsonValue(Array.isArray(body.details) ? body.details.map((item) => text(item, 180)).filter(Boolean) : []),
        image: text(body.image, 500),
        icon: text(body.icon, 80),
        badge: text(body.badge, 80),
        tag: text(body.tag, 80),
        link_url: text(body.link_url, 500),
        pills: jsonValue(Array.isArray(body.pills) ? body.pills.map((item) => text(item, 80)).filter(Boolean) : []),
        seo_title: text(body.seo_title, 180),
        seo_description: text(body.seo_description, 300),
        sort_order: integer(body.sort_order, current.sort_order || 0),
        status: ['draft', 'published', 'unpublished'].includes(body.status) ? body.status : current.status || 'published',
      };
    },
  },
  skills: {
    table: 'skills',
    order: 'sort_order, id',
    build(body) {
      const name = text(body.name, 120);
      if (!name) throw httpError(400, 'Skill name is required.');
      const percentage = body.percentage === '' || body.percentage == null ? null : Math.min(100, Math.max(0, integer(body.percentage)));
      return {
        name,
        level_label: text(body.level_label, 80),
        percentage,
        sort_order: integer(body.sort_order),
        is_active: flag(body.is_active ?? 1),
      };
    },
  },
  steps: {
    table: 'process_steps',
    order: 'sort_order, id',
    build(body) {
      const title = text(body.title, 180);
      if (!title) throw httpError(400, 'Step title is required.');
      return {
        step_label: text(body.step_label, 20),
        title,
        subtitle: text(body.subtitle, 255),
        description: text(body.description, 4000),
        deliverables: jsonValue(Array.isArray(body.deliverables) ? body.deliverables.map((item) => text(item, 180)).filter(Boolean) : []),
        icon: text(body.icon, 80),
        sort_order: integer(body.sort_order),
        is_active: flag(body.is_active ?? 1),
      };
    },
  },
  testimonials: {
    table: 'testimonials',
    order: 'sort_order, id',
    build(body, current = {}) {
      const clientName = text(body.client_name, 120);
      const review = text(body.review, 4000);
      if (!clientName || !review) throw httpError(400, 'Client name and review are required.');
      return {
        client_name: clientName,
        designation: text(body.designation, 160),
        city: text(body.city, 120),
        photo: text(body.photo, 500),
        review,
        rating: body.rating == null || body.rating === '' ? null : Math.min(5, Math.max(1, integer(body.rating))),
        sort_order: integer(body.sort_order),
        status: ['draft', 'published', 'unpublished'].includes(body.status) ? body.status : current.status || 'draft',
      };
    },
  },
  faqs: {
    table: 'faqs',
    order: 'sort_order, id',
    build(body) {
      const question = text(body.question, 300);
      const answer = text(body.answer, 5000);
      if (!question || !answer) throw httpError(400, 'Question and answer are required.');
      return {
        question,
        answer,
        sort_order: integer(body.sort_order),
        is_active: flag(body.is_active ?? 1),
      };
    },
  },
  navigation: {
    table: 'navigation_items',
    order: 'sort_order, id',
    build(body) {
      const label = text(body.label, 120);
      const url = text(body.url, 500);
      if (!label || !url) throw httpError(400, 'Label and URL are required.');
      return {
        label,
        url,
        icon: text(body.icon, 80),
        parent_id: body.parent_id ? integer(body.parent_id) : null,
        sort_order: integer(body.sort_order),
        is_visible: flag(body.is_visible ?? 1),
      };
    },
  },
};

router.post('/login', loginLimit, async (req, res, next) => {
  try {
    const email = text(req.body?.email, 190)?.toLowerCase();
    const password = String(req.body?.password || '');
    const [admin] = email ? await query('SELECT id, email, password_hash FROM admins WHERE email = ?', [email]) : [];
    const matches = admin ? await bcrypt.compare(password, admin.password_hash) : false;
    if (!matches) return res.status(401).json({ error: 'ID or password is incorrect.' });
    res.cookie('ak_admin', signAdmin(admin), authCookieOptions());
    issueCsrf(res);
    await logActivity(admin.id, 'login', 'admins', admin.id, null);
    res.json({ id: admin.id, email: admin.email });
  } catch (error) {
    next(error);
  }
});

router.post('/logout', requireAdmin, (req, res) => {
  res.clearCookie('ak_admin', { path: '/' });
  res.clearCookie('ak_csrf', { path: '/' });
  res.json({ ok: true });
});

router.get('/me', requireAdmin, (req, res) => {
  issueCsrf(res);
  res.json(req.admin);
});

router.post('/change-password', requireAdmin, guardWrite, async (req, res, next) => {
  try {
    const current = String(req.body?.currentPassword || '');
    const nextPassword = String(req.body?.password || '');
    if (nextPassword.length < 6) return res.status(400).json({ error: 'Use at least 6 characters.' });
    const [admin] = await query('SELECT password_hash FROM admins WHERE id = ?', [req.admin.id]);
    if (!(await bcrypt.compare(current, admin.password_hash))) {
      return res.status(400).json({ error: 'Current password is incorrect.' });
    }
    await query('UPDATE admins SET password_hash = ? WHERE id = ?', [await bcrypt.hash(nextPassword, 12), req.admin.id]);
    await logActivity(req.admin.id, 'change-password', 'admins', req.admin.id, null);
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

router.post('/forgot-password', resetLimit, async (req, res, next) => {
  try {
    if (!process.env.SMTP_HOST) {
      return res.status(503).json({ error: 'Email delivery is not configured. Reset the password with npm run create-admin.' });
    }
    const email = text(req.body?.email, 190)?.toLowerCase();
    const [admin] = email ? await query('SELECT id, email FROM admins WHERE email = ?', [email]) : [];
    if (admin) {
      const raw = crypto.randomBytes(32).toString('hex');
      const tokenHash = crypto.createHash('sha256').update(raw).digest('hex');
      await query('INSERT INTO password_resets (admin_id, token_hash, expires_at) VALUES (?, ?, DATE_ADD(NOW(), INTERVAL 30 MINUTE))', [admin.id, tokenHash]);
      const link = `${process.env.PUBLIC_SITE_URL || 'http://localhost:3000'}/admin?reset=${raw}`;
      await sendMail({
        to: admin.email,
        subject: 'Reset your Anirudh Kumar admin password',
        text: `Use this link within 30 minutes to choose a new password:\n${link}\n\nIf you did not ask for this, ignore the email.`,
      });
    }
    res.json({ ok: true, message: 'If that email belongs to an admin, a reset link has been sent.' });
  } catch (error) {
    next(error);
  }
});

router.post('/reset-password', resetLimit, async (req, res, next) => {
  try {
    const password = String(req.body?.password || '');
    if (password.length < 6) return res.status(400).json({ error: 'Use at least 6 characters.' });
    const tokenHash = crypto.createHash('sha256').update(String(req.body?.token || '')).digest('hex');
    const [row] = await query(
      'SELECT * FROM password_resets WHERE token_hash = ? AND used_at IS NULL AND expires_at > NOW()',
      [tokenHash]
    );
    if (!row) return res.status(400).json({ error: 'This reset link is invalid or expired.' });
    await query('UPDATE admins SET password_hash = ? WHERE id = ?', [await bcrypt.hash(password, 12), row.admin_id]);
    await query('UPDATE password_resets SET used_at = NOW() WHERE id = ?', [row.id]);
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

router.get('/dashboard', requireAdmin, async (req, res, next) => {
  try {
    const [counts] = await query(`
      SELECT
        (SELECT COUNT(*) FROM blog_posts) AS posts,
        (SELECT COUNT(*) FROM blog_posts WHERE status = 'published') AS published_posts,
        (SELECT COUNT(*) FROM blog_posts WHERE status = 'draft') AS draft_posts,
        (SELECT COUNT(*) FROM services) AS services,
        (SELECT COUNT(*) FROM case_studies) AS case_studies,
        (SELECT COUNT(*) FROM testimonials) AS testimonials,
        (SELECT COUNT(*) FROM contact_enquiries) AS enquiries,
        (SELECT COUNT(*) FROM contact_enquiries WHERE status = 'new') AS new_enquiries
    `);
    const activity = await query(
      'SELECT id, action, entity, entity_id, detail, created_at FROM activity_logs ORDER BY id DESC LIMIT 8'
    );
    const messages = await query(
      'SELECT id, name, phone, service, status, created_at FROM contact_enquiries ORDER BY id DESC LIMIT 6'
    );
    res.json({ counts, activity, messages });
  } catch (error) {
    next(error);
  }
});

router.get('/resources/:name', requireAdmin, async (req, res, next) => {
  try {
    const resource = RESOURCES[req.params.name];
    if (!resource) return res.status(404).json({ error: 'Unknown section.' });
    const q = text(req.query.q, 80);
    const rows = q
      ? await query(`SELECT * FROM ${resource.table} WHERE CAST(id AS CHAR) = ? OR CONCAT_WS(' ', ${searchColumns(resource.table)}) LIKE ? ORDER BY ${resource.order}`, [q, `%${q}%`])
      : await query(`SELECT * FROM ${resource.table} ORDER BY ${resource.order}`);
    res.json(rows);
  } catch (error) {
    next(error);
  }
});

function searchColumns(table) {
  const columns = {
    services: 'title, description',
    skills: 'name, level_label',
    process_steps: 'title, description',
    testimonials: 'client_name, review',
    faqs: 'question, answer',
    navigation_items: 'label, url',
  };
  return columns[table] || 'id';
}

router.post('/resources/:name', requireAdmin, guardWrite, async (req, res, next) => {
  try {
    const resource = RESOURCES[req.params.name];
    if (!resource) return res.status(404).json({ error: 'Unknown section.' });
    const id = await insertRow(resource.table, resource.build(req.body));
    await logActivity(req.admin.id, 'create', resource.table, id, text(req.body.title || req.body.name || req.body.label || req.body.question, 120));
    const [row] = await query(`SELECT * FROM ${resource.table} WHERE id = ?`, [id]);
    res.status(201).json(row);
  } catch (error) {
    next(error);
  }
});

router.put('/resources/:name/:id', requireAdmin, guardWrite, async (req, res, next) => {
  try {
    const resource = RESOURCES[req.params.name];
    if (!resource) return res.status(404).json({ error: 'Unknown section.' });
    const [current] = await query(`SELECT * FROM ${resource.table} WHERE id = ?`, [req.params.id]);
    if (!current) return res.status(404).json({ error: 'Record not found.' });
    await updateRow(resource.table, Number(req.params.id), resource.build(req.body, current));
    await logActivity(req.admin.id, 'update', resource.table, req.params.id, null);
    const [row] = await query(`SELECT * FROM ${resource.table} WHERE id = ?`, [req.params.id]);
    res.json(row);
  } catch (error) {
    next(error);
  }
});

router.delete('/resources/:name/:id', requireAdmin, guardWrite, async (req, res, next) => {
  try {
    const resource = RESOURCES[req.params.name];
    if (!resource) return res.status(404).json({ error: 'Unknown section.' });
    await query(`DELETE FROM ${resource.table} WHERE id = ?`, [req.params.id]);
    await logActivity(req.admin.id, 'delete', resource.table, req.params.id, null);
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

router.post('/resources/:name/reorder', requireAdmin, guardWrite, async (req, res, next) => {
  try {
    const resource = RESOURCES[req.params.name];
    if (!resource) return res.status(404).json({ error: 'Unknown section.' });
    const ids = Array.isArray(req.body?.ids) ? req.body.ids.map((id) => integer(id)).filter(Boolean) : [];
    for (let index = 0; index < ids.length; index += 1) {
      await query(`UPDATE ${resource.table} SET sort_order = ? WHERE id = ?`, [index + 1, ids[index]]);
    }
    await logActivity(req.admin.id, 'reorder', resource.table, null, null);
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

function planData(body, current = {}) {
  const name = text(body.name, 120);
  const price = text(body.price, 40);
  if (!name || !price) throw httpError(400, 'Package name and price are required.');
  return {
    name,
    slug: slugify(body.slug || name),
    price,
    period: text(body.period, 40) || '/month',
    description: text(body.description, 2000),
    cta_label: text(body.cta_label, 120),
    cta_url: text(body.cta_url, 500) || '/contact',
    featured: flag(body.featured),
    sort_order: integer(body.sort_order, current.sort_order || 0),
    status: ['draft', 'published', 'unpublished'].includes(body.status) ? body.status : current.status || 'published',
  };
}

async function saveFeatures(planId, features) {
  await query('DELETE FROM pricing_features WHERE plan_id = ?', [planId]);
  const list = Array.isArray(features) ? features : [];
  for (let index = 0; index < list.length; index += 1) {
    const feature = text(list[index]?.feature ?? list[index], 255);
    if (!feature) continue;
    await insertRow('pricing_features', {
      plan_id: planId,
      feature,
      included: flag(list[index]?.included ?? 1),
      sort_order: index + 1,
    });
  }
}

async function planWithFeatures(id) {
  const [plan] = await query('SELECT * FROM pricing_plans WHERE id = ?', [id]);
  const features = await query('SELECT * FROM pricing_features WHERE plan_id = ? ORDER BY sort_order', [id]);
  return { ...plan, features };
}

router.get('/pricing', requireAdmin, async (_req, res, next) => {
  try {
    const plans = await query('SELECT * FROM pricing_plans ORDER BY sort_order, id');
    const features = await query('SELECT * FROM pricing_features ORDER BY sort_order, id');
    res.json(plans.map((plan) => ({ ...plan, features: features.filter((item) => item.plan_id === plan.id) })));
  } catch (error) {
    next(error);
  }
});

router.post('/pricing', requireAdmin, guardWrite, async (req, res, next) => {
  try {
    const id = await insertRow('pricing_plans', planData(req.body));
    await saveFeatures(id, req.body.features);
    await logActivity(req.admin.id, 'create', 'pricing_plans', id, text(req.body.name, 80));
    res.status(201).json(await planWithFeatures(id));
  } catch (error) {
    next(error);
  }
});

router.put('/pricing/:id', requireAdmin, guardWrite, async (req, res, next) => {
  try {
    const [current] = await query('SELECT * FROM pricing_plans WHERE id = ?', [req.params.id]);
    if (!current) return res.status(404).json({ error: 'Package not found.' });
    await updateRow('pricing_plans', Number(req.params.id), planData(req.body, current));
    await saveFeatures(Number(req.params.id), req.body.features);
    await logActivity(req.admin.id, 'update', 'pricing_plans', req.params.id, null);
    res.json(await planWithFeatures(req.params.id));
  } catch (error) {
    next(error);
  }
});

router.delete('/pricing/:id', requireAdmin, guardWrite, async (req, res, next) => {
  try {
    await query('DELETE FROM pricing_plans WHERE id = ?', [req.params.id]);
    await logActivity(req.admin.id, 'delete', 'pricing_plans', req.params.id, null);
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

function caseData(body, current = {}) {
  const projectName = text(body.project_name, 180);
  if (!projectName) throw httpError(400, 'Project name is required.');
  return {
    project_name: projectName,
    slug: slugify(body.slug || projectName),
    client_name: text(body.client_name, 180),
    category: text(body.category, 120),
    location: text(body.location, 120),
    thumbnail: text(body.thumbnail, 500),
    description: text(body.description, 4000),
    challenge: text(body.challenge, 4000),
    strategy: text(body.strategy, 4000),
    implementation: text(body.implementation, 4000),
    results: text(body.results, 4000),
    metrics: jsonValue(body.metrics && typeof body.metrics === 'object' ? body.metrics : {}),
    project_url: text(body.project_url, 500),
    featured: flag(body.featured),
    sort_order: integer(body.sort_order, current.sort_order || 0),
    status: ['draft', 'published', 'unpublished'].includes(body.status) ? body.status : current.status || 'draft',
  };
}

async function saveGallery(caseId, gallery) {
  await query('DELETE FROM case_study_images WHERE case_study_id = ?', [caseId]);
  const list = Array.isArray(gallery) ? gallery : [];
  for (let index = 0; index < list.length; index += 1) {
    const url = text(list[index]?.url ?? list[index], 500);
    if (!url) continue;
    await insertRow('case_study_images', {
      case_study_id: caseId,
      url,
      alt_text: text(list[index]?.alt_text, 255),
      sort_order: index + 1,
    });
  }
}

router.get('/case-studies', requireAdmin, async (_req, res, next) => {
  try {
    const rows = await query('SELECT * FROM case_studies ORDER BY sort_order, id');
    const images = await query('SELECT * FROM case_study_images ORDER BY sort_order, id');
    res.json(rows.map((row) => ({ ...row, gallery: images.filter((image) => image.case_study_id === row.id) })));
  } catch (error) {
    next(error);
  }
});

router.post('/case-studies', requireAdmin, guardWrite, async (req, res, next) => {
  try {
    const id = await insertRow('case_studies', caseData(req.body));
    await saveGallery(id, req.body.gallery);
    await logActivity(req.admin.id, 'create', 'case_studies', id, text(req.body.project_name, 80));
    const [row] = await query('SELECT * FROM case_studies WHERE id = ?', [id]);
    res.status(201).json(row);
  } catch (error) {
    next(error);
  }
});

router.put('/case-studies/:id', requireAdmin, guardWrite, async (req, res, next) => {
  try {
    const [current] = await query('SELECT * FROM case_studies WHERE id = ?', [req.params.id]);
    if (!current) return res.status(404).json({ error: 'Case study not found.' });
    await updateRow('case_studies', Number(req.params.id), caseData(req.body, current));
    await saveGallery(Number(req.params.id), req.body.gallery);
    await logActivity(req.admin.id, 'update', 'case_studies', req.params.id, null);
    const [row] = await query('SELECT * FROM case_studies WHERE id = ?', [req.params.id]);
    res.json(row);
  } catch (error) {
    next(error);
  }
});

router.delete('/case-studies/:id', requireAdmin, guardWrite, async (req, res, next) => {
  try {
    await query('DELETE FROM case_studies WHERE id = ?', [req.params.id]);
    await logActivity(req.admin.id, 'delete', 'case_studies', req.params.id, null);
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

const SINGLETONS = {
  hero: {
    table: 'hero_content',
    build: (body) => ({
      eyebrow: text(body.eyebrow, 180),
      heading: text(body.heading, 255),
      highlight: text(body.highlight, 255),
      description: html(body.description),
      portrait: text(body.portrait, 500),
      background_image: text(body.background_image, 500),
      cta_text: text(body.cta_text, 120),
      cta_url: text(body.cta_url, 500),
      secondary_text: text(body.secondary_text, 120),
      secondary_url: text(body.secondary_url, 500),
      socials: jsonValue(body.socials || []),
      expertise: jsonValue(body.expertise || []),
    }),
  },
  about: {
    table: 'about_content',
    build: (body) => ({
      heading: text(body.heading, 255),
      description: html(body.description),
      image: text(body.image, 500),
      bullets: jsonValue(body.bullets || []),
      experience: text(body.experience, 255),
      location: text(body.location, 255),
      socials: jsonValue(body.socials || []),
    }),
  },
  footer: {
    table: 'footer_settings',
    build: (body) => ({
      about_text: text(body.about_text, 2000),
      copyright: text(body.copyright, 255),
      socials: jsonValue(body.socials || []),
      columns: jsonValue(body.columns || []),
    }),
  },
  contact: {
    table: 'contact_settings',
    build: (body) => ({
      phone: text(body.phone, 40),
      email: text(body.email, 190),
      whatsapp: text(body.whatsapp, 40),
      location: text(body.location, 500),
      hours: text(body.hours, 180),
      socials: jsonValue(body.socials || []),
      form_labels: jsonValue(body.form_labels || {}),
      cta_text: text(body.cta_text, 180),
    }),
  },
  appearance: {
    table: 'appearance_settings',
    build: (body) => ({
      accent: /^#[0-9a-fA-F]{6}$/.test(body.accent || '') ? body.accent : '#FF6B00',
      logo: text(body.logo, 500),
      favicon: text(body.favicon, 500),
      light_bg: text(body.light_bg, 20),
      dark_bg: text(body.dark_bg, 20),
      font: text(body.font, 80),
      button_radius: text(body.button_radius, 20),
    }),
  },
  interaction: {
    table: 'interaction_settings',
    build: (body) => ({
      animations_enabled: flag(body.animations_enabled ?? 1),
      animation_style: ['soft', 'none'].includes(body.animation_style) ? body.animation_style : 'soft',
      intensity: ['low', 'normal'].includes(body.intensity) ? body.intensity : 'normal',
      hover_enabled: flag(body.hover_enabled ?? 1),
      scroll_reveal: flag(body.scroll_reveal ?? 1),
      sound_enabled: flag(body.sound_enabled ?? 1),
      sound_volume: Math.min(1, Math.max(0, Number(body.sound_volume ?? 1) || 0)),
      sound_url: text(body.sound_url, 500),
    }),
  },
};

router.get('/settings/:name', requireAdmin, async (req, res, next) => {
  try {
    const item = SINGLETONS[req.params.name];
    if (!item) return res.status(404).json({ error: 'Unknown settings.' });
    const [row] = await query(`SELECT * FROM ${item.table} WHERE id = 1`);
    res.json(row || { id: 1 });
  } catch (error) {
    next(error);
  }
});

router.put('/settings/:name', requireAdmin, guardWrite, async (req, res, next) => {
  try {
    const item = SINGLETONS[req.params.name];
    if (!item) return res.status(404).json({ error: 'Unknown settings.' });
    const data = { id: 1, ...item.build(req.body) };
    const [existing] = await query(`SELECT id FROM ${item.table} WHERE id = 1`);
    if (existing) await updateRow(item.table, 1, item.build(req.body));
    else await insertRow(item.table, data);
    await logActivity(req.admin.id, 'update', item.table, 1, null);
    const [row] = await query(`SELECT * FROM ${item.table} WHERE id = 1`);
    res.json(row);
  } catch (error) {
    next(error);
  }
});

async function categoryId(name) {
  const label = text(name, 120);
  if (!label) return null;
  const slug = slugify(label);
  const [existing] = await query('SELECT id FROM blog_categories WHERE slug = ?', [slug]);
  if (existing) return existing.id;
  return insertRow('blog_categories', { name: label, slug });
}

async function syncTags(postId, tags) {
  await query('DELETE FROM blog_post_tags WHERE post_id = ?', [postId]);
  const names = Array.isArray(tags) ? tags : String(tags || '').split(',');
  for (const name of names) {
    const label = text(name, 80);
    if (!label) continue;
    const slug = slugify(label);
    let [tag] = await query('SELECT id FROM blog_tags WHERE slug = ?', [slug]);
    if (!tag) {
      const id = await insertRow('blog_tags', { name: label, slug });
      tag = { id };
    }
    await query('INSERT IGNORE INTO blog_post_tags (post_id, tag_id) VALUES (?, ?)', [postId, tag.id]);
  }
}

function postData(body, current = {}) {
  const title = text(body.title, 255);
  if (!title) throw httpError(400, 'Title is required.');
  const status = ['draft', 'published', 'unpublished', 'scheduled'].includes(body.status) ? body.status : current.status || 'draft';
  return {
    title,
    slug: slugify(body.slug || title),
    excerpt: text(body.excerpt, 2000),
    content: html(body.content),
    image: text(body.image, 500),
    image_alt: text(body.image_alt, 255),
    author: text(body.author, 120) || 'Anirudh Kumar',
    reading_time: text(body.reading_time, 40),
    display_date: text(body.display_date, 40),
    toc_enabled: flag(body.toc_enabled ?? 1),
    toc_overrides: jsonValue(body.toc_overrides || null),
    seo_title: text(body.seo_title, 180),
    seo_description: text(body.seo_description, 300),
    canonical_url: text(body.canonical_url, 500),
    og_image: text(body.og_image, 500),
    status,
    publish_at: body.publish_at ? text(body.publish_at, 30)?.replace('T', ' ') : null,
  };
}

async function postWithMeta(id) {
  const [post] = await query(
    `SELECT p.*, c.name AS category_name FROM blog_posts p LEFT JOIN blog_categories c ON c.id = p.category_id WHERE p.id = ?`,
    [id]
  );
  const tags = await query(
    `SELECT t.name FROM blog_post_tags pt JOIN blog_tags t ON t.id = pt.tag_id WHERE pt.post_id = ?`,
    [id]
  );
  return { ...post, tags: tags.map((tag) => tag.name) };
}

router.get('/posts', requireAdmin, async (req, res, next) => {
  try {
    const q = text(req.query.q, 80);
    const status = text(req.query.status, 20);
    const where = [];
    const params = [];
    if (q) {
      where.push('(p.title LIKE ? OR p.slug LIKE ?)');
      params.push(`%${q}%`, `%${q}%`);
    }
    if (['draft', 'published', 'unpublished', 'scheduled'].includes(status)) {
      where.push('p.status = ?');
      params.push(status);
    }
    const posts = await query(
      `SELECT p.id, p.title, p.slug, p.status, p.display_date, p.publish_at, p.updated_at, c.name AS category_name
       FROM blog_posts p LEFT JOIN blog_categories c ON c.id = p.category_id
       ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
       ORDER BY p.updated_at DESC`,
      params
    );
    res.json(posts);
  } catch (error) {
    next(error);
  }
});

router.get('/posts/:id', requireAdmin, async (req, res, next) => {
  try {
    const post = await postWithMeta(req.params.id);
    if (!post?.id) return res.status(404).json({ error: 'Post not found.' });
    res.json(post);
  } catch (error) {
    next(error);
  }
});

router.post('/posts', requireAdmin, guardWrite, async (req, res, next) => {
  try {
    const data = postData(req.body);
    data.category_id = await categoryId(req.body.category);
    const id = await insertRow('blog_posts', data);
    await syncTags(id, req.body.tags);
    await logActivity(req.admin.id, 'create', 'blog_posts', id, data.title);
    res.status(201).json(await postWithMeta(id));
  } catch (error) {
    next(error);
  }
});

router.put('/posts/:id', requireAdmin, guardWrite, async (req, res, next) => {
  try {
    const [current] = await query('SELECT * FROM blog_posts WHERE id = ?', [req.params.id]);
    if (!current) return res.status(404).json({ error: 'Post not found.' });
    const data = postData(req.body, current);
    data.category_id = await categoryId(req.body.category);
    await updateRow('blog_posts', Number(req.params.id), data);
    await syncTags(Number(req.params.id), req.body.tags);
    await logActivity(req.admin.id, 'update', 'blog_posts', req.params.id, data.title);
    res.json(await postWithMeta(req.params.id));
  } catch (error) {
    next(error);
  }
});

router.post('/posts/:id/duplicate', requireAdmin, guardWrite, async (req, res, next) => {
  try {
    const source = await postWithMeta(req.params.id);
    if (!source?.id) return res.status(404).json({ error: 'Post not found.' });
    const id = await insertRow('blog_posts', {
      title: `${source.title} copy`,
      slug: slugify(`${source.slug}-copy-${Date.now().toString().slice(-4)}`),
      excerpt: source.excerpt,
      content: source.content,
      image: source.image,
      image_alt: source.image_alt,
      author: source.author,
      category_id: source.category_id,
      reading_time: source.reading_time,
      display_date: source.display_date,
      toc_enabled: source.toc_enabled,
      toc_overrides: source.toc_overrides ? jsonValue(source.toc_overrides) : null,
      seo_title: source.seo_title,
      seo_description: source.seo_description,
      canonical_url: null,
      og_image: source.og_image,
      status: 'draft',
      publish_at: null,
    });
    await syncTags(id, source.tags);
    await logActivity(req.admin.id, 'duplicate', 'blog_posts', id, source.title);
    res.status(201).json(await postWithMeta(id));
  } catch (error) {
    next(error);
  }
});

router.delete('/posts/:id', requireAdmin, guardWrite, async (req, res, next) => {
  try {
    await query('DELETE FROM blog_posts WHERE id = ?', [req.params.id]);
    await logActivity(req.admin.id, 'delete', 'blog_posts', req.params.id, null);
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

router.get('/categories', requireAdmin, async (_req, res, next) => {
  try {
    res.json(await query('SELECT * FROM blog_categories ORDER BY name'));
  } catch (error) {
    next(error);
  }
});

router.get('/seo', requireAdmin, async (_req, res, next) => {
  try {
    res.json(await query('SELECT * FROM seo_pages ORDER BY path'));
  } catch (error) {
    next(error);
  }
});

router.put('/seo', requireAdmin, guardWrite, async (req, res, next) => {
  try {
    const pagePath = text(req.body.path, 190);
    if (!pagePath || !pagePath.startsWith('/')) return res.status(400).json({ error: 'Path must start with /.' });
    const data = {
      path: pagePath,
      title: text(req.body.title, 180),
      description: text(req.body.description, 300),
      canonical: text(req.body.canonical, 500),
      og_title: text(req.body.og_title, 180),
      og_description: text(req.body.og_description, 300),
      og_image: text(req.body.og_image, 500),
      robots: text(req.body.robots, 40) || 'index,follow',
    };
    await query(
      `INSERT INTO seo_pages (path, title, description, canonical, og_title, og_description, og_image, robots)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE title = VALUES(title), description = VALUES(description), canonical = VALUES(canonical),
         og_title = VALUES(og_title), og_description = VALUES(og_description), og_image = VALUES(og_image), robots = VALUES(robots)`,
      [data.path, data.title, data.description, data.canonical, data.og_title, data.og_description, data.og_image, data.robots]
    );
    await logActivity(req.admin.id, 'update', 'seo_pages', null, data.path);
    const [row] = await query('SELECT * FROM seo_pages WHERE path = ?', [pagePath]);
    res.json(row);
  } catch (error) {
    next(error);
  }
});

router.get('/enquiries', requireAdmin, async (req, res, next) => {
  try {
    const status = text(req.query.status, 20);
    const q = text(req.query.q, 80);
    const where = [];
    const params = [];
    if (['new', 'read', 'in_progress', 'closed'].includes(status)) {
      where.push('status = ?');
      params.push(status);
    }
    if (q) {
      where.push('(name LIKE ? OR phone LIKE ? OR email LIKE ? OR message LIKE ?)');
      params.push(`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`);
    }
    const rows = await query(
      `SELECT * FROM contact_enquiries ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY id DESC`,
      params
    );
    res.json(rows);
  } catch (error) {
    next(error);
  }
});

router.get('/enquiries.csv', requireAdmin, async (_req, res, next) => {
  try {
    const rows = await query('SELECT id, name, phone, email, website, service, message, status, notes, created_at FROM contact_enquiries ORDER BY id DESC');
    const header = ['id', 'name', 'phone', 'email', 'website', 'service', 'message', 'status', 'notes', 'created_at'];
    const csv = [header.join(',')]
      .concat(rows.map((row) => header.map((key) => `"${String(row[key] ?? '').replace(/"/g, '""')}"`).join(',')))
      .join('\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="enquiries.csv"');
    res.send(csv);
  } catch (error) {
    next(error);
  }
});

router.put('/enquiries/:id', requireAdmin, guardWrite, async (req, res, next) => {
  try {
    const status = ['new', 'read', 'in_progress', 'closed'].includes(req.body.status) ? req.body.status : 'read';
    await query('UPDATE contact_enquiries SET status = ?, notes = ? WHERE id = ?', [status, text(req.body.notes, 4000), req.params.id]);
    await logActivity(req.admin.id, 'update', 'contact_enquiries', req.params.id, status);
    const [row] = await query('SELECT * FROM contact_enquiries WHERE id = ?', [req.params.id]);
    res.json(row);
  } catch (error) {
    next(error);
  }
});

router.delete('/enquiries/:id', requireAdmin, guardWrite, async (req, res, next) => {
  try {
    await query('DELETE FROM contact_enquiries WHERE id = ?', [req.params.id]);
    await logActivity(req.admin.id, 'delete', 'contact_enquiries', req.params.id, null);
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

async function storeImage(file) {
  let width = null;
  let height = null;
  try {
    const { imageSize } = await import('image-size');
    const size = imageSize(file.buffer);
    width = size.width || null;
    height = size.height || null;
  } catch {
    width = null;
    height = null;
  }
  if (process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET) {
    const timestamp = Math.floor(Date.now() / 1000);
    const signature = crypto.createHash('sha1').update(`timestamp=${timestamp}${process.env.CLOUDINARY_API_SECRET}`).digest('hex');
    const body = new FormData();
    body.append('file', new Blob([file.buffer], { type: file.mimetype }), file.originalname);
    body.append('timestamp', String(timestamp));
    body.append('api_key', process.env.CLOUDINARY_API_KEY);
    body.append('signature', signature);
    const response = await fetch(`https://api.cloudinary.com/v1_1/${process.env.CLOUDINARY_CLOUD_NAME}/image/upload`, {
      method: 'POST',
      body,
    });
    const payload = await response.json();
    if (!response.ok) throw httpError(502, payload?.error?.message || 'Image host rejected the upload.');
    const url = String(payload.secure_url || '').replace('/upload/', '/upload/f_auto,q_auto/');
    return { url, width: payload.width || width, height: payload.height || height };
  }
  const safeName = `${Date.now()}-${slugify(path.parse(file.originalname).name)}${path.extname(file.originalname).toLowerCase()}`;
  await fs.promises.writeFile(path.join(uploadDir, safeName), file.buffer);
  return { url: `/uploads/${safeName}`, width, height };
}

router.get('/media', requireAdmin, async (req, res, next) => {
  try {
    const q = text(req.query.q, 80);
    const folder = text(req.query.folder, 120);
    const where = [];
    const params = [];
    if (q) {
      where.push('(file_name LIKE ? OR alt_text LIKE ?)');
      params.push(`%${q}%`, `%${q}%`);
    }
    if (folder) {
      where.push('folder = ?');
      params.push(folder);
    }
    res.json(await query(`SELECT * FROM media ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY id DESC`, params));
  } catch (error) {
    next(error);
  }
});

router.post('/media', requireAdmin, guardWrite, upload.single('file'), async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'Choose an image.' });
    const stored = await storeImage(req.file);
    const id = await insertRow('media', {
      file_name: text(req.body.file_name || req.file.originalname, 255),
      url: stored.url,
      alt_text: text(req.body.alt_text, 255),
      folder: text(req.body.folder, 120) || 'general',
      mime: req.file.mimetype,
      bytes: req.file.size,
      width: stored.width,
      height: stored.height,
    });
    await logActivity(req.admin.id, 'upload', 'media', id, stored.url);
    const [row] = await query('SELECT * FROM media WHERE id = ?', [id]);
    res.status(201).json(row);
  } catch (error) {
    next(error);
  }
});

router.put('/media/:id', requireAdmin, guardWrite, async (req, res, next) => {
  try {
    await query('UPDATE media SET file_name = ?, alt_text = ?, folder = ? WHERE id = ?', [
      text(req.body.file_name, 255),
      text(req.body.alt_text, 255),
      text(req.body.folder, 120) || 'general',
      req.params.id,
    ]);
    const [row] = await query('SELECT * FROM media WHERE id = ?', [req.params.id]);
    res.json(row);
  } catch (error) {
    next(error);
  }
});

router.delete('/media/:id', requireAdmin, guardWrite, async (req, res, next) => {
  try {
    const [file] = await query('SELECT * FROM media WHERE id = ?', [req.params.id]);
    if (!file) return res.status(404).json({ error: 'File not found.' });
    const [used] = await query(
      `SELECT
        (SELECT COUNT(*) FROM services WHERE image = ?) +
        (SELECT COUNT(*) FROM blog_posts WHERE image = ? OR og_image = ?) +
        (SELECT COUNT(*) FROM case_studies WHERE thumbnail = ?) +
        (SELECT COUNT(*) FROM case_study_images WHERE url = ?) +
        (SELECT COUNT(*) FROM testimonials WHERE photo = ?) +
        (SELECT COUNT(*) FROM hero_content WHERE portrait = ? OR background_image = ?) AS total`,
      [file.url, file.url, file.url, file.url, file.url, file.url, file.url, file.url]
    );
    if (used.total > 0 && req.query.confirm !== '1') {
      return res.status(409).json({ error: 'This image is used by published content. Delete again to confirm.', used: used.total });
    }
    await query('DELETE FROM media WHERE id = ?', [file.id]);
    if (file.url.startsWith('/uploads/')) {
      const localPath = path.join(uploadDir, path.basename(file.url));
      await fs.promises.unlink(localPath).catch(() => {});
    }
    await logActivity(req.admin.id, 'delete', 'media', file.id, file.url);
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

export default router;
