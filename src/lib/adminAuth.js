import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { cookies } from 'next/headers';
import { prisma } from './prisma.js';
import { assertTrustedOrigin } from './requestOrigin.js';

const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 8;
const ABSOLUTE_MS = 12 * 60 * 60 * 1000;
const IDLE_MS = 2 * 60 * 60 * 1000;
const attempts = new Map();

function cookieBase(maxAge = ABSOLUTE_MS / 1000) {
  return {
    sameSite: 'lax',
    secure: process.env.COOKIE_SECURE === 'true',
    path: '/',
    maxAge,
  };
}

export function hashToken(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

export function clientIp(request) {
  const forwarded = request.headers.get('x-forwarded-for') || '';
  return forwarded.split(',')[0].trim() || 'local';
}

function deviceLabel(userAgent) {
  return String(userAgent || 'Unknown device').slice(0, 255);
}

export function assertLoginAllowed(ip) {
  const now = Date.now();
  const recent = (attempts.get(ip) || []).filter((time) => now - time < WINDOW_MS);
  attempts.set(ip, recent);
  if (recent.length >= MAX_ATTEMPTS) {
    const error = new Error('Too many login attempts. Try again in 15 minutes.');
    error.status = 429;
    throw error;
  }
}

function recordFailedAttempt(ip) {
  const now = Date.now();
  const recent = (attempts.get(ip) || []).filter((time) => now - time < WINDOW_MS);
  recent.push(now);
  attempts.set(ip, recent);
}

export function assertPasswordPolicy(password) {
  if (!/^(?=.*[A-Za-z])(?=.*\d).{8,72}$/.test(String(password || ''))) {
    const error = new Error('Use at least 8 characters with a letter and a number.');
    error.status = 400;
    throw error;
  }
}

async function recordActivity(adminId, action, entity, entityId) {
  await prisma.activityLog.create({
    data: {
      adminId: adminId || null,
      action,
      entity,
      entityId: entityId == null ? null : String(entityId).slice(0, 80),
    },
  });
}

async function cookieJar() {
  return cookies();
}

async function sessionFromCookie() {
  const jar = await cookieJar();
  const raw = jar.get('ak_admin')?.value;
  if (!raw) return null;
  return prisma.adminSession.findUnique({ where: { tokenHash: hashToken(raw) } });
}

function sessionIsLive(session, now = new Date()) {
  return Boolean(session)
    && !session.revokedAt
    && session.expiresAt > now
    && now.getTime() - session.lastSeenAt.getTime() <= IDLE_MS;
}

export async function loginAdmin(id, password, request) {
  const email = String(id || '').trim().toLowerCase().slice(0, 190);
  const admin = email ? await prisma.admin.findUnique({ where: { email } }) : null;
  const now = new Date();
  if (admin?.lockedUntil && admin.lockedUntil > now) {
    const error = new Error('Too many login attempts. Try again in 15 minutes.');
    error.status = 429;
    throw error;
  }
  const matches = admin ? await bcrypt.compare(String(password || ''), admin.passwordHash) : false;
  if (!matches) {
    recordFailedAttempt(request ? clientIp(request) : 'local');
    if (admin) {
      const failedLogins = admin.failedLogins + 1;
      await prisma.admin.update({
        where: { id: admin.id },
        data: failedLogins >= MAX_ATTEMPTS
          ? { failedLogins: 0, lockedUntil: new Date(now.getTime() + WINDOW_MS) }
          : { failedLogins },
      });
      await recordActivity(admin.id, 'login-failed', 'admins', admin.id);
    }
    const error = new Error('ID or password is incorrect.');
    error.status = 401;
    throw error;
  }

  const token = crypto.randomBytes(32).toString('hex');
  const csrf = crypto.randomBytes(24).toString('hex');
  const session = await prisma.adminSession.create({
    data: {
      adminId: admin.id,
      tokenHash: hashToken(token),
      csrfHash: hashToken(csrf),
      userAgent: deviceLabel(request?.headers?.get('user-agent')),
      ip: request ? clientIp(request).slice(0, 64) : null,
      expiresAt: new Date(now.getTime() + ABSOLUTE_MS),
    },
  });
  await prisma.admin.update({
    where: { id: admin.id },
    data: { failedLogins: 0, lockedUntil: null, lastLoginAt: now },
  });
  const base = cookieBase();
  const jar = await cookieJar();
  jar.set('ak_admin', token, { ...base, httpOnly: true });
  jar.set('ak_csrf', csrf, { ...base, httpOnly: false });
  await recordActivity(admin.id, 'login', 'admins', session.id);
  return { id: admin.id, email: admin.email, lastLoginAt: now };
}

export async function currentAdmin() {
  const session = await sessionFromCookie();
  if (!session || session.revokedAt) return null;
  const now = new Date();
  if (session.expiresAt <= now || now.getTime() - session.lastSeenAt.getTime() > IDLE_MS) {
    await prisma.adminSession.update({ where: { id: session.id }, data: { revokedAt: now } });
    return null;
  }
  if (now.getTime() - session.lastSeenAt.getTime() > 60 * 1000) {
    await prisma.adminSession.update({ where: { id: session.id }, data: { lastSeenAt: now } });
  }
  const admin = await prisma.admin.findUnique({
    where: { id: session.adminId },
    select: { id: true, email: true, lastLoginAt: true },
  });
  if (!admin) return null;
  return { ...admin, sessionId: session.id };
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

export async function assertCsrf(request) {
  assertTrustedOrigin(request);
  const header = request.headers.get('x-csrf-token');
  const jar = await cookieJar();
  const cookie = jar.get('ak_csrf')?.value;
  const session = await sessionFromCookie();
  if (!session) {
    const error = new Error('Sign in required.');
    error.status = 401;
    throw error;
  }
  const now = new Date();
  if (!sessionIsLive(session, now)) {
    if (!session.revokedAt) {
      await prisma.adminSession.update({ where: { id: session.id }, data: { revokedAt: now } });
    }
    const error = new Error('CSRF token has expired.');
    error.status = 403;
    throw error;
  }
  if (!header || !cookie || header !== cookie || hashToken(cookie) !== session.csrfHash) {
    const error = new Error('Invalid CSRF token.');
    error.status = 403;
    throw error;
  }
}

export async function guardAdminWrite(request) {
  await assertCsrf(request);
  return requireAdmin();
}

export async function clearAuthCookies() {
  const base = cookieBase(0);
  const jar = await cookieJar();
  jar.set('ak_admin', '', { ...base, httpOnly: true });
  jar.set('ak_csrf', '', { ...base, httpOnly: false });
}

export async function logoutAdmin() {
  const session = await sessionFromCookie();
  if (session && !session.revokedAt) {
    await prisma.adminSession.update({ where: { id: session.id }, data: { revokedAt: new Date() } });
    await recordActivity(session.adminId, 'logout', 'admin_sessions', session.id);
  }
  await clearAuthCookies();
}

export async function logoutRequest(request) {
  assertTrustedOrigin(request);
  const session = await sessionFromCookie();
  if (sessionIsLive(session)) await assertCsrf(request);
  await logoutAdmin();
}

export async function revokeAllSessions(adminId, action) {
  const result = await prisma.adminSession.updateMany({
    where: { adminId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  await recordActivity(adminId, action, 'admin_sessions', result.count);
  await clearAuthCookies();
  return result.count;
}

export async function changeAdminPassword(admin, currentPassword, nextPassword) {
  assertPasswordPolicy(nextPassword);
  const row = await prisma.admin.findUnique({ where: { id: admin.id } });
  const matches = row ? await bcrypt.compare(String(currentPassword || ''), row.passwordHash) : false;
  if (!matches) {
    const error = new Error('Current password is incorrect.');
    error.status = 400;
    throw error;
  }
  const passwordHash = await bcrypt.hash(nextPassword, 12);
  await prisma.$transaction([
    prisma.admin.update({ where: { id: admin.id }, data: { passwordHash, failedLogins: 0, lockedUntil: null } }),
    prisma.adminSession.updateMany({ where: { adminId: admin.id, revokedAt: null }, data: { revokedAt: new Date() } }),
    prisma.activityLog.create({
      data: { adminId: admin.id, action: 'change-password', entity: 'admins', entityId: String(admin.id) },
    }),
  ]);
  await clearAuthCookies();
}

export async function resetAdminPassword(rawToken, nextPassword) {
  assertPasswordPolicy(nextPassword);
  const tokenHash = hashToken(rawToken || '');
  const reset = rawToken
    ? await prisma.passwordReset.findFirst({ where: { tokenHash, usedAt: null, expiresAt: { gt: new Date() } } })
    : null;
  if (!reset) {
    const error = new Error('This reset link is no longer valid.');
    error.status = 400;
    throw error;
  }
  const passwordHash = await bcrypt.hash(nextPassword, 12);
  await prisma.$transaction([
    prisma.admin.update({ where: { id: reset.adminId }, data: { passwordHash, failedLogins: 0, lockedUntil: null } }),
    prisma.passwordReset.update({ where: { id: reset.id }, data: { usedAt: new Date() } }),
    prisma.adminSession.updateMany({ where: { adminId: reset.adminId, revokedAt: null }, data: { revokedAt: new Date() } }),
    prisma.activityLog.create({
      data: { adminId: reset.adminId, action: 'password-reset', entity: 'admins', entityId: String(reset.adminId) },
    }),
  ]);
}

export async function listSessions(admin) {
  const rows = await prisma.adminSession.findMany({
    where: { adminId: admin.id, revokedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { lastSeenAt: 'desc' },
    select: { id: true, userAgent: true, ip: true, createdAt: true, lastSeenAt: true, expiresAt: true },
  });
  return rows.map((row) => ({ ...row, current: row.id === admin.sessionId }));
}

export async function revokeSession(admin, sessionId) {
  const session = await prisma.adminSession.findFirst({
    where: { id: Number(sessionId), adminId: admin.id, revokedAt: null },
  });
  if (!session) {
    const error = new Error('Session not found.');
    error.status = 404;
    throw error;
  }
  await prisma.adminSession.update({ where: { id: session.id }, data: { revokedAt: new Date() } });
  await recordActivity(admin.id, 'session-revoke', 'admin_sessions', session.id);
  if (session.id === admin.sessionId) await clearAuthCookies();
  return { ok: true, signedOut: session.id === admin.sessionId };
}

export function jsonError(error) {
  if (error?.code === 'P2002') {
    return Response.json({ error: 'That slug or name is already used.' }, { status: 400 });
  }
  const status = error.status || 500;
  const message = status === 500 ? 'Something went wrong.' : error.message;
  return Response.json({ error: message }, { status });
}
