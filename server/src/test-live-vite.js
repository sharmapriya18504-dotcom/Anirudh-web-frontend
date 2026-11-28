const res = await fetch('https://anirudh-kumar.vercel.app/');
const html = await res.text();
console.log(JSON.stringify({
  status: res.status,
  bytes: html.length,
  hasNext: html.includes('/_next/') || html.includes('__NEXT_DATA__'),
  hasViteModule: html.includes('/src/main.jsx') || html.includes('/assets/'),
  title: (html.match(/<title>([^<]+)<\/title>/) || [])[1] || '',
  lastModified: res.headers.get('last-modified'),
}, null, 2));
