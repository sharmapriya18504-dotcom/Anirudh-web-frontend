import { assertCsrf, jsonError, requireAdmin } from '../../../../../../src/lib/adminAuth.js';
import { replaceMedia } from '../../../../../../src/lib/media.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request, { params }) {
  try {
    const admin = await requireAdmin();
    assertCsrf(request);
    return Response.json(await replaceMedia(admin, Number(params.id), await request.formData()));
  } catch (error) {
    return jsonError(error);
  }
}
