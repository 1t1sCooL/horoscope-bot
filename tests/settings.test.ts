import { describe, it, expect } from 'vitest';
import {
  makeBot,
  freshDb,
  commandUpdate,
  callbackUpdate,
  chatCommandUpdate,
  chatCallbackUpdate,
  myChatMemberUpdate,
} from './helpers.js';
import { upsertSubscriber, getSubscriber, getChat } from '../src/db/index.js';

describe('настройки', () => {
  it('/settings в личке меняет час и таймзону подписчика', async () => {
    const db = await freshDb();
    await upsertSubscriber(db, { userId: 100, sign: 'leo' });
    const { bot, sent } = await makeBot(db);

    await bot.handleUpdate(commandUpdate('/settings', 100));
    const buttons = sent.at(-1)?.reply_markup?.inline_keyboard?.flat() ?? [];
    expect(buttons.length).toBeGreaterThan(6);

    await bot.handleUpdate(callbackUpdate('set:sub:h:7', 100));
    expect((await getSubscriber(db, 100))?.notifyHour).toBe(7);

    await bot.handleUpdate(callbackUpdate('set:sub:tz:ekb', 100));
    expect((await getSubscriber(db, 100))?.tz).toBe('Asia/Yekaterinburg');
  });

  it('/settings без подписки просит подписаться', async () => {
    const { bot, sent } = await makeBot();
    await bot.handleUpdate(commandUpdate('/settings', 101));
    expect(sent.at(-1)?.text).toMatch(/подпишись/i);
  });

  it('/settings в группе (админ) меняет расписание чата', async () => {
    const { bot, db } = await makeBot();
    await bot.handleUpdate(myChatMemberUpdate('administrator', -777, 'supergroup'));

    await bot.handleUpdate(chatCommandUpdate('/settings', -777, 'supergroup'));
    await bot.handleUpdate(chatCallbackUpdate('set:chat:h:8', -777, 'supergroup'));
    expect((await getChat(db, -777))?.notifyHour).toBe(8);

    await bot.handleUpdate(chatCallbackUpdate('set:chat:tz:vvo', -777, 'supergroup'));
    expect((await getChat(db, -777))?.tz).toBe('Asia/Vladivostok');
  });
});
