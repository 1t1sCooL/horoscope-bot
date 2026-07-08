import type { Executor } from '../pool.js';
import type { Subscriber } from '../types.js';
import type { ZodiacSign } from '../../parser/signs.js';
import type { HoroscopePeriod } from '../../parser/types.js';
import { createLogger } from '../../core/logger.js';

const log = createLogger('db:subscribers');

interface SubscriberRow {
  user_id: string | number;
  sign: string;
  period: string;
  tz: string;
  notify_hour: string | number;
  is_active: boolean;
  last_notified_date: Date | string | null;
  created_at: Date | string;
  updated_at: Date | string;
}

const toIso = (v: Date | string): string =>
  v instanceof Date ? v.toISOString() : new Date(v).toISOString();

const toYmdN = (v: Date | string | null): string | null =>
  v == null ? null : v instanceof Date ? v.toISOString().slice(0, 10) : String(v).slice(0, 10);

function mapRow(r: SubscriberRow): Subscriber {
  return {
    userId: Number(r.user_id),
    sign: r.sign as ZodiacSign,
    period: r.period as HoroscopePeriod,
    tz: r.tz,
    notifyHour: Number(r.notify_hour),
    isActive: r.is_active,
    lastNotifiedDate: toYmdN(r.last_notified_date),
    createdAt: toIso(r.created_at),
    updatedAt: toIso(r.updated_at),
  };
}

export interface UpsertSubscriberInput {
  userId: number;
  sign: ZodiacSign;
  period?: HoroscopePeriod;
  tz?: string;
  notifyHour?: number;
}

/** Создать или обновить подписчика (повторная подписка реактивирует). */
export async function upsertSubscriber(
  db: Executor,
  input: UpsertSubscriberInput,
): Promise<Subscriber> {
  const { userId, sign, period = 'today', tz = 'Europe/Moscow', notifyHour = 9 } = input;
  const res = await db.query<SubscriberRow>(
    `insert into subscribers (user_id, sign, period, tz, notify_hour, is_active, updated_at)
     values ($1, $2, $3, $4, $5, true, now())
     on conflict (user_id) do update set
       sign = excluded.sign,
       period = excluded.period,
       tz = excluded.tz,
       notify_hour = excluded.notify_hour,
       is_active = true,
       updated_at = now()
     returning *`,
    [userId, sign, period, tz, notifyHour],
  );
  log.debug({ userId, sign }, 'upsertSubscriber');
  return mapRow(res.rows[0]!);
}

/** Получить подписчика по user_id. */
export async function getSubscriber(db: Executor, userId: number): Promise<Subscriber | null> {
  const res = await db.query<SubscriberRow>('select * from subscribers where user_id = $1', [
    userId,
  ]);
  return res.rows[0] ? mapRow(res.rows[0]) : null;
}

/** Отписать (мягко — is_active=false). Возвращает true, если что-то изменилось. */
export async function unsubscribe(db: Executor, userId: number): Promise<boolean> {
  const res = await db.query(
    'update subscribers set is_active = false, updated_at = now() where user_id = $1 and is_active = true',
    [userId],
  );
  const changed = (res.rowCount ?? 0) > 0;
  log.debug({ userId, changed }, 'unsubscribe');
  return changed;
}

/** Все активные подписчики. */
export async function listActiveSubscribers(db: Executor): Promise<Subscriber[]> {
  const res = await db.query<SubscriberRow>(
    'select * from subscribers where is_active = true order by user_id',
  );
  return res.rows.map(mapRow);
}

export interface ScheduleUpdate {
  notifyHour?: number;
  tz?: string;
}

/** Обновить час/таймзону рассылки подписчика (частично). */
export async function updateSubscriberSchedule(
  db: Executor,
  userId: number,
  upd: ScheduleUpdate,
): Promise<Subscriber | null> {
  const res = await db.query<SubscriberRow>(
    `update subscribers set
       notify_hour = coalesce($2, notify_hour),
       tz = coalesce($3, tz),
       updated_at = now()
     where user_id = $1
     returning *`,
    [userId, upd.notifyHour ?? null, upd.tz ?? null],
  );
  log.debug({ userId, upd }, 'updateSubscriberSchedule');
  return res.rows[0] ? mapRow(res.rows[0]) : null;
}

/** Отметить дату последней успешной рассылки подписчику. */
export async function markSubscriberNotified(
  db: Executor,
  userId: number,
  date: string,
): Promise<void> {
  await db.query(
    'update subscribers set last_notified_date = $2, updated_at = now() where user_id = $1',
    [userId, date],
  );
  log.debug({ userId, date }, 'markSubscriberNotified');
}
