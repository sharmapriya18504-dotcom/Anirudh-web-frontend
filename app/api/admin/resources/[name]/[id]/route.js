import { assertCsrf, jsonError, requireAdmin } from '../../../../../../src/lib/adminAuth.js';
import { deleteSection, updateSection } from '../../../../../../src/lib/content.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function numberId(params) {
  const id = Number(params.id);
  if (!Number.isInteger(id) || id < 1) {
    const error = new Error('Record id is not valid.');
    error.status = 400;
    throw error;
  }
  return id;
}

export async function PUT(request, { params }) {
  try {
    const admin = await requireAdmin();
    assertCsrf(request);
    const body = await request.json().catch(() => ({}));
    return Response.json(await updateSection(admin, params.name, numberId(params), body));
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(request, { params }) {
  try {
    const admin = await requireAdmin();
    assertCsrf(request);
    return Response.json(await deleteSection(admin, params.name, numberId(params)));
  } catch (error) {
    return jsonError(error);
  }
}
