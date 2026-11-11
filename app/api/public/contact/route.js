import { createPublicEnquiry } from '../../../../src/lib/content.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const WINDOW_MS = 10 * 60 * 1000;
const MAX_MESSAGES = 8;
const attempts = new Map();

function limited(ip) {
  const now = Date.now();
  const recent = (attempts.get(ip) || []).filter((time) => now - time < WINDOW_MS);
  if (recent.length >= MAX_MESSAGES) return true;
  recent.push(now);
  attempts.set(ip, recent);
  return false;
}

export async function POST(request) {
  try {
    const ip = (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'local';
    if (limited(ip)) return Response.json({ error: 'Too many messages. Please try again shortly.' }, { status: 429 });
    const body = await request.json().catch(() => ({}));
    if (body?._gotcha) return Response.json({ ok: true });
    const row = await createPublicEnquiry(body);
    return Response.json({ ok: true, id: row.id }, { status: 201 });
  } catch (error) {
    const status = error.status || 500;
    return Response.json({ error: status === 500 ? 'The message could not be saved.' : error.message }, { status });
  }
}
