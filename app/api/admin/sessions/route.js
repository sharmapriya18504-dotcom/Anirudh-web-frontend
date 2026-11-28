import { jsonError, listSessions, requireAdmin } from '../../../../src/lib/adminAuth.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const admin = await requireAdmin();
    return Response.json({ sessions: await listSessions(admin) });
  } catch (error) {
    return jsonError(error);
  }
}
