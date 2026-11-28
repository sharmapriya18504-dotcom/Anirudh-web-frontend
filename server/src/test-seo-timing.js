const base = 'http://127.0.0.1:3023';
const pages = ['/', '/about', '/services', '/case-studies', '/blog', '/contact'];
const out = {};
for (const path of pages) {
  const started = performance.now();
  const res = await fetch(base + path);
  const html = await res.text();
  const canonical = html.match(/rel="canonical" href="([^"]+)"/);
  const og = html.match(/property="og:title" content="([^"]+)"/);
  out[path] = {
    status: res.status,
    ms: Math.round(performance.now() - started),
    h1: (html.match(/<h1[\s>]/g) || []).length,
    canonical: canonical ? canonical[1] : '',
    og: og ? og[1] : '',
    schema: html.includes('application/ld+json'),
    bytes: html.length,
  };
}
const logout = await fetch(`${base}/api/admin/logout`, { method: 'POST' });
const csrf = await fetch(`${base}/api/admin/content/posts`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
out.logout = logout.status;
out.writeWithoutSession = csrf.status;
console.log(JSON.stringify(out, null, 2));
