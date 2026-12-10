import { Pool, type PoolClient, type QueryResult, type QueryResultRow } from 'pg';

declare global {
  // eslint-disable-next-line no-var
  var __rockPizzaPgPool: Pool | undefined;
}

function attachPoolListeners(pool: Pool): Pool {
  pool.on('connect', (client) => {
    void client.query("SET TIME ZONE 'Asia/Jakarta'").catch(() => {});
  });
  pool.on('error', () => {
    // Prevent idle pool disconnects from crashing requests or leaving poisoned state
  });
  return pool;
}

const TRANSIENT_CODES = new Set([
  'ECONNRESET',
  'ETIMEDOUT',
  'EPIPE',
  '57P01',
  '57P02',
  '57P03',
  '08006',
  '08003',
  '08001',
]);

function isTransientConnectionError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = (err as { code?: unknown }).code;
  if (typeof code === 'string' && TRANSIENT_CODES.has(code)) {
    return true;
  }
  const message =
    err instanceof Error
      ? err.message
      : String((err as { message?: unknown }).message ?? '');
  return (
    message.includes('Connection terminated') ||
    message.includes('terminating connection') ||
    message.includes('Client has encountered a connection error') ||
    message.includes('socket hang up')
  );
}

function createPool(): Pool {
  if (process.env.DATABASE_URL) {
    return attachPoolListeners(
      new Pool({
        connectionString: process.env.DATABASE_URL,
        ssl: { rejectUnauthorized: false },
        max: 5,
        idleTimeoutMillis: 20_000,
        connectionTimeoutMillis: 10_000,
        keepAlive: true,
        allowExitOnIdle: true,
      })
    );
  }

  return attachPoolListeners(
    new Pool({
      host: process.env.DB_HOST || 'aws-1-ap-southeast-1.pooler.supabase.com',
      port: Number(process.env.DB_PORT || 5432),
      database: process.env.DB_NAME || 'postgres',
      user: process.env.DB_USER || 'postgres.shbfmibdhhgfudpcookh',
      password: process.env.DB_PASSWORD || 'PBOserubangetLOH:3!',
      ssl: { rejectUnauthorized: false },
      max: 5,
      idleTimeoutMillis: 20_000,
      connectionTimeoutMillis: 10_000,
      keepAlive: true,
      allowExitOnIdle: true,
    })
  );
}

export function getPool(): Pool {
  if (!globalThis.__rockPizzaPgPool) {
    globalThis.__rockPizzaPgPool = createPool();
  }
  return globalThis.__rockPizzaPgPool;
}

export async function query<T extends QueryResultRow = QueryResultRow>(
  sql: string,
  params: unknown[] = []
): Promise<QueryResult<T>> {
  try {
    return await getPool().query<T>(sql, params);
  } catch (err) {
    if (isTransientConnectionError(err)) {
      return await getPool().query<T>(sql, params);
    }
    throw err;
  }
}

export async function withTransaction<T>(
  fn: (client: PoolClient) => Promise<T>
): Promise<T> {
  for (let attempt = 0; attempt < 2; attempt++) {
    let client: PoolClient;
    try {
      client = await getPool().connect();
    } catch (err) {
      if (attempt === 0 && isTransientConnectionError(err)) {
        continue;
      }
      throw err;
    }

    let began = false;
    let destroyOnRelease = false;
    try {
      try {
        await client.query('BEGIN');
        began = true;
      } catch (err) {
        if (attempt === 0 && isTransientConnectionError(err)) {
          destroyOnRelease = true;
          continue;
        }
        throw err;
      }

      const result = await fn(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      if (began) {
        try {
          await client.query('ROLLBACK');
        } catch {
          // ignore rollback error
        }
      }
      throw error;
    } finally {
      client.release(destroyOnRelease);
    }
  }
  throw new Error('Failed to start database transaction');
}

export function nullableString(value?: string | null): string | null {
  if (value == null) return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed === '-') return null;
  return trimmed;
}

export function nullablePositiveInt(value?: number | null): number | null {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    return Math.trunc(value);
  }
  return null;
}
