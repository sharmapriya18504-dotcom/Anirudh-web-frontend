import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { query } from './db.js';
import { sanitizeRichText } from '../../src/lib/sanitizeHtml.js';
import { assertExpressOrigin } from '../../src/lib/requestOrigin.js';

export function slugify(value) {
  const slug = String(value || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 180);
  return slug || 'item';
}

export function text(value, max = 500) {
  if (value == null) return null;
  return String(value).replace(/\u0000/g, '').trim().slice(0, max);
}

export function html(value, max = 500000) {
  return sanitizeRichText(value, max);
}

export function integer(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.round(number) : fallback;
}

export function flag(value) {
  return value === true || value === 1 || value === '1' || value === 'true' ? 1 : 0;
}

export function jsonValue(value) {
  if (value == null || value === '') return null;
  return JSON.stringify(value);
}

export function jwtSecret() {
  const secret = process.env.JWT_SECRET || '';
  if (secret.length < 24) throw new Error('JWT_SECRET must be at least 24 characters.');
  return secret;
}

export function signAdmin(admin) {
  return jwt.sign({ sub: admin.id, email: admin.email }, jwtSecret(), { expiresIn: '12h' });
}

export function readAdminToken(token) {
  return jwt.verify(token, jwtSecret());
}

export function authCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.COOKIE_SECURE === 'true',
    path: '/',
    maxAge: 12 * 60 * 60 * 1000,
  };
}

export function issueCsrf(res) {
  const token = crypto.randomBytes(24).toString('hex');
  res.cookie('ak_csrf', token, {
    httpOnly: false,
    sameSite: 'lax',
    secure: process.env.COOKIE_SECURE === 'true',
    path: '/',
    maxAge: 12 * 60 * 60 * 1000,
  });
  return token;
}

export function assertCsrf(req) {
  assertExpressOrigin(req);
  const header = req.get('x-csrf-token');
  if (!header || header !== req.cookies.ak_csrf) {
    const error = new Error('Invalid CSRF token.');
    error.status = 403;
    throw error;
  }
}

export async function logActivity(adminId, action, entity, entityId, detail) {
  await query(
    'INSERT INTO activity_logs (admin_id, action, entity, entity_id, detail) VALUES (?, ?, ?, ?, ?)',
    [adminId || null, action, entity, entityId == null ? null : String(entityId), detail ? String(detail).slice(0, 500) : null]
  );
}

export async function insertRow(table, data) {
  const keys = Object.keys(data);
  const result = await query(
    `INSERT INTO ${table} (${keys.join(', ')}) VALUES (${keys.map(() => '?').join(', ')})`,
    keys.map((key) => data[key])
  );
  return result.insertId;
}

export async function updateRow(table, id, data) {
  const keys = Object.keys(data);
  if (!keys.length) return;
  await query(
    `UPDATE ${table} SET ${keys.map((key) => `${key} = ?`).join(', ')} WHERE id = ?`,
    [...keys.map((key) => data[key]), id]
  );
}

export function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}
