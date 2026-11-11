import { clearAuthCookies, jsonError, requireAdmin } from '../../../../src/lib/adminAuth.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST() {
  try {
    await requireAdmin();
    clearAuthCookies();
    return Response.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
