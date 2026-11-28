import { guardAdminWrite, jsonError, requireAdmin } from '../../../../../../src/lib/adminAuth.js';
import {
  deleteEnquiry,
  deletePost,
  deleteProject,
  deleteService,
  deleteTestimonial,
  getPost,
  updateEnquiry,
  updatePost,
  updateProject,
  updateService,
  updateTestimonial,
} from '../../../../../../src/lib/content.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const reads = { posts: getPost };
const updates = {
  services: updateService,
  projects: updateProject,
  posts: updatePost,
  testimonials: updateTestimonial,
  enquiries: updateEnquiry,
};
const removes = {
  services: deleteService,
  projects: deleteProject,
  posts: deletePost,
  testimonials: deleteTestimonial,
  enquiries: deleteEnquiry,
};

function numberId(params) {
  const id = Number(params.id);
  if (!Number.isInteger(id) || id < 1) {
    const error = new Error('Record id is not valid.');
    error.status = 400;
    throw error;
  }
  return id;
}

export async function GET(_request, context) {
  try {
    const params = await context.params;
    await requireAdmin();
    const read = reads[params.resource];
    if (!read) return Response.json({ error: 'Unknown section.' }, { status: 404 });
    return Response.json(await read(numberId(params)));
  } catch (error) {
    return jsonError(error);
  }
}

export async function PUT(request, context) {
  try {
    const params = await context.params;
    const admin = await guardAdminWrite(request);
    const update = updates[params.resource];
    if (!update) return Response.json({ error: 'Unknown section.' }, { status: 404 });
    const body = await request.json().catch(() => ({}));
    return Response.json(await update(admin, numberId(params), body));
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(request, context) {
  try {
    const params = await context.params;
    const admin = await guardAdminWrite(request);
    const remove = removes[params.resource];
    if (!remove) return Response.json({ error: 'Unknown section.' }, { status: 404 });
    return Response.json(await remove(admin, numberId(params)));
  } catch (error) {
    return jsonError(error);
  }
}
