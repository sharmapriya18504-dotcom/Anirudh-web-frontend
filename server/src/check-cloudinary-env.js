import fs from 'node:fs';

const file = new URL('../../.env', import.meta.url);
const text = fs.readFileSync(file, 'utf8');
const keys = ['CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET'];
let next = text.endsWith('\n') ? text : `${text}\n`;
let added = false;
for (const key of keys) {
  if (!next.includes(`${key}=`)) {
    next += `${key}=\n`;
    added = true;
  }
}
if (added) fs.writeFileSync(file, next);
const present = Object.fromEntries(keys.map((key) => [key, next.includes(`${key}=`) && !next.includes(`${key}=\n`) && !next.includes(`${key}=\r`)]));
console.log(JSON.stringify({ added, configured: present }));
