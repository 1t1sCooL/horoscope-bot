import { describe, it, expect } from 'vitest';
import { makeBot, freshDb, commandUpdate, callbackUpdate } from './helpers.js';
import { getSubscriber, saveCachedHoroscope } from '../src/db/index.js';
import { todayInTz } from '../src/core/date.js';

describe('подписка в личке', () => {
  it('/start показывает клавиатуру из 12 знаков', async () => {
    const { bot, sent } = await makeBot();
    await bot.handleUpdate(commandUpdate('/start'));

    expect(sent).toHaveLength(1);
    expect(sent[0].text).toMatch(/знак/i);
    const rows = sent[0].reply_markup?.inline_keyboard ?? [];
    const buttons = rows.flat();
    expect(buttons).toHaveLength(12);
    expect(buttons.some((b: { callback_data?: string }) => b.callback_data === 'sign:leo')).toBe(
      true,
    );
  });

  it('выбор знака сохраняет активного подписчика и присылает гороскоп', async () => {
    const db = await freshDb();
    // Засеваем кэш на сегодня, чтобы не ходить в сеть.
    const date = todayInTz('Europe/Moscow');
    await saveCachedHoroscope(db, {
      sign: 'leo',
      period: 'today',
      date,
      title: 'Лев',
      text: 'Сегодня Львам будет сопутствовать удача.',
      sourceUrl: 'https://horoscopes.rambler.ru/leo/',
    });

    const { bot, sent } = await makeBot(db);
    await bot.handleUpdate(callbackUpdate('sign:leo', 777));

    const sub = await getSubscriber(db, 777);
    expect(sub?.sign).toBe('leo');
    expect(sub?.isActive).toBe(true);

    // Должен уйти хотя бы один sendMessage с текстом гороскопа.
    expect(sent.some((m) => /Львам/.test(m.text))).toBe(true);
  });

  it('на неизвестный знак не создаёт подписку', async () => {
    const { bot, db } = await makeBot();
    await bot.handleUpdate(callbackUpdate('sign:dragon', 888));
    expect(await getSubscriber(db, 888)).toBeNull();
  });

  it('/me показывает знак после подписки, /unsubscribe отписывает', async () => {
    const db = await freshDb();
    const { bot, sent } = await makeBot(db);

    await bot.handleUpdate(commandUpdate('/me', 555));
    expect(sent.at(-1)?.text).toMatch(/не подписан/i);

    const date = todayInTz('Europe/Moscow');
    await saveCachedHoroscope(db, {
      sign: 'aries',
      period: 'today',
      date,
      title: 'Овен',
      text: 'текст',
      sourceUrl: 'u',
    });
    await bot.handleUpdate(callbackUpdate('sign:aries', 555));

    await bot.handleUpdate(commandUpdate('/me', 555));
    expect(sent.at(-1)?.text).toMatch(/Овен/);

    await bot.handleUpdate(commandUpdate('/unsubscribe', 555));
    expect(sent.at(-1)?.text).toMatch(/отписал/i);

    const sub = await getSubscriber(db, 555);
    expect(sub?.isActive).toBe(false);
  });
});
