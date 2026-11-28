import { guardAdminWrite, jsonError, revokeAllSessions } from '../../../../../src/lib/adminAuth.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request) {
  try {
    const admin = await guardAdminWrite(request);
    const revoked = await revokeAllSessions(admin.id, 'session-revoke-all');
    return Response.json({ ok: true, revoked, signedOut: true });
  } catch (error) {
    return jsonError(error);
  }
}
