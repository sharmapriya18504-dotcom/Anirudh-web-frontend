import bcrypt from 'bcryptjs';
import path from 'path';
import { fileURLToPath } from 'url';
import { query } from './db.js';
import { migrate } from './migrate.js';

const email = String(process.env.ADMIN_EMAIL || '').trim().toLowerCase();
const password = String(process.env.ADMIN_PASSWORD || '');

if (!email || email.length < 3 || password.length < 6) {
  console.error('Set ADMIN_EMAIL (a simple login id is fine) and an ADMIN_PASSWORD of at least 6 characters in server/.env');
  process.exit(1);
}

await migrate();
const passwordHash = await bcrypt.hash(password, 12);
const existing = await query('SELECT id FROM admins WHERE email = ?', [email]);
if (existing.length) {
  await query('UPDATE admins SET password_hash = ? WHERE email = ?', [passwordHash, email]);
  console.log(`Updated admin ${email}`);
} else {
  await query('INSERT INTO admins (email, password_hash) VALUES (?, ?)', [email, passwordHash]);
  console.log(`Created admin ${email}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exit(0);
}
