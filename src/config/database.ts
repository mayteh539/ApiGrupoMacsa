import * as sql from 'mssql';
import { env } from './environment';
import { logger } from '../shared/logger';

let pool: sql.ConnectionPool | null = null;
let connecting: Promise<sql.ConnectionPool> | null = null;

const poolConfig: sql.config = {
  server: env.DB_SERVER,
  port: env.DB_PORT,
  database: env.DB_NAME,
  user: env.DB_USER,
  password: env.DB_PASSWORD,
  options: {
    encrypt: env.DB_ENCRYPT,
    trustServerCertificate: env.DB_TRUST_SERVER_CERTIFICATE,
    enableArithAbort: true,
  },
  pool: {
    max: env.DB_POOL_MAX,
    min: env.DB_POOL_MIN,
    idleTimeoutMillis: 30_000,
  },
  requestTimeout: 30_000,
  connectionTimeout: 15_000,
};

export async function getPool(): Promise<sql.ConnectionPool> {
  if (pool?.connected) return pool;
  if (!connecting) {
    pool = new sql.ConnectionPool(poolConfig);
    pool.on('error', (error) => logger.error({ error }, 'Error en el pool de SQL Server'));
    connecting = pool.connect().then((connected) => {
      logger.info({ database: env.DB_NAME, server: env.DB_SERVER }, 'Conectado a SQL Server');
      connecting = null;
      return connected;
    });
  }
  return connecting;
}

export async function closePool(): Promise<void> {
  if (pool) {
    await pool.close();
    pool = null;
  }
}

export function bindParams(
  request: sql.Request,
  params: Record<string, unknown> = {},
): sql.Request {
  for (const [name, value] of Object.entries(params)) {
    request.input(name, value as never);
  }
  return request;
}

export async function query<T = Record<string, unknown>>(
  text: string,
  params: Record<string, unknown> = {},
): Promise<T[]> {
  const connection = await getPool();
  const request = bindParams(connection.request(), params);
  const result = await request.query<T>(text);
  return result.recordset ?? [];
}

export async function queryOne<T = Record<string, unknown>>(
  text: string,
  params: Record<string, unknown> = {},
): Promise<T | null> {
  const rows = await query<T>(text, params);
  return rows[0] ?? null;
}

export async function withTransaction<T>(
  work: (transaction: sql.Transaction) => Promise<T>,
): Promise<T> {
  const connection = await getPool();
  const transaction = new sql.Transaction(connection);
  await transaction.begin();
  try {
    const result = await work(transaction);
    await transaction.commit();
    return result;
  } catch (error) {
    try {
      await transaction.rollback();
    } catch {
      /* la transaccion ya fue revertida por SQL Server */
    }
    throw error;
  }
}

export async function txQuery<T = Record<string, unknown>>(
  transaction: sql.Transaction,
  text: string,
  params: Record<string, unknown> = {},
): Promise<T[]> {
  const request = bindParams(new sql.Request(transaction), params);
  const result = await request.query<T>(text);
  return result.recordset ?? [];
}

export async function txQueryOne<T = Record<string, unknown>>(
  transaction: sql.Transaction,
  text: string,
  params: Record<string, unknown> = {},
): Promise<T | null> {
  const rows = await txQuery<T>(transaction, text, params);
  return rows[0] ?? null;
}

export async function healthCheck(): Promise<boolean> {
  try {
    await query('SELECT 1 AS ok');
    return true;
  } catch (error) {
    logger.error({ error }, 'Health check de base de datos fallido');
    return false;
  }
}

export { sql };
