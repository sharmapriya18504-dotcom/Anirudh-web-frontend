import { assertCsrf, jsonError, requireAdmin } from '../../../../src/lib/adminAuth.js';
import { createPricing, listPricing } from '../../../../src/lib/content.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await requireAdmin();
    return Response.json(await listPricing());
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request) {
  try {
    const admin = await requireAdmin();
    assertCsrf(request);
    const body = await request.json().catch(() => ({}));
    return Response.json(await createPricing(admin, body), { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
