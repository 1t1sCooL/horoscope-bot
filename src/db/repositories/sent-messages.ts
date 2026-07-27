import type { Executor } from '../pool.js';
import type { ZodiacSign } from '../../parser/signs.js';
import { createLogger } from '../../core/logger.js';

const log = createLogger('db:sent-messages');

export interface SentMessage {
  /** user_id (личка) или chat_id (группа/канал). */
  targetId: number;
  /** Дата YYYY-MM-DD. */
  date: string;
  sign: ZodiacSign;
  messageId: number;
}

interface SentMessageRow {
  target_id: string | number;
  date: Date | string;
  sign: string;
  message_id: string | number;
}

const toYmd = (v: Date | string): string =>
  v instanceof Date ? v.toISOString().slice(0, 10) : String(v).slice(0, 10);

function mapRow(r: SentMessageRow): SentMessage {
  return {
    targetId: Number(r.target_id),
    date: toYmd(r.date),
    sign: r.sign as ZodiacSign,
    messageId: Number(r.message_id),
  };
}

/** Запомнить id отправленного сообщения (upsert по target+date+sign). */
export async function recordSentMessage(db: Executor, input: SentMessage): Promise<void> {
  await db.query(
    `insert into sent_messages (target_id, date, sign, message_id)
     values ($1, $2, $3, $4)
     on conflict (target_id, date, sign) do update set
       message_id = excluded.message_id,
       created_at = now()`,
    [input.targetId, input.date, input.sign, input.messageId],
  );
  log.debug(
    { targetId: input.targetId, date: input.date, sign: input.sign },
    'recordSentMessage',
  );
}

/** Все отправленные сообщения за дату (для массовых правок/удаления). */
export async function listSentMessagesForDate(
  db: Executor,
  date: string,
): Promise<SentMessage[]> {
  const res = await db.query<SentMessageRow>(
    'select * from sent_messages where date = $1 order by target_id, sign',
    [date],
  );
  return res.rows.map(mapRow);
}
