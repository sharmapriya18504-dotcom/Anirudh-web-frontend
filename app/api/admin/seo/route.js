import { assertCsrf, jsonError, requireAdmin } from '../../../../src/lib/adminAuth.js';
import { deleteSeo, listSeo, saveSeo } from '../../../../src/lib/content.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await requireAdmin();
    return Response.json(await listSeo());
  } catch (error) {
    return jsonError(error);
  }
}

export async function PUT(request) {
  try {
    const admin = await requireAdmin();
    assertCsrf(request);
    const body = await request.json().catch(() => ({}));
    return Response.json(await saveSeo(admin, body));
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(request) {
  try {
    const admin = await requireAdmin();
    assertCsrf(request);
    const path = new URL(request.url).searchParams.get('path') || '';
    return Response.json(await deleteSeo(admin, path));
  } catch (error) {
    return jsonError(error);
  }
}
