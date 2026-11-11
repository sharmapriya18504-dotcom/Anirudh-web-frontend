export const SITE = 'https://anirudhkumar.in';

export function pageMeta({ title, description, path, image }) {
  const meta = {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      title,
      description,
      url: path,
      type: 'website',
      locale: 'en_IN',
      siteName: 'Anirudh Kumar',
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
    },
  };
  if (image) {
    meta.openGraph.images = [image];
    meta.twitter.images = [image];
  }
  return meta;
}

export async function metadataFor({ title, description, path }) {
  try {
    const { seoForPath } = await import('../lib/publicContent.js');
    const row = await seoForPath(path);
    if (!row) return pageMeta({ title, description, path });
    const meta = pageMeta({
      title: row.title || title,
      description: row.description || description,
      path: row.canonical || path,
      image: row.og_image || undefined,
    });
    if (row.og_title) meta.openGraph.title = row.og_title;
    if (row.og_description) meta.openGraph.description = row.og_description;
    if (row.robots) {
      meta.robots = {
        index: !row.robots.includes('noindex'),
        follow: !row.robots.includes('nofollow'),
      };
    }
    return meta;
  } catch {
    return pageMeta({ title, description, path });
  }
}
