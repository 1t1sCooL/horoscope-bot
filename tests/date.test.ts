import { describe, it, expect } from 'vitest';
import { todayInTz, hourInTz } from '../src/core/date.js';

// 2026-07-08 06:00 UTC = 09:00 Europe/Moscow (+3), 23:00 предыдущего дня в LA (-7).
const NOW = new Date('2026-07-08T06:00:00Z');

describe('core/date', () => {
  it('todayInTz учитывает таймзону', () => {
    expect(todayInTz('Europe/Moscow', NOW)).toBe('2026-07-08');
    expect(todayInTz('UTC', NOW)).toBe('2026-07-08');
    expect(todayInTz('America/Los_Angeles', NOW)).toBe('2026-07-07');
  });

  it('hourInTz возвращает локальный час 0–23', () => {
    expect(hourInTz('Europe/Moscow', NOW)).toBe(9);
    expect(hourInTz('UTC', NOW)).toBe(6);
    expect(hourInTz('America/Los_Angeles', NOW)).toBe(23);
  });
});
