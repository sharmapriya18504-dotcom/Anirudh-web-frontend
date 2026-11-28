import { assertLoginAllowed, clientIp, jsonError } from '../../../../src/lib/adminAuth.js';
import { assertTrustedOrigin } from '../../../../src/lib/requestOrigin.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request) {
  try {
    assertTrustedOrigin(request);
    assertLoginAllowed(clientIp(request));
    return Response.json({ error: 'Email delivery is not configured.' }, { status: 503 });
  } catch (error) {
    return jsonError(error);
  }
}
