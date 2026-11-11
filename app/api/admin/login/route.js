import { assertLoginAllowed, clientIp, jsonError, loginAdmin } from '../../../../src/lib/adminAuth.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request) {
  try {
    assertLoginAllowed(clientIp(request));
    const body = await request.json().catch(() => ({}));
    const admin = await loginAdmin(body.email || body.id, body.password);
    return Response.json(admin);
  } catch (error) {
    return jsonError(error);
  }
}
