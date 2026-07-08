import type { Executor } from '../pool.js';
import type { ChatConfig, ChatType } from '../types.js';
import type { ZodiacSign } from '../../parser/signs.js';
import type { HoroscopePeriod } from '../../parser/types.js';
import { createLogger } from '../../core/logger.js';

const log = createLogger('db:chats');

interface ChatRow {
  chat_id: string | number;
  type: string;
  signs: unknown;
  period: string;
  tz: string;
  notify_hour: string | number;
  is_enabled: boolean;
  last_notified_date: Date | string | null;
  created_at: Date | string;
  updated_at: Date | string;
}

const toIso = (v: Date | string): string =>
  v instanceof Date ? v.toISOString() : new Date(v).toISOString();

const toYmdN = (v: Date | string | null): string | null =>
  v == null ? null : v instanceof Date ? v.toISOString().slice(0, 10) : String(v).slice(0, 10);

function parseSigns(raw: unknown): ZodiacSign[] {
  const arr = typeof raw === 'string' ? (JSON.parse(raw) as unknown) : raw;
  return Array.isArray(arr) ? (arr as ZodiacSign[]) : [];
}

function mapRow(r: ChatRow): ChatConfig {
  return {
    chatId: Number(r.chat_id),
    type: r.type as ChatType,
    signs: parseSigns(r.signs),
    period: r.period as HoroscopePeriod,
    tz: r.tz,
    notifyHour: Number(r.notify_hour),
    isEnabled: r.is_enabled,
    lastNotifiedDate: toYmdN(r.last_notified_date),
    createdAt: toIso(r.created_at),
    updatedAt: toIso(r.updated_at),
  };
}

export interface UpsertChatInput {
  chatId: number;
  type: ChatType;
  signs?: ZodiacSign[];
  period?: HoroscopePeriod;
  tz?: string;
  notifyHour?: number;
}

/** Создать или обновить настройки чата (повторное добавление реактивирует). */
export async function upsertChat(db: Executor, input: UpsertChatInput): Promise<ChatConfig> {
  const {
    chatId,
    type,
    signs = [],
    period = 'today',
    tz = 'Europe/Moscow',
    notifyHour = 9,
  } = input;
  const res = await db.query<ChatRow>(
    `insert into chats (chat_id, type, signs, period, tz, notify_hour, is_enabled, updated_at)
     values ($1, $2, $3::jsonb, $4, $5, $6, true, now())
     on conflict (chat_id) do update set
       type = excluded.type,
       signs = excluded.signs,
       period = excluded.period,
       tz = excluded.tz,
       notify_hour = excluded.notify_hour,
       is_enabled = true,
       updated_at = now()
     returning *`,
    [chatId, type, JSON.stringify(signs), period, tz, notifyHour],
  );
  log.debug({ chatId, type, signs }, 'upsertChat');
  return mapRow(res.rows[0]!);
}

/** Получить настройки чата. */
export async function getChat(db: Executor, chatId: number): Promise<ChatConfig | null> {
  const res = await db.query<ChatRow>('select * from chats where chat_id = $1', [chatId]);
  return res.rows[0] ? mapRow(res.rows[0]) : null;
}

/** Задать список знаков для чата. */
export async function setChatSigns(
  db: Executor,
  chatId: number,
  signs: ZodiacSign[],
): Promise<ChatConfig | null> {
  const res = await db.query<ChatRow>(
    'update chats set signs = $2::jsonb, updated_at = now() where chat_id = $1 returning *',
    [chatId, JSON.stringify(signs)],
  );
  log.debug({ chatId, signs }, 'setChatSigns');
  return res.rows[0] ? mapRow(res.rows[0]) : null;
}

/** Отключить чат (мягко). Возвращает true, если что-то изменилось. */
export async function disableChat(db: Executor, chatId: number): Promise<boolean> {
  const res = await db.query(
    'update chats set is_enabled = false, updated_at = now() where chat_id = $1 and is_enabled = true',
    [chatId],
  );
  const changed = (res.rowCount ?? 0) > 0;
  log.debug({ chatId, changed }, 'disableChat');
  return changed;
}

/** Все активные чаты. */
export async function listEnabledChats(db: Executor): Promise<ChatConfig[]> {
  const res = await db.query<ChatRow>(
    'select * from chats where is_enabled = true order by chat_id',
  );
  return res.rows.map(mapRow);
}

export interface ChatScheduleUpdate {
  notifyHour?: number;
  tz?: string;
}

/** Обновить час/таймзону публикации в чат (частично). */
export async function updateChatSchedule(
  db: Executor,
  chatId: number,
  upd: ChatScheduleUpdate,
): Promise<ChatConfig | null> {
  const res = await db.query<ChatRow>(
    `update chats set
       notify_hour = coalesce($2, notify_hour),
       tz = coalesce($3, tz),
       updated_at = now()
     where chat_id = $1
     returning *`,
    [chatId, upd.notifyHour ?? null, upd.tz ?? null],
  );
  log.debug({ chatId, upd }, 'updateChatSchedule');
  return res.rows[0] ? mapRow(res.rows[0]) : null;
}

/** Отметить дату последней успешной публикации в чат. */
export async function markChatNotified(
  db: Executor,
  chatId: number,
  date: string,
): Promise<void> {
  await db.query(
    'update chats set last_notified_date = $2, updated_at = now() where chat_id = $1',
    [chatId, date],
  );
  log.debug({ chatId, date }, 'markChatNotified');
}
