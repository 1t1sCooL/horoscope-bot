import { getPool, closePool } from './pool.js';
import { runMigrations } from './migrate.js';
import { createLogger } from '../core/logger.js';

const log = createLogger('db:migrate');

const pool = getPool();
try {
  const ran = await runMigrations(pool);
  log.info({ ran }, 'Миграции применены');
} catch (error) {
  log.error({ error }, 'Ошибка применения миграций');
  process.exitCode = 1;
} finally {
  await closePool();
}
