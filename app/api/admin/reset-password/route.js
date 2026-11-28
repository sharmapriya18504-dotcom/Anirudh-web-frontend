import { assertLoginAllowed, clientIp, jsonError, resetAdminPassword } from '../../../../src/lib/adminAuth.js';
import { assertTrustedOrigin } from '../../../../src/lib/requestOrigin.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request) {
  try {
    assertTrustedOrigin(request);
    assertLoginAllowed(clientIp(request));
    const body = await request.json().catch(() => ({}));
    await resetAdminPassword(body.token, body.password);
    return Response.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
