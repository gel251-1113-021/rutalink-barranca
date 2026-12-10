import { Pool } from 'pg';
import dotenv from 'dotenv';

dotenv.config();

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  console.warn('[DB Pool] Advertencia: DATABASE_URL no está definido en el entorno.');
}

/**
 * Pool único compartido de PostgreSQL (Supabase Transaction Pooler IPv4).
 * Evita agotar conexiones en Render Free y Supabase.
 */
export const dbPool = new Pool({
  connectionString,
  ssl: { rejectUnauthorized: false },
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 8000,
});

dbPool.on('error', (err) => {
  console.error('[DB Pool Error]:', err.message);
});

export async function checkDatabaseHealth(): Promise<boolean> {
  try {
    const res = await dbPool.query('SELECT 1 AS ok');
    return res.rows[0]?.ok === 1;
  } catch {
    return false;
  }
}
