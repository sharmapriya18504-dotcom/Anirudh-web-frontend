import crypto from 'crypto';

const ALLOWED = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const MAX_BYTES = 5 * 1024 * 1024;
const REQUIRED_ENV = ['CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET'];

function fail(status, message) {
  const error = new Error(message);
  error.status = status;
  throw error;
}

function envValue(name) {
  return String(process.env[name] || '').trim();
}

export function cloudinaryConfigError() {
  const missing = REQUIRED_ENV.filter((name) => !envValue(name));
  if (missing.length) {
    return `Cloudinary is not configured. Set ${missing.join(', ')} in the server environment. Do not prefix these names with NEXT_PUBLIC_.`;
  }
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(envValue('CLOUDINARY_CLOUD_NAME'))) {
    return 'CLOUDINARY_CLOUD_NAME is not a valid Cloudinary cloud name.';
  }
  return '';
}

export function cloudinaryConfigured() {
  return cloudinaryConfigError() === '';
}

function assertConfigured() {
  const message = cloudinaryConfigError();
  if (message) fail(503, message);
}

export function assertImageFile({ name, type, buffer }) {
  if (!buffer || !buffer.length) fail(400, 'Choose an image.');
  if (!ALLOWED.has(type)) fail(400, 'Use a PNG, JPG, WEBP, or GIF image.');
  if (buffer.length > MAX_BYTES) fail(400, 'Image must be 5 MB or smaller.');
  if (!magicMatches(buffer, type)) fail(400, 'The file content does not match an allowed image.');
  const safeName = String(name || 'image').replace(/[^\w.\- ]+/g, '').slice(0, 180) || 'image';
  return { name: safeName, type, buffer };
}

function magicMatches(buffer, type) {
  if (type === 'image/png') return buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
  if (type === 'image/jpeg') return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  if (type === 'image/gif') return buffer.slice(0, 6).toString('ascii') === 'GIF87a' || buffer.slice(0, 6).toString('ascii') === 'GIF89a';
  if (type === 'image/webp') return buffer.slice(0, 4).toString('ascii') === 'RIFF' && buffer.slice(8, 12).toString('ascii') === 'WEBP';
  return false;
}

function sign(params) {
  const serialized = Object.keys(params).sort().map((key) => `${key}=${params[key]}`).join('&');
  return crypto.createHash('sha1').update(`${serialized}${envValue('CLOUDINARY_API_SECRET')}`).digest('hex');
}

export async function uploadToCloudinary(file, folder = 'anirudh-kumar') {
  const checked = assertImageFile(file);
  assertConfigured();
  const timestamp = Math.floor(Date.now() / 1000);
  const params = { folder, timestamp };
  const body = new FormData();
  body.append('file', new Blob([checked.buffer], { type: checked.type }), checked.name);
  body.append('api_key', envValue('CLOUDINARY_API_KEY'));
  body.append('timestamp', String(timestamp));
  body.append('folder', folder);
  body.append('signature', sign(params));
  const response = await fetch(`https://api.cloudinary.com/v1_1/${envValue('CLOUDINARY_CLOUD_NAME')}/image/upload`, {
    method: 'POST',
    body,
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) fail(502, payload?.error?.message || 'Image host rejected the upload.');
  const url = String(payload.secure_url || '');
  if (!url.startsWith('https://res.cloudinary.com/')) fail(502, 'Image host did not return a secure URL.');
  return {
    url: url.replace('/upload/', '/upload/f_auto,q_auto/'),
    publicId: payload.public_id || null,
    width: payload.width || null,
    height: payload.height || null,
    bytes: payload.bytes || checked.buffer.length,
    mime: checked.type,
    fileName: checked.name,
  };
}

export async function destroyCloudinary(publicId) {
  if (!publicId || !cloudinaryConfigured()) return false;
  const timestamp = Math.floor(Date.now() / 1000);
  const params = { public_id: publicId, timestamp };
  const body = new FormData();
  body.append('public_id', publicId);
  body.append('api_key', envValue('CLOUDINARY_API_KEY'));
  body.append('timestamp', String(timestamp));
  body.append('signature', sign(params));
  const response = await fetch(`https://api.cloudinary.com/v1_1/${envValue('CLOUDINARY_CLOUD_NAME')}/image/destroy`, {
    method: 'POST',
    body,
  });
  const payload = await response.json().catch(() => ({}));
  return response.ok && (payload.result === 'ok' || payload.result === 'not found');
}
