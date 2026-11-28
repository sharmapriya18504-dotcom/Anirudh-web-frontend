import { jsonError, logoutRequest } from '../../../../src/lib/adminAuth.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request) {
  try {
    await logoutRequest(request);
    return Response.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
