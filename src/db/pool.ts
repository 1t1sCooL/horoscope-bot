import { Pool, types, type QueryResult, type QueryResultRow } from 'pg';
import { config } from '../config/env.js';
import { createLogger } from '../core/logger.js';

const log = createLogger('db');

// Тип date (OID 1082) отдаём как строку 'YYYY-MM-DD' без парсинга в Date,
// иначе pg строит Date в локальной полночь и toISOString() сдвигает день (TZ).
types.setTypeParser(1082, (value) => value);

/**
 * Минимальный интерфейс исполнителя запросов — совместим и с Pool, и с Client.
 * Репозитории принимают Executor, чтобы их можно было прогонять
 * как на пуле, так и в транзакции/на pg-mem в тестах.
 */
export interface Executor {
  query<R extends QueryResultRow = QueryResultRow>(
    text: string,
    params?: unknown[],
  ): Promise<QueryResult<R>>;
}

let pool: Pool | null = null;

/** Ленивая инициализация пула подключений из config.DATABASE_URL. */
export function getPool(): Pool {
  if (!pool) {
    log.debug('getPool: создаю пул подключений Postgres');
    pool = new Pool({ connectionString: config.DATABASE_URL });
    pool.on('error', (err) => log.error({ err }, 'db: ошибка простаивающего клиента пула'));
  }
  return pool;
}

/** Закрыть пул (graceful shutdown). */
export async function closePool(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
    log.debug('closePool: пул закрыт');
  }
}
