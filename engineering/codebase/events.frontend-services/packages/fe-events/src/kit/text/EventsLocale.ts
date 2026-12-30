import { EventsConstants, type LocalizedText } from '../../contracts';

/** Defines a language the kit's texts and dates are written in. */
export const EventsLocale = {
  /** Refers to English. */
  En: 'en',
  /** Refers to Russian. */
  Ru: 'ru',
  /** Refers to Uzbek in its Latin script. */
  Uz: 'uz',
} as const;

export type EventsLocale = (typeof EventsLocale)[keyof typeof EventsLocale];

/** Reads a locale tag (`ru-RU`, `uz`, …) as one of the kit's languages, English when it has none of them. */
export function toEventsLocale(tag: string | null | undefined): EventsLocale {
  const language = (tag ?? '').toLowerCase().split(/[-_]/)[0];
  return Object.values(EventsLocale).find((locale) => locale === language) ?? EventsLocale.En;
}

/** Holds a localized text's picked value with the key it was written under (`ru-Cyrl`, `en`, `und`). */
export interface PickedText {
  readonly key: string;
  readonly value: string;
}

const languageOf = (key: string) => key.split('-')[0]?.toLowerCase() ?? '';

/** Finds a text in one language: the exact key, the bare language, its `-Latn` script, then its first key. */
function inLanguage(text: LocalizedText, language: string): PickedText | null {
  const root = languageOf(language);
  const keys = Object.keys(text).filter((key) => languageOf(key) === root && (text[key] ?? '').trim() !== '');
  const key =
    keys.find((item) => item.toLowerCase() === language.toLowerCase()) ??
    keys.find((item) => item.toLowerCase() === root) ??
    keys.find((item) => /-latn$/i.test(item)) ??
    keys[0];
  return key === undefined ? null : { key, value: (text[key] ?? '').trim() };
}

/** Picks a text's value and key: in `locale`'s language, else `und`, else English, else the first; null when empty. */
export function pickTextEntry(text: LocalizedText | null | undefined, locale: string): PickedText | null {
  if (!text) return null;
  const first = Object.keys(text).find((key) => (text[key] ?? '').trim() !== '');
  return (
    inLanguage(text, locale) ??
    inLanguage(text, EventsConstants.unknownLocale) ??
    inLanguage(text, EventsLocale.En) ??
    (first === undefined ? null : { key: first, value: (text[first] ?? '').trim() })
  );
}

/** Picks a localized text's value for `locale`, as {@link pickTextEntry} does; empty when the text has none. */
export function pickText(text: LocalizedText | null | undefined, locale: EventsLocale): string {
  return pickTextEntry(text, locale)?.value ?? '';
}

/** Returns the tag (`RU`) of a text written in another language than `locale`; null for its own, `und` or none. */
export function textLanguageTag(text: LocalizedText | null | undefined, locale: EventsLocale): string | null {
  const language = languageOf(pickTextEntry(text, locale)?.key ?? '');
  return !language || language === EventsConstants.unknownLocale || language === locale ? null : language.toUpperCase();
}
