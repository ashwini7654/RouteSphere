import fs from 'node:fs';
import { Client } from 'pg';

const host = process.env.PGHOST || 'ls-65af9f4c68dfa5ef8bfe822901eee7d617040ab9.cbe6wq4k40hp.ap-south-1.rds.amazonaws.com';
const port = Number(process.env.PGPORT || 5432);
const user = process.env.POSTGRES_USER || 'gatego';
const password = process.env.POSTGRES_PASSWORD || '';
const targetDb = process.env.POSTGRES_DB || 'routesphere';

async function main() {
  const adminClient = new Client({
    host,
    port,
    user,
    password,
    database: 'postgres',
    ssl: { rejectUnauthorized: false },
    connectionTimeoutMillis: 10000,
  });

  await adminClient.connect();
  console.log('Connected to existing Lightsail PostgreSQL server.');

  const existsRes = await adminClient.query(
    'SELECT 1 FROM pg_database WHERE datname = $1',
    [targetDb]
  );
  if (existsRes.rowCount === 0) {
    await adminClient.query(`CREATE DATABASE ${targetDb}`);
    console.log(`Created database "${targetDb}" inside existing Lightsail instance.`);
  } else {
    console.log(`Database "${targetDb}" already exists.`);
  }
  await adminClient.end();

  const dbClient = new Client({
    host,
    port,
    user,
    password,
    database: targetDb,
    ssl: { rejectUnauthorized: false },
    connectionTimeoutMillis: 10000,
  });
  await dbClient.connect();

  const sql001 = fs.readFileSync('infra/db/migrations/001_initial_schema.sql', 'utf8');
  await dbClient.query(sql001);
  console.log('Applied 001_initial_schema.sql');

  try {
    const sql002 = fs.readFileSync('infra/db/migrations/002_ai_pgvector.sql', 'utf8');
    await dbClient.query(sql002);
    console.log('Applied 002_ai_pgvector.sql');
  } catch (err) {
    console.warn('Note: 002_ai_pgvector.sql skipped/failed:', err instanceof Error ? err.message : err);
  }

  try {
    const seed = fs.readFileSync('infra/db/seeds/001_seed.sql', 'utf8');
    await dbClient.query(seed);
    console.log('Applied 001_seed.sql');
  } catch (err) {
    console.warn('Note: 001_seed.sql skipped/partial:', err instanceof Error ? err.message : err);
  }

  const tablesRes = await dbClient.query(
    "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name"
  );
  console.log('Tables in routesphere:', tablesRes.rows.map((r) => r.table_name).join(', '));
  await dbClient.end();
}

main().catch((err) => {
  console.error('Failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
