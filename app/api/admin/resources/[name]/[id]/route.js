import { guardAdminWrite, jsonError } from '../../../../../../src/lib/adminAuth.js';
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

export async function PUT(request, context) {
  try {
    const params = await context.params;
    const admin = await guardAdminWrite(request);
    const body = await request.json().catch(() => ({}));
    return Response.json(await updateSection(admin, params.name, numberId(params), body));
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(request, context) {
  try {
    const params = await context.params;
    const admin = await guardAdminWrite(request);
    return Response.json(await deleteSection(admin, params.name, numberId(params)));
  } catch (error) {
    return jsonError(error);
  }
}
