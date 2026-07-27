import axios from 'axios';
import { load } from 'cheerio';
import { createLogger } from '../core/logger.js';
import { withRetry } from '../core/retry.js';
import { SIGNS, signRu, type ZodiacSign } from './signs.js';
import type { Horoscope, HoroscopePeriod } from './types.js';

const log = createLogger('parser');

const BASE_URL = 'https://horoscopes.rambler.ru';
const USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36';
const REQUEST_TIMEOUT_MS = 15_000;
const SSR_MIN_TEXT_LENGTH = 80;

type CheerioAPI = ReturnType<typeof load>;

/** Форма нужной части window.__PRELOADED_STATE__ (только поля, что читаем). */
interface PreloadedState {
  pages?: {
    horoscope?: {
      general?: {
        content?: {
          date?: string;
          title?: string;
          text?: Array<{ content?: string }>;
        };
      };
    };
  };
}

/** Построить URL страницы гороскопа Рамблера. */
export function buildUrl(sign: ZodiacSign, period: HoroscopePeriod): string {
  return period === 'tomorrow' ? `${BASE_URL}/${sign}/tomorrow/` : `${BASE_URL}/${sign}/`;
}

/** Повторяем при сетевых ошибках/таймаутах, 5xx и 429. */
function isRetriableHttpError(error: unknown): boolean {
  if (axios.isAxiosError(error)) {
    const status = error.response?.status;
    return status === undefined || status >= 500 || status === 429;
  }
  return false;
}

/** Загрузить HTML страницы с повторами. Бросает при не-2xx или сетевой ошибке. */
export async function fetchHtml(url: string): Promise<string> {
  return withRetry(
    async () => {
      log.debug({ url }, 'fetchHtml: запрос страницы');
      const res = await axios.get<string>(url, {
        timeout: REQUEST_TIMEOUT_MS,
        responseType: 'text',
        headers: {
          'User-Agent': USER_AGENT,
          'Accept-Language': 'ru,en;q=0.9',
        },
        validateStatus: (status) => status >= 200 && status < 300,
      });
      log.debug({ url, bytes: res.data.length }, 'fetchHtml: получен HTML');
      return res.data;
    },
    {
      attempts: 3,
      baseDelayMs: 500,
      shouldRetry: isRetriableHttpError,
      onRetry: (attempt, error) =>
        log.warn(
          { url, attempt, error: error instanceof Error ? error.message : String(error) },
          'fetchHtml: повтор после ошибки',
        ),
    },
  );
}

/**
 * Достать и распарсить window.__PRELOADED_STATE__ из HTML.
 * Возвращает null, если блок не найден или не парсится.
 */
export function extractPreloadedState(html: string): PreloadedState | null {
  const marker = 'window.__PRELOADED_STATE__';
  const start = html.indexOf(marker);
  if (start === -1) return null;

  const eq = html.indexOf('=', start);
  const end = html.indexOf('</script>', eq);
  if (eq === -1 || end === -1) return null;

  let json = html.slice(eq + 1, end).trim();
  if (json.endsWith(';')) json = json.slice(0, -1);

  try {
    return JSON.parse(json) as PreloadedState;
  } catch (error) {
    log.warn({ error }, 'extractPreloadedState: JSON не распарсился');
    return null;
  }
}

const ANCHOR_RE = /<a\b[^>]*>.*?<\/a>/gis;
/** Маркер бывшей ссылки (Private Use Area) — не пунктуация, не ломает разбиение. */
const LINK_TOKEN = '';
const HTML_TAG_RE = /<[^>]+>/g;
const ENTITIES: Record<string, string> = {
  '&nbsp;': ' ',
  '&mdash;': '—',
  '&ndash;': '–',
  '&laquo;': '«',
  '&raquo;': '»',
  '&hellip;': '…',
  '&quot;': '"',
  '&#39;': "'",
  '&amp;': '&',
};

/** Срезать остаточные HTML-теги и декодировать частые сущности. */
function stripTags(s: string): string {
  return s
    .replace(HTML_TAG_RE, '')
    .replace(/&[a-z]+;|&#\d+;/gi, (m) => ENTITIES[m] ?? m);
}

/**
 * Вычистить текст гороскопа от рекламных вставок Рамблера.
 * В самом тексте гороскопа ссылок не бывает, поэтому любое предложение
 * со ссылкой (<a href>) — это промо-блок («Натальная карта», Таро и т.п.);
 * такие предложения выбрасываем целиком, затем срезаем остаточные теги.
 */
export function sanitizeHoroscopeText(raw: string): string {
  // Ссылки → маркер, чтобы точки в URL не ломали разбиение на предложения.
  const marked = raw.replace(ANCHOR_RE, LINK_TOKEN);
  const sentences = marked.match(/[^.!?…]*[.!?…]+|[^.!?…]+$/g) ?? [marked];
  const kept = sentences.filter((s) => !s.includes(LINK_TOKEN));
  return stripTags(kept.join(''))
    .replace(/[ \t]+/g, ' ')
    .replace(/\s+([.,!?;:…])/g, '$1')
    .trim();
}

/** Fallback: взять самый длинный <p> с собственным текстом из SSR-разметки. */
function extractFromSsr($: CheerioAPI): { title: string; text: string } | null {
  let best = '';
  $('p').each((_, el) => {
    const own = $(el).clone().children().remove().end().text().trim();
    if (own.length > best.length) best = own;
  });
  if (best.length < SSR_MIN_TEXT_LENGTH) return null;
  return { title: $('h1').first().text().trim(), text: best };
}

/**
 * Разобрать HTML страницы Рамблера в объект Horoscope.
 * Приоритет — JSON-состояние; при его отсутствии — SSR-fallback.
 * Бросает, если текст не удалось извлечь ни одним способом.
 */
export function parseHoroscope(
  html: string,
  sign: ZodiacSign,
  period: HoroscopePeriod,
): Horoscope {
  const sourceUrl = buildUrl(sign, period);
  const fetchedAt = new Date().toISOString();

  const content = extractPreloadedState(html)?.pages?.horoscope?.general?.content;
  const rawJsonText = content?.text?.[0]?.content?.trim();
  const jsonText = rawJsonText ? sanitizeHoroscopeText(rawJsonText) : undefined;

  if (jsonText) {
    const horoscope: Horoscope = {
      sign,
      signRu: signRu(sign),
      period,
      date: content?.date ?? fetchedAt,
      title: content?.title?.trim() ?? '',
      text: jsonText,
      sourceUrl,
      fetchedAt,
    };
    log.info(
      { sign, period, date: horoscope.date, len: jsonText.length },
      'parseHoroscope: успех (JSON)',
    );
    return horoscope;
  }

  log.warn({ sign, period }, 'parseHoroscope: JSON пуст, пробую SSR-fallback');
  const ssr = extractFromSsr(load(html));
  if (!ssr) {
    log.error({ sign, period, sourceUrl }, 'parseHoroscope: не удалось извлечь текст');
    throw new Error(`Не удалось распарсить гороскоп ${sign}/${period} (${sourceUrl})`);
  }

  return {
    sign,
    signRu: signRu(sign),
    period,
    date: fetchedAt,
    title: ssr.title,
    text: sanitizeHoroscopeText(ssr.text),
    sourceUrl,
    fetchedAt,
  };
}

/** Получить гороскоп для одного знака (загрузка + парсинг). */
export async function getHoroscope(
  sign: ZodiacSign,
  period: HoroscopePeriod = 'today',
): Promise<Horoscope> {
  const html = await fetchHtml(buildUrl(sign, period));
  return parseHoroscope(html, sign, period);
}

/**
 * Получить гороскопы для всех 12 знаков с ограниченной конкурентностью.
 * Сбойные знаки пропускаются (логируются), не роняя весь батч.
 */
export async function getAllHoroscopes(
  period: HoroscopePeriod = 'today',
  concurrency = 4,
): Promise<Horoscope[]> {
  const slugs = Object.keys(SIGNS) as ZodiacSign[];
  const results: Horoscope[] = [];

  for (let i = 0; i < slugs.length; i += concurrency) {
    const batch = slugs.slice(i, i + concurrency);
    const settled = await Promise.allSettled(batch.map((s) => getHoroscope(s, period)));
    settled.forEach((r, idx) => {
      if (r.status === 'fulfilled') {
        results.push(r.value);
      } else {
        const reason = r.reason instanceof Error ? r.reason.message : String(r.reason);
        log.error({ sign: batch[idx], reason }, 'getAllHoroscopes: знак пропущен');
      }
    });
  }

  log.info({ period, ok: results.length, total: slugs.length }, 'getAllHoroscopes: готово');
  return results;
}
