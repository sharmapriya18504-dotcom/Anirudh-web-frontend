import { guardAdminWrite, jsonError } from '../../../../../../src/lib/adminAuth.js';
import { reorderSection } from '../../../../../../src/lib/content.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request, context) {
  try {
    const params = await context.params;
    const admin = await guardAdminWrite(request);
    const body = await request.json().catch(() => ({}));
    return Response.json(await reorderSection(admin, params.name, body.ids));
  } catch (error) {
    return jsonError(error);
  }
}
