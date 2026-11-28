const base = 'http://127.0.0.1:3023';
const paths = ['/pricing', '/testimonials', '/privacy-policy', '/why-choose-us', '/results', '/seo-lucknow', '/admin', '/robots.txt', '/sitemap.xml', '/this-page-does-not-exist'];
const out = {};
for (const path of paths) {
  const res = await fetch(base + path);
  out[path] = res.status;
}
const content = await fetch(base + '/api/public/content').then((res) => res.json());
const slug = content.posts[0].slug;
const post = await fetch(`${base}/blog-post?post=${encodeURIComponent(slug)}`);
out.publishedPost = post.status;
console.log(JSON.stringify({ slug, out }, null, 2));
