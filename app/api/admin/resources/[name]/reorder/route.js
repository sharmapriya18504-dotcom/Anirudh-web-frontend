import { assertCsrf, jsonError, requireAdmin } from '../../../../../../src/lib/adminAuth.js';
import { reorderSection } from '../../../../../../src/lib/content.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request, { params }) {
  try {
    const admin = await requireAdmin();
    assertCsrf(request);
    const body = await request.json().catch(() => ({}));
    return Response.json(await reorderSection(admin, params.name, body.ids));
  } catch (error) {
    return jsonError(error);
  }
}
