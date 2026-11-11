import { query } from './db.js';

const tables = await query(
  `SELECT table_name AS name
   FROM information_schema.tables
   WHERE table_schema = DATABASE()
   ORDER BY table_name`
);

const report = [];
for (const table of tables) {
  const name = table.name;
  const [count] = await query(`SELECT COUNT(*) AS rowCount FROM \`${name}\``);
  const columns = await query(
    `SELECT column_name AS name, column_type AS type, is_nullable AS nullable, column_key AS keyName
     FROM information_schema.columns
     WHERE table_schema = DATABASE() AND table_name = ?
     ORDER BY ordinal_position`,
    [name]
  );
  report.push({
    table: name,
    rows: Number(count.rowCount),
    columns: columns.map((column) => `${column.name} ${column.type}${column.keyName ? ` ${column.keyName}` : ''}`),
  });
}

console.log(JSON.stringify(report, null, 2));
process.exit(0);
