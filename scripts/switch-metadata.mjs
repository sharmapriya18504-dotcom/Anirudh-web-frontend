import fs from 'node:fs';
import path from 'node:path';

function walk(dir) {
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    if (fs.statSync(full).isDirectory()) walk(full);
    else if (name === 'page.js') {
      let text = fs.readFileSync(full, 'utf8');
      if (!text.includes('pageMeta({') || text.includes('metadataFor(') || full.endsWith(`${path.sep}blog-post${path.sep}page.js`)) continue;
      text = text.replace('import { pageMeta } from', 'import { metadataFor } from');
      text = text.replace(/export const metadata = \{\s*\.\.\.pageMeta\(\{/g, 'export async function generateMetadata() {\n  return metadataFor({');
      text = text.replace(/\}\),\s*\};/g, '});\n}');
      fs.writeFileSync(full, text);
      console.log('updated', full);
    }
  }
}

walk(path.join(process.cwd(), 'app'));
