import { getPublicContent } from '../../../../src/lib/publicContent.js';

export const runtime = 'nodejs';
export const revalidate = 60;

export async function GET() {
  try {
    return Response.json(await getPublicContent(), {
      headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' },
    });
  } catch {
    return Response.json({ error: 'Content is unavailable.' }, { status: 500 });
  }
}
