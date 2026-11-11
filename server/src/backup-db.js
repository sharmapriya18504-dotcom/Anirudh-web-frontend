import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const serverRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
dotenv.config({ path: path.join(serverRoot, '.env') });

const dumpBin = 'C:\\Program Files\\MySQL\\MySQL Server 8.0\\bin\\mysqldump.exe';
const backupDir = path.join(serverRoot, '..', 'backups');
fs.mkdirSync(backupDir, { recursive: true });

const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const outfile = path.join(backupDir, `anirudh_cms-${stamp}.sql`);
const cnf = path.join(os.tmpdir(), `ak-mysql-${process.pid}.cnf`);

const config = [
  '[client]',
  `host=${process.env.DB_HOST || '127.0.0.1'}`,
  `port=${process.env.DB_PORT || '3306'}`,
  `user=${process.env.DB_USER || 'root'}`,
  `password=${process.env.DB_PASSWORD || ''}`,
  '',
].join('\n');

fs.writeFileSync(cnf, config, { encoding: 'utf8' });

try {
  const result = spawnSync(dumpBin, [
    `--defaults-extra-file=${cnf}`,
    '--single-transaction',
    '--routines',
    '--triggers',
    '--no-tablespaces',
    '--set-gtid-purged=OFF',
    '--databases',
    process.env.DB_NAME || 'anirudh_cms',
    `--result-file=${outfile}`,
  ], { encoding: 'utf8' });

  if (result.status !== 0) {
    console.error(result.stderr || result.stdout || 'mysqldump failed');
    process.exit(result.status || 1);
  }
} finally {
  fs.rmSync(cnf, { force: true });
}

const size = fs.statSync(outfile).size;
const sql = fs.readFileSync(outfile, 'utf8');
const required = ['CREATE TABLE `admins`', 'CREATE TABLE `blog_posts`', 'CREATE TABLE `services`'];
const missing = required.filter((snippet) => !sql.includes(snippet));
if (missing.length || size < 1000) {
  console.error(`Backup looks incomplete: ${outfile}`);
  process.exit(1);
}

console.log(JSON.stringify({ file: outfile, bytes: size, tablesChecked: required.length }));
