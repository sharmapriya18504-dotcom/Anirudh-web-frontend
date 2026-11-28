import React from 'react';
import BlogPostPage from '../../src/views/BlogPostPage.jsx';
import { SITE, pageMeta } from '../../src/site/seo.js';
import { publishedPostBySlug, safeCanonical } from '../../src/lib/publicContent.js';
import { jsonLd } from '../../src/lib/sanitizeHtml.js';
import { notFound } from 'next/navigation';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ searchParams }) {
  const query = await searchParams;
  const slug = query?.post || '';
  const post = slug ? await publishedPostBySlug(slug) : null;
  if (!post) {
    return {
      ...pageMeta({
        title: 'Article not found | Anirudh Kumar',
        description: 'This article is not published.',
        path: '/blog',
      }),
      robots: { index: false, follow: false },
    };
  }
  const path = safeCanonical(post.canonical_url, `/blog-post?post=${post.slug}`);
  const title = post.seo_title || `${post.title} | Anirudh Kumar`;
  const description = post.seo_description || post.excerpt || 'SEO and digital marketing guides by Anirudh Kumar.';
  return {
    ...pageMeta({ title, description, path, image: post.og_image || post.image || undefined }),
    openGraph: {
      title: post.seo_title || post.title,
      description,
      url: path,
      type: 'article',
      locale: 'en_IN',
      siteName: 'Anirudh Kumar',
      images: post.og_image || post.image ? [post.og_image || post.image] : undefined,
    },
  };
}

export default async function Page({ searchParams }) {
  const query = await searchParams;
  const slug = query?.post || '';
  const post = slug ? await publishedPostBySlug(slug) : null;
  if (slug && !post) notFound();
  const article = post ? {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: post.title,
    description: post.seo_description || post.excerpt,
    datePublished: post.display_date || undefined,
    author: { '@type': 'Person', name: post.author || 'Anirudh Kumar', url: SITE },
    image: (post.og_image || post.image || '').startsWith('http') ? (post.og_image || post.image) : `${SITE}${post.image || ''}`,
    mainEntityOfPage: `${SITE}/blog-post?post=${post.slug}`,
  } : null;

  return (
    <>
      {article ? <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(article) }} /> : null}
      <BlogPostPage slug={slug} />
    </>
  );
}
