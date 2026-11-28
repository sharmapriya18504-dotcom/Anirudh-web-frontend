import { changeAdminPassword, guardAdminWrite, jsonError } from '../../../../src/lib/adminAuth.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request) {
  try {
    const admin = await guardAdminWrite(request);
    const body = await request.json().catch(() => ({}));
    await changeAdminPassword(admin, body.currentPassword, body.password);
    return Response.json({ ok: true, signedOut: true });
  } catch (error) {
    return jsonError(error);
  }
}
