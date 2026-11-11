import { assertCsrf, jsonError, requireAdmin } from '../../../../src/lib/adminAuth.js';
import { createMedia, listMedia } from '../../../../src/lib/media.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    await requireAdmin();
    const url = new URL(request.url);
    return Response.json(await listMedia({
      q: url.searchParams.get('q') || '',
      folder: url.searchParams.get('folder') || '',
    }));
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request) {
  try {
    const admin = await requireAdmin();
    assertCsrf(request);
    return Response.json(await createMedia(admin, await request.formData()), { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
