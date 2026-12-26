import { Pool } from 'pg';

let pool: Pool | null = null;

export function getPool(): Pool | null {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    return null;
  }

  if (!pool) {
    pool = new Pool({
      connectionString: databaseUrl,
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 2_000,
    });
  }

  return pool;
}

export async function checkDatabaseHealth(): Promise<'ok' | 'in-memory-fallback'> {
  const activePool = getPool();
  if (!activePool) {
    return 'in-memory-fallback';
  }

  try {
    await activePool.query('SELECT 1');
    return 'ok';
  } catch {
    return 'in-memory-fallback';
  }
}

export async function closePool(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
  }
}
