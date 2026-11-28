import { guardAdminWrite, jsonError } from '../../../../../src/lib/adminAuth.js';
import { deleteMedia, updateMedia } from '../../../../../src/lib/media.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function PUT(request, context) {
  try {
    const params = await context.params;
    const admin = await guardAdminWrite(request);
    const id = Number(params.id);
    return Response.json(await updateMedia(admin, id, await request.json()));
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(request, context) {
  try {
    const params = await context.params;
    const admin = await guardAdminWrite(request);
    const id = Number(params.id);
    const confirm = new URL(request.url).searchParams.get('confirm');
    return Response.json(await deleteMedia(admin, id, confirm));
  } catch (error) {
    return jsonError(error);
  }
}
