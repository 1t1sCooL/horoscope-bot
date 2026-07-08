/* eslint-disable @typescript-eslint/no-explicit-any */
import { newDb } from 'pg-mem';
import { createBot } from '../src/bot/index.js';
import { runMigrations, type Executor } from '../src/db/index.js';

/** pg-mem пул (noAstCoverageCheck — обход ограничения на повторный create). */
export function memPool(): Executor {
  const mem = newDb({ noAstCoverageCheck: true });
  const { Pool } = mem.adapters.createPg();
  return new Pool() as unknown as Executor;
}

/** Свежая БД с применёнными миграциями. */
export async function freshDb(): Promise<Executor> {
  const db = memPool();
  await runMigrations(db);
  return db;
}

const BOT_INFO = {
  id: 42,
  is_bot: true,
  first_name: 'Test',
  username: 'test_bot',
  can_join_groups: true,
  can_read_all_group_messages: false,
  supports_inline_queries: false,
  can_connect_to_business: false,
  has_main_web_app: false,
};

export interface TestBot {
  bot: any;
  sent: any[];
  calls: { method: string; payload: any }[];
  db: Executor;
}

/** Бот на pg-mem с перехватом исходящих вызовов API (без сети). */
export async function makeBot(db?: Executor): Promise<TestBot> {
  const database = db ?? (await freshDb());
  const bot = createBot({ db: database }, { botInfo: BOT_INFO as any }) as any;
  const sent: any[] = [];
  const calls: { method: string; payload: any }[] = [];

  bot.api.config.use((_prev: unknown, method: string, payload: any) => {
    calls.push({ method, payload });
    if (method === 'sendMessage') sent.push(payload);
    let result: any = true;
    if (method === 'sendMessage') {
      result = { message_id: 1, date: 0, chat: { id: payload.chat_id }, text: payload.text };
    } else if (method === 'getChatMember') {
      // По умолчанию считаем пользователя администратором.
      result = { status: 'administrator', user: { id: payload.user_id, is_bot: false, first_name: 'U' } };
    }
    return Promise.resolve({ ok: true, result });
  });

  return { bot, sent, calls, db: database };
}

const BOT_USER = { id: 42, is_bot: true, first_name: 'Test', username: 'test_bot' };

/** Апдейт my_chat_member (бота добавили/удалили из чата). */
export function myChatMemberUpdate(status: string, chatId = -100, chatType = 'group') {
  return {
    update_id: 1,
    my_chat_member: {
      chat: { id: chatId, type: chatType, title: 'G' },
      from: { id: 1, is_bot: false, first_name: 'Admin' },
      date: 0,
      old_chat_member: { status: 'left', user: BOT_USER },
      new_chat_member: { status, user: BOT_USER },
    },
  };
}

/** Команда в групповом чате. */
export function chatCommandUpdate(text: string, chatId = -100, chatType = 'group', userId = 1) {
  const cmd = text.split(' ')[0] ?? text;
  return {
    update_id: 1,
    message: {
      message_id: 1,
      date: 0,
      chat: { id: chatId, type: chatType, title: 'G' },
      from: { id: userId, is_bot: false, first_name: 'U' },
      text,
      entities: [{ type: 'bot_command', offset: 0, length: cmd.length }],
    },
  };
}

/** Пост в канале. */
export function channelPostUpdate(text: string, chatId = -100) {
  return {
    update_id: 1,
    channel_post: {
      message_id: 1,
      date: 0,
      chat: { id: chatId, type: 'channel', title: 'Ch' },
      text,
    },
  };
}

/** callback_query в групповом чате. */
export function chatCallbackUpdate(data: string, chatId = -100, chatType = 'group', userId = 1) {
  return {
    update_id: 1,
    callback_query: {
      id: 'cb1',
      chat_instance: 'ci1',
      data,
      from: { id: userId, is_bot: false, first_name: 'U' },
      message: {
        message_id: 5,
        date: 0,
        chat: { id: chatId, type: chatType, title: 'G' },
        from: BOT_USER,
        text: 'Выбери знаки для публикации в этом чате:',
      },
    },
  };
}

/** Апдейт-команда (по умолчанию из личного чата). */
export function commandUpdate(text: string, userId = 1, chatType = 'private') {
  const cmd = text.split(' ')[0] ?? text;
  return {
    update_id: 1,
    message: {
      message_id: 1,
      date: 0,
      chat: { id: userId, type: chatType, first_name: 'U' },
      from: { id: userId, is_bot: false, first_name: 'U' },
      text,
      entities: [{ type: 'bot_command', offset: 0, length: cmd.length }],
    },
  };
}

/** Апдейт callback_query (нажатие inline-кнопки). */
export function callbackUpdate(data: string, userId = 1) {
  return {
    update_id: 1,
    callback_query: {
      id: 'cb1',
      chat_instance: 'ci1',
      data,
      from: { id: userId, is_bot: false, first_name: 'U' },
      message: {
        message_id: 5,
        date: 0,
        chat: { id: userId, type: 'private', first_name: 'U' },
        from: { id: 42, is_bot: true, first_name: 'Test' },
        text: 'Выбери свой знак зодиака:',
      },
    },
  };
}
