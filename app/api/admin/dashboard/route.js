import { jsonError, requireAdmin } from '../../../../src/lib/adminAuth.js';
import { dashboard } from '../../../../src/lib/content.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await requireAdmin();
    return Response.json(await dashboard());
  } catch (error) {
    return jsonError(error);
  }
}
