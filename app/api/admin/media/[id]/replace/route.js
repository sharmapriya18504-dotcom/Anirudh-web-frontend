import { guardAdminWrite, jsonError } from '../../../../../../src/lib/adminAuth.js';
import { replaceMedia } from '../../../../../../src/lib/media.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request, context) {
  try {
    const params = await context.params;
    const admin = await guardAdminWrite(request);
    return Response.json(await replaceMedia(admin, Number(params.id), await request.formData()));
  } catch (error) {
    return jsonError(error);
  }
}
