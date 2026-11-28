import { publishedPostBySlug } from '../../../../../src/lib/publicContent.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(_request, context) {
  const params = await context.params;
  const post = await publishedPostBySlug(params.slug);
  if (!post) return Response.json({ error: 'Post not found.' }, { status: 404 });
  return Response.json(post, {
    headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' },
  });
}
