/**
 * Справочник знаков зодиака: slug Рамблера (в URL) → русское название.
 */
export const SIGNS = {
  aries: 'Овен',
  taurus: 'Телец',
  gemini: 'Близнецы',
  cancer: 'Рак',
  leo: 'Лев',
  virgo: 'Дева',
  libra: 'Весы',
  scorpio: 'Скорпион',
  sagittarius: 'Стрелец',
  capricorn: 'Козерог',
  aquarius: 'Водолей',
  pisces: 'Рыбы',
} as const;

/** Слаг знака зодиака в URL Рамблера, например 'aries'. */
export type ZodiacSign = keyof typeof SIGNS;

/** Все 12 слагов в фиксированном порядке. */
export const ZODIAC_SLUGS = Object.keys(SIGNS) as ZodiacSign[];

/** Проверка, что строка — валидный слаг знака зодиака. */
export function isZodiacSign(value: string): value is ZodiacSign {
  return value in SIGNS;
}

/** Русское название знака по слагу. */
export function signRu(sign: ZodiacSign): string {
  return SIGNS[sign];
}

const RU_TO_SLUG = new Map<string, ZodiacSign>(
  Object.entries(SIGNS).map(([slug, ru]) => [ru.toLowerCase(), slug as ZodiacSign]),
);

/** Распознать знак по слагу (aries) ИЛИ русскому названию (Овен). */
export function resolveSign(input: string): ZodiacSign | null {
  const s = input.trim().toLowerCase();
  if (isZodiacSign(s)) return s;
  return RU_TO_SLUG.get(s) ?? null;
}
