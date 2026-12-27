import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool } from './pool.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function runMigration() {
  const sqlPath = path.join(__dirname, 'schema.sql');
  const sql = await fs.readFile(sqlPath, 'utf-8');
  console.log('⏳ Applying PostgreSQL schema...');
  await pool.query(sql);
  console.log('✅ Schema applied successfully.');
  await pool.end();
}

runMigration().catch(async (err) => {
  console.error('❌ Migration failed:', err);
  await pool.end();
  process.exit(1);
});