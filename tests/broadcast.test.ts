import { describe, it, expect } from 'vitest';
import { freshDb } from './helpers.js';
import { runMorningBroadcast } from '../src/services/index.js';
import {
  upsertSubscriber,
  saveCachedHoroscope,
  getSubscriber,
  listActiveSubscribers,
  upsertChat,
  getChat,
  listSentMessagesForDate,
} from '../src/db/index.js';

// 09:00 Europe/Moscow
const NOW = new Date('2026-07-08T06:00:00Z');

describe('broadcast', () => {
  it('шлёт только тем, у кого сейчас notify_hour, и идемпотентно за день', async () => {
    const db = await freshDb();
    await upsertSubscriber(db, { userId: 1, sign: 'leo', notifyHour: 9, tz: 'Europe/Moscow' });
    await upsertSubscriber(db, { userId: 2, sign: 'aries', notifyHour: 10, tz: 'Europe/Moscow' });
    await saveCachedHoroscope(db, {
      sign: 'leo',
      period: 'today',
      date: '2026-07-08',
      title: 'Лев',
      text: 'львиный текст',
      sourceUrl: 'u',
    });

    const sent: { chatId: number; text: string }[] = [];
    const send = async (chatId: number, text: string): Promise<number> => {
      sent.push({ chatId, text });
      return sent.length;
    };

    const r1 = await runMorningBroadcast({ db, send }, NOW);
    expect(r1.sent).toBe(1);
    expect(r1.skipped).toBe(1);
    expect(sent).toHaveLength(1);
    expect(sent[0]?.chatId).toBe(1);
    expect(sent[0]?.text).toMatch(/львиный/);

    expect((await getSubscriber(db, 1))?.lastNotifiedDate).toBe('2026-07-08');

    // message_id сохранён — для будущего удаления/редактирования.
    const recorded = await listSentMessagesForDate(db, '2026-07-08');
    expect(recorded).toHaveLength(1);
    expect(recorded[0]).toMatchObject({ targetId: 1, sign: 'leo', messageId: 1 });

    // Повторный прогон в тот же час — уже отправлено.
    const r2 = await runMorningBroadcast({ db, send }, NOW);
    expect(r2.sent).toBe(0);
    expect(sent).toHaveLength(1);
  });

  it('публикует в активный чат по каждому знаку и идемпотентно за день', async () => {
    const db = await freshDb();
    await upsertChat(db, {
      chatId: -100700,
      type: 'channel',
      signs: ['aries', 'leo'],
      notifyHour: 9,
      tz: 'Europe/Moscow',
    });
    await saveCachedHoroscope(db, {
      sign: 'aries',
      period: 'today',
      date: '2026-07-08',
      title: '',
      text: 'овен-текст',
      sourceUrl: 'u',
    });
    await saveCachedHoroscope(db, {
      sign: 'leo',
      period: 'today',
      date: '2026-07-08',
      title: '',
      text: 'лев-текст',
      sourceUrl: 'u',
    });

    const sent: { chatId: number; text: string }[] = [];
    const send = async (chatId: number, text: string): Promise<number> => {
      sent.push({ chatId, text });
      return sent.length;
    };

    const r1 = await runMorningBroadcast({ db, send }, NOW);
    expect(r1.sent).toBe(2); // два знака = два сообщения
    expect(sent.filter((s) => s.chatId === -100700)).toHaveLength(2);
    expect((await getChat(db, -100700))?.lastNotifiedDate).toBe('2026-07-08');

    const r2 = await runMorningBroadcast({ db, send }, NOW);
    expect(r2.sent).toBe(0);
  });

  it('деактивирует подписчика при постоянной ошибке доставки', async () => {
    const db = await freshDb();
    await upsertSubscriber(db, { userId: 1, sign: 'leo', notifyHour: 9, tz: 'Europe/Moscow' });
    await saveCachedHoroscope(db, {
      sign: 'leo',
      period: 'today',
      date: '2026-07-08',
      title: '',
      text: 't',
      sourceUrl: 'u',
    });

    const send = async (): Promise<number> => {
      throw new Error('blocked');
    };
    const r = await runMorningBroadcast({ db, send, isPermanentFailure: () => true }, NOW);
    expect(r.failed).toBe(1);
    expect(await listActiveSubscribers(db)).toHaveLength(0);
  });

  it('вызывает alert при наличии ошибок', async () => {
    const db = await freshDb();
    await upsertSubscriber(db, { userId: 1, sign: 'leo', notifyHour: 9, tz: 'Europe/Moscow' });
    await saveCachedHoroscope(db, {
      sign: 'leo',
      period: 'today',
      date: '2026-07-08',
      title: '',
      text: 't',
      sourceUrl: 'u',
    });

    const alerts: string[] = [];
    const send = async (): Promise<number> => {
      throw new Error('x');
    };
    await runMorningBroadcast(
      { db, send, alert: async (t: string) => void alerts.push(t) },
      NOW,
    );
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toMatch(/ошибок 1/);
  });

  it('ошибка отправки одному не мешает остальным', async () => {
    const db = await freshDb();
    await upsertSubscriber(db, { userId: 1, sign: 'leo', notifyHour: 9, tz: 'Europe/Moscow' });
    await upsertSubscriber(db, { userId: 2, sign: 'leo', notifyHour: 9, tz: 'Europe/Moscow' });
    await saveCachedHoroscope(db, {
      sign: 'leo',
      period: 'today',
      date: '2026-07-08',
      title: 'Лев',
      text: 'txt',
      sourceUrl: 'u',
    });

    const send = async (chatId: number): Promise<number> => {
      if (chatId === 1) throw new Error('bot blocked');
      return chatId;
    };

    const r = await runMorningBroadcast({ db, send }, NOW);
    expect(r.failed).toBe(1);
    expect(r.sent).toBe(1);
    // Упавший НЕ помечен (получит позже), успешный помечен.
    expect((await getSubscriber(db, 1))?.lastNotifiedDate).toBeNull();
    expect((await getSubscriber(db, 2))?.lastNotifiedDate).toBe('2026-07-08');
  });
});
