import { prisma } from './prisma.js';
import { recordActivity } from './content.js';
import { cloudinaryConfigError, cloudinaryConfigured, destroyCloudinary, uploadToCloudinary } from './cloudinary.js';

function fail(status, message) {
  const error = new Error(message);
  error.status = status;
  throw error;
}

function text(value, max = 255) {
  if (value == null) return null;
  const clean = String(value).replace(/\u0000/g, '').trim();
  return clean ? clean.slice(0, max) : null;
}

export function presentMedia(row) {
  if (!row) return null;
  return {
    id: row.id,
    file_name: row.fileName,
    url: row.url,
    cloudinary_public_id: row.cloudinaryPublicId,
    alt_text: row.altText,
    folder: row.folder,
    mime: row.mime,
    bytes: row.bytes,
    width: row.width,
    height: row.height,
    created_at: row.createdAt,
  };
}

export async function listMedia(filters = {}) {
  const q = text(filters.q, 80);
  const folder = text(filters.folder, 120);
  const where = {};
  if (folder) where.folder = folder;
  if (q) {
    where.OR = [
      { fileName: { contains: q } },
      { altText: { contains: q } },
    ];
  }
  const rows = await prisma.media.findMany({ where, orderBy: { id: 'desc' } });
  return rows.map(presentMedia);
}

async function readUpload(form) {
  const file = form.get('file');
  if (!file || typeof file.arrayBuffer !== 'function') fail(400, 'Choose an image.');
  return {
    name: file.name,
    type: file.type,
    buffer: Buffer.from(await file.arrayBuffer()),
  };
}

export async function createMedia(admin, form) {
  const uploaded = await uploadToCloudinary(await readUpload(form), text(form.get('folder'), 120) || 'anirudh-kumar');
  try {
    const row = await prisma.media.create({
      data: {
        fileName: text(form.get('file_name'), 255) || uploaded.fileName,
        url: uploaded.url,
        cloudinaryPublicId: uploaded.publicId,
        altText: text(form.get('alt_text'), 255),
        folder: text(form.get('folder'), 120) || 'general',
        mime: uploaded.mime,
        bytes: uploaded.bytes,
        width: uploaded.width,
        height: uploaded.height,
      },
    });
    await recordActivity(admin, 'upload', 'media', row.id, row.url);
    return presentMedia(row);
  } catch (error) {
    await destroyCloudinary(uploaded.publicId);
    throw error;
  }
}

export async function updateMedia(admin, id, body) {
  const current = await prisma.media.findUnique({ where: { id } });
  if (!current) fail(404, 'File not found.');
  const row = await prisma.media.update({
    where: { id },
    data: {
      fileName: text(body.file_name ?? body.fileName, 255) || current.fileName,
      altText: text(body.alt_text ?? body.altText, 255),
      folder: text(body.folder, 120) || 'general',
    },
  });
  await recordActivity(admin, 'update', 'media', id, row.fileName);
  return presentMedia(row);
}

export async function replaceMedia(admin, id, form) {
  const current = await prisma.media.findUnique({ where: { id } });
  if (!current) fail(404, 'File not found.');
  const uploaded = await uploadToCloudinary(await readUpload(form), current.folder || 'anirudh-kumar');
  let row;
  try {
    row = await prisma.media.update({
      where: { id },
      data: {
        fileName: text(form.get('file_name'), 255) || uploaded.fileName,
        url: uploaded.url,
        cloudinaryPublicId: uploaded.publicId,
        mime: uploaded.mime,
        bytes: uploaded.bytes,
        width: uploaded.width,
        height: uploaded.height,
      },
    });
  } catch (error) {
    await destroyCloudinary(uploaded.publicId);
    throw error;
  }
  if (current.cloudinaryPublicId && current.cloudinaryPublicId !== uploaded.publicId) {
    await destroyCloudinary(current.cloudinaryPublicId);
  }
  await recordActivity(admin, 'replace', 'media', id, row.url);
  return presentMedia(row);
}

async function usageCount(url) {
  const [services, posts, projects, images, testimonials, heroes] = await Promise.all([
    prisma.service.count({ where: { image: url } }),
    prisma.blogPost.count({ where: { OR: [{ image: url }, { ogImage: url }] } }),
    prisma.project.count({ where: { thumbnail: url } }),
    prisma.projectImage.count({ where: { url } }),
    prisma.testimonial.count({ where: { photo: url } }),
    prisma.hero.count({ where: { OR: [{ portrait: url }, { backgroundImage: url }] } }),
  ]);
  return services + posts + projects + images + testimonials + heroes;
}

export async function deleteMedia(admin, id, confirm) {
  const current = await prisma.media.findUnique({ where: { id } });
  if (!current) fail(404, 'File not found.');
  const used = await usageCount(current.url);
  if (used > 0 && confirm !== '1') {
    fail(409, 'This image is used by site content. Delete again to confirm.');
  }
  if (current.cloudinaryPublicId) {
    if (!cloudinaryConfigured()) fail(503, cloudinaryConfigError());
    const removed = await destroyCloudinary(current.cloudinaryPublicId);
    if (!removed) fail(502, 'The image host did not delete the file, so the library record was kept.');
  }
  await prisma.media.delete({ where: { id } });
  await recordActivity(admin, 'delete', 'media', id, current.url);
  return { ok: true };
}
