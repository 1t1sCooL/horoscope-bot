import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import {
  parseHoroscope,
  extractPreloadedState,
  sanitizeHoroscopeText,
  buildUrl,
  isZodiacSign,
  resolveSign,
} from '../src/parser/index.js';

const here = dirname(fileURLToPath(import.meta.url));
const fixture = (name: string): string =>
  readFileSync(join(here, 'fixtures', name), 'utf8');

describe('parser/rambler', () => {
  let todayHtml: string;
  let tomorrowHtml: string;

  beforeAll(() => {
    todayHtml = fixture('rambler_aries_today.html');
    tomorrowHtml = fixture('rambler_tomorrow.html');
  });

  it('buildUrl строит корректные адреса', () => {
    expect(buildUrl('aries', 'today')).toBe('https://horoscopes.rambler.ru/aries/');
    expect(buildUrl('leo', 'tomorrow')).toBe('https://horoscopes.rambler.ru/leo/tomorrow/');
  });

  it('isZodiacSign валидирует слаги', () => {
    expect(isZodiacSign('aries')).toBe(true);
    expect(isZodiacSign('dragon')).toBe(false);
  });

  it('resolveSign распознаёт слаг и русское название', () => {
    expect(resolveSign('leo')).toBe('leo');
    expect(resolveSign('Лев')).toBe('leo');
    expect(resolveSign('  РЫБЫ ')).toBe('pisces');
    expect(resolveSign('дракон')).toBeNull();
  });

  it('extractPreloadedState достаёт JSON-состояние', () => {
    const state = extractPreloadedState(todayHtml);
    expect(state?.pages?.horoscope?.general?.content?.text?.[0]?.content).toBeTruthy();
  });

  it('parseHoroscope (today) разбирает гороскоп из JSON', () => {
    const h = parseHoroscope(todayHtml, 'aries', 'today');
    expect(h.sign).toBe('aries');
    expect(h.signRu).toBe('Овен');
    expect(h.period).toBe('today');
    expect(h.text.length).toBeGreaterThan(80);
    expect(h.title).toContain('Овен');
    expect(h.date).toMatch(/^\d{4}-\d{2}-\d{2}/);
    expect(h.sourceUrl).toBe('https://horoscopes.rambler.ru/aries/');
  });

  it('parseHoroscope (tomorrow) берёт дату следующего дня', () => {
    const h = parseHoroscope(tomorrowHtml, 'aries', 'tomorrow');
    expect(h.period).toBe('tomorrow');
    expect(h.text.length).toBeGreaterThan(80);
  });

  it('sanitizeHoroscopeText вырезает промо-предложение со ссылкой', () => {
    const raw =
      'Сегодня Львам нужно заниматься на работе чем-то практичным и неотложным. ' +
      'Берите быка за рога. А важные аспекты своей судьбы можно увидеть в нашем новом разделе ' +
      '<a href="https://horoscopes.rambler.ru/natalnaya-karta/">«Натальная карта»</a>.';
    const clean = sanitizeHoroscopeText(raw);
    expect(clean).not.toContain('<a');
    expect(clean).not.toContain('href');
    expect(clean).not.toContain('rambler.ru');
    expect(clean).not.toContain('Натальная карта');
    expect(clean).toContain('Берите быка за рога.');
    expect(clean).toContain('практичным и неотложным.');
  });

  it('sanitizeHoroscopeText не трогает чистый текст без ссылок', () => {
    const raw = 'Овнам стоит быть смелее. Идите вперёд.';
    expect(sanitizeHoroscopeText(raw)).toBe(raw);
  });

  it('parseHoroscope не пропускает ссылки в текст гороскопа', () => {
    const h = parseHoroscope(todayHtml, 'aries', 'today');
    expect(h.text).not.toContain('<a');
    expect(h.text).not.toContain('href');
  });

  it('parseHoroscope падает с понятной ошибкой, если текста нет нигде', () => {
    const empty = '<html><head></head><body><p>коротко</p></body></html>';
    expect(() => parseHoroscope(empty, 'aries', 'today')).toThrow(/Не удалось распарсить/);
  });
});
