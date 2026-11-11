import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import mysql from 'mysql2/promise';
import { dbConfig } from './db.js';

const dir = path.dirname(fileURLToPath(import.meta.url));

export async function migrate() {
  const name = process.env.DB_NAME || 'anirudh_cms';
  const connection = await mysql.createConnection({ ...dbConfig(''), multipleStatements: true });
  await connection.query(
    `CREATE DATABASE IF NOT EXISTS \`${name.replace(/`/g, '')}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
  );
  await connection.query(`USE \`${name.replace(/`/g, '')}\``);
  const schema = fs.readFileSync(path.join(dir, 'schema.sql'), 'utf8');
  const statements = schema
    .split(/;\s*\n/)
    .map((part) => part.trim())
    .filter(Boolean);
  for (const statement of statements) {
    await connection.query(statement);
  }
  await connection.end();
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  migrate()
    .then(() => {
      console.log('Database schema is ready.');
    })
    .catch((error) => {
      console.error(error.message);
      process.exit(1);
    });
}
