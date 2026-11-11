import { assertCsrf, jsonError, requireAdmin } from '../../../../../src/lib/adminAuth.js';
import { readSettings, saveSettings } from '../../../../../src/lib/content.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(_request, { params }) {
  try {
    await requireAdmin();
    return Response.json(await readSettings(params.name));
  } catch (error) {
    return jsonError(error);
  }
}

export async function PUT(request, { params }) {
  try {
    const admin = await requireAdmin();
    assertCsrf(request);
    const body = await request.json().catch(() => ({}));
    return Response.json(await saveSettings(admin, params.name, body));
  } catch (error) {
    return jsonError(error);
  }
}
