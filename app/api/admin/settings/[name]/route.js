import { guardAdminWrite, jsonError, requireAdmin } from '../../../../../src/lib/adminAuth.js';
import { readSettings, saveSettings } from '../../../../../src/lib/content.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(_request, context) {
  try {
    const params = await context.params;
    await requireAdmin();
    return Response.json(await readSettings(params.name));
  } catch (error) {
    return jsonError(error);
  }
}

export async function PUT(request, context) {
  try {
    const params = await context.params;
    const admin = await guardAdminWrite(request);
    const body = await request.json().catch(() => ({}));
    return Response.json(await saveSettings(admin, params.name, body));
  } catch (error) {
    return jsonError(error);
  }
}
