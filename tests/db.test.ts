import { describe, it, expect, beforeEach } from 'vitest';
import { newDb } from 'pg-mem';
import {
  runMigrations,
  upsertSubscriber,
  getSubscriber,
  unsubscribe,
  listActiveSubscribers,
  upsertChat,
  getChat,
  setChatSigns,
  disableChat,
  listEnabledChats,
  getCachedHoroscope,
  saveCachedHoroscope,
  type Executor,
} from '../src/db/index.js';

// noAstCoverageCheck — обход ограничения pg-mem на повторный `create table
// if not exists` (no-op); на реальном Postgres не влияет.
function memPool(): Executor {
  const mem = newDb({ noAstCoverageCheck: true });
  const { Pool } = mem.adapters.createPg();
  return new Pool() as unknown as Executor;
}

async function freshDb(): Promise<Executor> {
  const pool = memPool();
  await runMigrations(pool);
  return pool;
}

describe('db/migrations', () => {
  it('применяет 001_init и повторный запуск идемпотентен', async () => {
    const pool = memPool();
    const first = await runMigrations(pool);
    const second = await runMigrations(pool);
    expect(first).toContain('001_init.sql');
    expect(second).toHaveLength(0);
  });
});

describe('db/subscribers', () => {
  let db: Executor;
  beforeEach(async () => {
    db = await freshDb();
  });

  it('upsert создаёт и обновляет подписчика', async () => {
    const s = await upsertSubscriber(db, { userId: 1, sign: 'aries' });
    expect(s.sign).toBe('aries');
    expect(s.isActive).toBe(true);

    const updated = await upsertSubscriber(db, { userId: 1, sign: 'leo', notifyHour: 8 });
    expect(updated.sign).toBe('leo');
    expect(updated.notifyHour).toBe(8);

    const got = await getSubscriber(db, 1);
    expect(got?.sign).toBe('leo');
  });

  it('unsubscribe деактивирует, listActive исключает', async () => {
    await upsertSubscriber(db, { userId: 1, sign: 'aries' });
    await upsertSubscriber(db, { userId: 2, sign: 'leo' });

    expect(await listActiveSubscribers(db)).toHaveLength(2);
    expect(await unsubscribe(db, 1)).toBe(true);
    expect(await unsubscribe(db, 1)).toBe(false);

    const active = await listActiveSubscribers(db);
    expect(active.map((s) => s.userId)).toEqual([2]);
  });

  it('повторная подписка реактивирует', async () => {
    await upsertSubscriber(db, { userId: 1, sign: 'aries' });
    await unsubscribe(db, 1);
    const again = await upsertSubscriber(db, { userId: 1, sign: 'virgo' });
    expect(again.isActive).toBe(true);
    expect(again.sign).toBe('virgo');
  });
});

describe('db/chats', () => {
  let db: Executor;
  beforeEach(async () => {
    db = await freshDb();
  });

  it('upsert чата хранит знаки (jsonb) и listEnabled их отдаёт', async () => {
    const c = await upsertChat(db, {
      chatId: -100123,
      type: 'channel',
      signs: ['aries', 'leo'],
    });
    expect(c.signs).toEqual(['aries', 'leo']);
    expect(c.type).toBe('channel');

    const got = await getChat(db, -100123);
    expect(got?.signs).toEqual(['aries', 'leo']);

    const enabled = await listEnabledChats(db);
    expect(enabled).toHaveLength(1);
  });

  it('setChatSigns меняет список, disableChat отключает', async () => {
    await upsertChat(db, { chatId: -1, type: 'group', signs: ['aries'] });
    const upd = await setChatSigns(db, -1, ['gemini', 'pisces', 'libra']);
    expect(upd?.signs).toEqual(['gemini', 'pisces', 'libra']);

    expect(await disableChat(db, -1)).toBe(true);
    expect(await listEnabledChats(db)).toHaveLength(0);
  });
});

describe('db/cache', () => {
  let db: Executor;
  beforeEach(async () => {
    db = await freshDb();
  });

  it('save/get кэша по знак+период+дата', async () => {
    const saved = await saveCachedHoroscope(db, {
      sign: 'aries',
      period: 'today',
      date: '2026-07-08',
      title: 'Гороскоп на сегодня — Овен',
      text: 'Сегодня Овнам стоит быть изобретательнее.',
      sourceUrl: 'https://horoscopes.rambler.ru/aries/',
    });
    expect(saved.date).toBe('2026-07-08');

    const got = await getCachedHoroscope(db, 'aries', 'today', '2026-07-08');
    expect(got?.text).toContain('Овнам');

    const miss = await getCachedHoroscope(db, 'leo', 'today', '2026-07-08');
    expect(miss).toBeNull();
  });

  it('повторный save обновляет текст (upsert)', async () => {
    const base = {
      sign: 'aries' as const,
      period: 'today' as const,
      date: '2026-07-08',
      title: 't',
      sourceUrl: 'u',
    };
    await saveCachedHoroscope(db, { ...base, text: 'старый' });
    await saveCachedHoroscope(db, { ...base, text: 'новый' });
    const got = await getCachedHoroscope(db, 'aries', 'today', '2026-07-08');
    expect(got?.text).toBe('новый');
  });
});
