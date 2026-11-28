import { SITE } from '../src/site/seo.js';
import { publishedPosts } from '../src/lib/publicContent.js';

const routes = [
  '/',
  '/about',
  '/services',
  '/case-studies',
  '/pricing',
  '/blog',
  '/contact',
  '/privacy-policy',
  '/seo-expert-lucknow',
  '/seo-expert-kanpur',
  '/seo-expert-noida',
  '/remote-seo-services',
  '/seo-lucknow',
  '/smm-lucknow',
  '/ads-lucknow',
  '/web-dev-lucknow',
  '/marketing-kanpur',
  '/seo-consultant',
  '/why-choose-us',
  '/results',
  '/testimonials',
];

export const dynamic = 'force-dynamic';

export default async function sitemap() {
  const now = new Date();
  const pages = routes.map((path) => ({
    url: `${SITE}${path}`,
    lastModified: now,
    changeFrequency: path === '/' || path === '/blog' ? 'weekly' : 'monthly',
    priority: path === '/' ? 1 : 0.7,
  }));
  let posts = [];
  try {
    posts = await publishedPosts();
  } catch {
    posts = [];
  }
  const articles = posts.map((post) => ({
    url: `${SITE}/blog-post?post=${encodeURIComponent(post.slug)}`,
    lastModified: post.updated_at || now,
    changeFrequency: 'monthly',
    priority: 0.6,
  }));
  return [...pages, ...articles];
}
