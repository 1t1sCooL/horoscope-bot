import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import type { Executor } from './pool.js';
import { createLogger } from '../core/logger.js';

const log = createLogger('db:migrate');

// В src: src/db/../../migrations = <project>/migrations
// В dist: dist/db/../../migrations = <project>/migrations (dist — сосед migrations)
const migrationsDir = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'migrations');

/**
 * Применить недостающие миграции по порядку имён файлов.
 * Каждая миграция выполняется в транзакции и трекается в schema_migrations.
 * Возвращает список применённых на этом запуске файлов.
 */
export async function runMigrations(db: Executor): Promise<string[]> {
  await db.query(
    `create table if not exists schema_migrations (
       name text primary key,
       applied_at timestamptz not null default now()
     )`,
  );

  const files = readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  const appliedRes = await db.query<{ name: string }>('select name from schema_migrations');
  const applied = new Set(appliedRes.rows.map((r) => r.name));

  const ran: string[] = [];
  for (const file of files) {
    if (applied.has(file)) continue;

    const sql = readFileSync(join(migrationsDir, file), 'utf8');
    log.info({ file }, 'runMigrations: применяю миграцию');

    await db.query('begin');
    try {
      await db.query(sql);
      await db.query('insert into schema_migrations (name) values ($1)', [file]);
      await db.query('commit');
      ran.push(file);
    } catch (error) {
      await db.query('rollback');
      log.error({ file, error }, 'runMigrations: миграция упала, откат');
      throw error;
    }
  }

  log.info({ appliedNow: ran.length, total: files.length }, 'runMigrations: готово');
  return ran;
}
