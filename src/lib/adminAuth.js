import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { cookies } from 'next/headers';
import { prisma } from './prisma.js';

const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 8;
const attempts = new Map();

function secret() {
  const value = process.env.JWT_SECRET || '';
  if (value.length < 24) throw new Error('JWT_SECRET must be at least 24 characters.');
  return value;
}

function cookieBase() {
  return {
    sameSite: 'lax',
    secure: process.env.COOKIE_SECURE === 'true',
    path: '/',
    maxAge: 12 * 60 * 60,
  };
}

export function clientIp(request) {
  const forwarded = request.headers.get('x-forwarded-for') || '';
  return forwarded.split(',')[0].trim() || 'local';
}

export function assertLoginAllowed(ip) {
  const now = Date.now();
  const recent = (attempts.get(ip) || []).filter((time) => now - time < WINDOW_MS);
  if (recent.length >= MAX_ATTEMPTS) {
    const error = new Error('Too many login attempts. Try again in 15 minutes.');
    error.status = 429;
    throw error;
  }
  recent.push(now);
  attempts.set(ip, recent);
}

export async function loginAdmin(id, password) {
  const email = String(id || '').trim().toLowerCase().slice(0, 190);
  const admin = email
    ? await prisma.admin.findUnique({ where: { email } })
    : null;
  const matches = admin ? await bcrypt.compare(String(password || ''), admin.passwordHash) : false;
  if (!matches) {
    const error = new Error('ID or password is incorrect.');
    error.status = 401;
    throw error;
  }

  const token = jwt.sign({ sub: admin.id, email: admin.email }, secret(), { expiresIn: '12h' });
  const csrf = crypto.randomBytes(24).toString('hex');
  const base = cookieBase();
  cookies().set('ak_admin', token, { ...base, httpOnly: true });
  cookies().set('ak_csrf', csrf, { ...base, httpOnly: false });

  await prisma.activityLog.create({
    data: {
      adminId: admin.id,
      action: 'login',
      entity: 'admins',
      entityId: String(admin.id),
    },
  });

  return { id: admin.id, email: admin.email };
}

export async function currentAdmin() {
  const token = cookies().get('ak_admin')?.value;
  if (!token) return null;
  try {
    const payload = jwt.verify(token, secret());
    return prisma.admin.findUnique({
      where: { id: Number(payload.sub) },
      select: { id: true, email: true },
    });
  } catch {
    return null;
  }
}

export async function requireAdmin() {
  const admin = await currentAdmin();
  if (!admin) {
    const error = new Error('Sign in required.');
    error.status = 401;
    throw error;
  }
  return admin;
}

export function assertCsrf(request) {
  const header = request.headers.get('x-csrf-token');
  const cookie = cookies().get('ak_csrf')?.value;
  if (!header || header !== cookie) {
    const error = new Error('Invalid CSRF token.');
    error.status = 403;
    throw error;
  }
}

export function clearAuthCookies() {
  const base = cookieBase();
  cookies().set('ak_admin', '', { ...base, httpOnly: true, maxAge: 0 });
  cookies().set('ak_csrf', '', { ...base, httpOnly: false, maxAge: 0 });
}

export function jsonError(error) {
  if (error?.code === 'P2002') {
    return Response.json({ error: 'That slug or name is already used.' }, { status: 400 });
  }
  const status = error.status || 500;
  const message = status === 500 ? 'Something went wrong.' : error.message;
  return Response.json({ error: message }, { status });
}
