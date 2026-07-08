import { describe, it, expect } from 'vitest';
import { freshDb } from './helpers.js';
import { getCachedOrFetch } from '../src/services/horoscope-service.js';
import { saveCachedHoroscope } from '../src/db/index.js';

describe('horoscope-service', () => {
  it('getCachedOrFetch отдаёт из кэша без обращения к сети (cache-hit)', async () => {
    const db = await freshDb();
    await saveCachedHoroscope(db, {
      sign: 'gemini',
      period: 'today',
      date: '2026-07-08',
      title: 'Близнецы',
      text: 'кэшированный текст',
      sourceUrl: 'https://horoscopes.rambler.ru/gemini/',
    });

    const h = await getCachedOrFetch(db, 'gemini', 'today', '2026-07-08');
    expect(h.text).toBe('кэшированный текст');
    expect(h.sign).toBe('gemini');
  });
});
