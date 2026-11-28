import { guardAdminWrite, jsonError, requireAdmin } from '../../../../../src/lib/adminAuth.js';
import {
  createEnquiry,
  createPost,
  createProject,
  createService,
  createTestimonial,
  listEnquiries,
  listPosts,
  listProjects,
  listServices,
  listTestimonials,
} from '../../../../../src/lib/content.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const lists = {
  services: listServices,
  projects: listProjects,
  posts: listPosts,
  testimonials: listTestimonials,
  enquiries: listEnquiries,
};

const creates = {
  services: createService,
  projects: createProject,
  posts: createPost,
  testimonials: createTestimonial,
  enquiries: createEnquiry,
};

export async function GET(request, context) {
  try {
    const params = await context.params;
    await requireAdmin();
    const list = lists[params.resource];
    if (!list) return Response.json({ error: 'Unknown section.' }, { status: 404 });
    const url = new URL(request.url);
    const filters = { q: url.searchParams.get('q') || '', status: url.searchParams.get('status') || '' };
    return Response.json(await list(filters));
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request, context) {
  try {
    const params = await context.params;
    const admin = await guardAdminWrite(request);
    const create = creates[params.resource];
    if (!create) return Response.json({ error: 'Unknown section.' }, { status: 404 });
    const body = await request.json().catch(() => ({}));
    return Response.json(await create(admin, body), { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
