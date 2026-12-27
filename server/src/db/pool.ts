import pg from 'pg';
import { env } from '../env';

const { Pool } = pg;

export const pool = new Pool({
  connectionString: env.DATABASE_URL,
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
 ssl: env.DATABASE_URL.includes('supabase.')
    ? { rejectUnauthorized: false }
    : undefined,
});

export async function checkDatabaseConnection(): Promise<boolean> {
  try {
    await pool.query('SELECT 1');
    return true;
  } catch (err) {
    console.error('DB health check failed:', err instanceof Error ? err.message : err);
    return false;
  }
}