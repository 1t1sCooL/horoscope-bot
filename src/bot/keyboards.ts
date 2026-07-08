import { InlineKeyboard } from 'grammy';
import { SIGNS, ZODIAC_SLUGS, type ZodiacSign } from '../parser/signs.js';

/** Префикс callback_data для выбора знака в личке: `sign:aries`. */
export const SIGN_CALLBACK_PREFIX = 'sign:';

/** Префикс callback_data для тоггла знака в чате: `csign:aries`. */
export const CHAT_SIGN_PREFIX = 'csign:';

/** callback_data кнопки «Готово» настройки чата. */
export const CHAT_SIGNS_DONE = 'csdone';

/** Inline-клавиатура с 12 знаками зодиака (личка), по 3 в ряд. */
export function signKeyboard(): InlineKeyboard {
  const kb = new InlineKeyboard();
  ZODIAC_SLUGS.forEach((slug, i) => {
    kb.text(SIGNS[slug], `${SIGN_CALLBACK_PREFIX}${slug}`);
    if ((i + 1) % 3 === 0) kb.row();
  });
  return kb;
}

export interface TimezoneOption {
  id: string;
  tz: string;
  label: string;
}

/** Курированный список таймзон РФ/СНГ для настроек. */
export const TIMEZONES: TimezoneOption[] = [
  { id: 'kgd', tz: 'Europe/Kaliningrad', label: 'Калининград +2' },
  { id: 'msk', tz: 'Europe/Moscow', label: 'Москва +3' },
  { id: 'ekb', tz: 'Asia/Yekaterinburg', label: 'Екатеринбург +5' },
  { id: 'oms', tz: 'Asia/Omsk', label: 'Омск +6' },
  { id: 'nsk', tz: 'Asia/Novosibirsk', label: 'Новосибирск +7' },
  { id: 'irk', tz: 'Asia/Irkutsk', label: 'Иркутск +8' },
  { id: 'yak', tz: 'Asia/Yakutsk', label: 'Якутск +9' },
  { id: 'vvo', tz: 'Asia/Vladivostok', label: 'Владивосток +10' },
];

/** Часы для утренней рассылки. */
export const MORNING_HOURS = [6, 7, 8, 9, 10, 11] as const;

/** Клавиатура настроек: выбор часа и таймзоны (текущие помечены ✅). */
export function settingsKeyboard(scope: 'sub' | 'chat', hour: number, tz: string): InlineKeyboard {
  const kb = new InlineKeyboard();
  MORNING_HOURS.forEach((h) => {
    kb.text((h === hour ? '✅ ' : '') + `${h}:00`, `set:${scope}:h:${h}`);
  });
  kb.row();
  TIMEZONES.forEach((z, i) => {
    kb.text((z.tz === tz ? '✅ ' : '') + z.label, `set:${scope}:tz:${z.id}`);
    if ((i + 1) % 2 === 0) kb.row();
  });
  return kb;
}

/** Клавиатура мультивыбора знаков для чата (выбранные помечены ✅) + «Готово». */
export function chatSignsKeyboard(selected: ZodiacSign[]): InlineKeyboard {
  const set = new Set(selected);
  const kb = new InlineKeyboard();
  ZODIAC_SLUGS.forEach((slug, i) => {
    const label = (set.has(slug) ? '✅ ' : '') + SIGNS[slug];
    kb.text(label, `${CHAT_SIGN_PREFIX}${slug}`);
    if ((i + 1) % 3 === 0) kb.row();
  });
  kb.row().text('Готово', CHAT_SIGNS_DONE);
  return kb;
}
