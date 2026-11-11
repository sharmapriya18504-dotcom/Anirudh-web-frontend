import { assertCsrf, jsonError, requireAdmin } from '../../../../../src/lib/adminAuth.js';
import { createSection, listSection } from '../../../../../src/lib/content.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(_request, { params }) {
  try {
    await requireAdmin();
    return Response.json(await listSection(params.name));
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request, { params }) {
  try {
    const admin = await requireAdmin();
    assertCsrf(request);
    const body = await request.json().catch(() => ({}));
    return Response.json(await createSection(admin, params.name, body), { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
