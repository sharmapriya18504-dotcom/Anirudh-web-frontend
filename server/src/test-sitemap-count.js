const xml = await (await fetch('http://127.0.0.1:3023/sitemap.xml')).text();
const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
console.log(JSON.stringify({ count: locs.length, home: locs[0] || '', draft: locs.filter((url) => /draft|prelaunch/i.test(url)) }, null, 2));
