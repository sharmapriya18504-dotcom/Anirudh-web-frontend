import { guardAdminWrite, jsonError, revokeSession } from '../../../../../src/lib/adminAuth.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function DELETE(request, context) {
  try {
    const params = await context.params;
    const admin = await guardAdminWrite(request);
    return Response.json(await revokeSession(admin, params.id));
  } catch (error) {
    return jsonError(error);
  }
}
