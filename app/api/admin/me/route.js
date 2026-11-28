import { jsonError, requireAdmin } from '../../../../src/lib/adminAuth.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const admin = await requireAdmin();
    return Response.json({ id: admin.id, email: admin.email, lastLoginAt: admin.lastLoginAt });
  } catch (error) {
    return jsonError(error);
  }
}
