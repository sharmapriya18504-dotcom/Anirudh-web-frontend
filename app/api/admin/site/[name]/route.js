import { assertCsrf, jsonError, requireAdmin } from '../../../../../src/lib/adminAuth.js';
import { getHero, getProfile, saveHero, saveProfile } from '../../../../../src/lib/content.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const reads = { profile: getProfile, hero: getHero };
const saves = { profile: saveProfile, hero: saveHero };

export async function GET(_request, { params }) {
  try {
    await requireAdmin();
    const read = reads[params.name];
    if (!read) return Response.json({ error: 'Unknown section.' }, { status: 404 });
    return Response.json(await read());
  } catch (error) {
    return jsonError(error);
  }
}

export async function PUT(request, { params }) {
  try {
    const admin = await requireAdmin();
    assertCsrf(request);
    const save = saves[params.name];
    if (!save) return Response.json({ error: 'Unknown section.' }, { status: 404 });
    const body = await request.json().catch(() => ({}));
    return Response.json(await save(admin, body));
  } catch (error) {
    return jsonError(error);
  }
}
