import type { Executor } from '../pool.js';
import type { CachedHoroscope } from '../types.js';
import type { ZodiacSign } from '../../parser/signs.js';
import type { HoroscopePeriod } from '../../parser/types.js';
import { createLogger } from '../../core/logger.js';

const log = createLogger('db:cache');

interface CacheRow {
  sign: string;
  period: string;
  date: Date | string;
  title: string;
  text: string;
  source_url: string;
  fetched_at: Date | string;
}

const toIso = (v: Date | string): string =>
  v instanceof Date ? v.toISOString() : new Date(v).toISOString();

/** Дата в формате YYYY-MM-DD (из Date или строки). */
const toYmd = (v: Date | string): string =>
  v instanceof Date ? v.toISOString().slice(0, 10) : String(v).slice(0, 10);

function mapRow(r: CacheRow): CachedHoroscope {
  return {
    sign: r.sign as ZodiacSign,
    period: r.period as HoroscopePeriod,
    date: toYmd(r.date),
    title: r.title,
    text: r.text,
    sourceUrl: r.source_url,
    fetchedAt: toIso(r.fetched_at),
  };
}

/** Получить закэшированный гороскоп на знак+период+дату (YYYY-MM-DD). */
export async function getCachedHoroscope(
  db: Executor,
  sign: ZodiacSign,
  period: HoroscopePeriod,
  date: string,
): Promise<CachedHoroscope | null> {
  const res = await db.query<CacheRow>(
    'select * from horoscope_cache where sign = $1 and period = $2 and date = $3',
    [sign, period, date],
  );
  return res.rows[0] ? mapRow(res.rows[0]) : null;
}

export interface SaveCachedInput {
  sign: ZodiacSign;
  period: HoroscopePeriod;
  /** Дата YYYY-MM-DD. */
  date: string;
  title: string;
  text: string;
  sourceUrl: string;
}

/** Сохранить/обновить кэш гороскопа (upsert по знак+период+дата). */
export async function saveCachedHoroscope(
  db: Executor,
  input: SaveCachedInput,
): Promise<CachedHoroscope> {
  const res = await db.query<CacheRow>(
    `insert into horoscope_cache (sign, period, date, title, text, source_url, fetched_at)
     values ($1, $2, $3, $4, $5, $6, now())
     on conflict (sign, period, date) do update set
       title = excluded.title,
       text = excluded.text,
       source_url = excluded.source_url,
       fetched_at = now()
     returning *`,
    [input.sign, input.period, input.date, input.title, input.text, input.sourceUrl],
  );
  log.debug({ sign: input.sign, period: input.period, date: input.date }, 'saveCachedHoroscope');
  return mapRow(res.rows[0]!);
}
