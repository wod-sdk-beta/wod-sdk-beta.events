import { UrlExtensions } from '@wod-sdk-beta/fe/foundation/dom';
import { EventsConstants, OfferKind, type EventFacts, type EventImage, type EventOffer } from '../../contracts';
import { pickText, textLanguageTag, type EventsLocale } from '../text/EventsLocale';
import { eventsText } from '../text/EventsMessages';

/** Names a country in `locale` by its ISO code, falling back to the code where the browser has no name. */
export function countryName(code: string | null | undefined, locale: EventsLocale): string | null {
  if (!code) return null;
  try {
    return new Intl.DisplayNames([locale], { type: 'region' }).of(code.toUpperCase()) ?? code;
  } catch {
    return code;
  }
}

/** Names a language tag in `locale`, such as `Uzbek (Cyrillic)` for `uz-Cyrl`; null for a blank tag and `und`. */
export function languageName(tag: string | null | undefined, locale: EventsLocale): string | null {
  const text = tag?.trim();
  if (!text || text.toLowerCase() === EventsConstants.unknownLocale) return null;
  try {
    const name = new Intl.DisplayNames([locale], { type: 'language' }).of(new Intl.Locale(text).minimize().toString());
    return name ? name.charAt(0).toLocaleUpperCase(locale) + name.slice(1) : text;
  } catch {
    return text;
  }
}

/** The address an image is known by: normalized, with no fragment; the trimmed text when it is no http(s) address. */
function imageAddress(url: string): string {
  const href = UrlExtensions.safeWeb(url);
  if (!href) return url.trim();
  const address = new URL(href);
  address.hash = '';
  // Afisha serves the same hashed photo at _m and _l sizes under its dated media paths.
  if (/^(www\.)?afisha\.uz$/.test(address.hostname)) {
    address.pathname = address.pathname.replace(
      /^(\/uploads\/media\/\d{4}\/\d{2}\/[0-9a-f]{32})_[ml](\.(?:webp|jpe?g|png))$/i,
      '$1$2',
    );
  }
  return address.href;
}

/** Lists an event's images once each with their index in `facts.images`; a repeated file or address drops out. */
export function distinctEventImages(
  images: ReadonlyArray<EventImage> | undefined,
): ReadonlyArray<{ readonly image: EventImage; readonly index: number }> {
  const seen = new Set<string>();
  return (images ?? []).flatMap((image, index) => {
    const file = image.fileRef?.trim().toLowerCase();
    const keys = [...(file ? [`file ${file}`] : []), `url ${imageAddress(image.url)}`];
    const repeated = keys.some((key) => seen.has(key));
    for (const key of keys) seen.add(key);
    return repeated ? [] : [{ image, index }];
  });
}

/** Writes where an event happens: `Venue · Tashkent · Uzbekistan`, whichever parts are known. */
export function formatEventPlace(
  facts: Pick<EventFacts, 'place'>,
  locale: EventsLocale,
  options: { readonly showVenue?: boolean } = {},
): string {
  const place = facts.place;
  if (!place) return '';
  return [options.showVenue === false ? null : place.venue, place.city, countryName(place.country, locale)]
    .filter((part): part is string => Boolean(part && part.trim()))
    .join(' · ');
}

/** Returns an event's title in `locale`, matched by language prefix (`ru` finds `ru-Cyrl`). */
export function eventTitle(facts: Pick<EventFacts, 'title'>, locale: EventsLocale): string {
  return pickText(facts.title, locale);
}

/** Returns the tag (`RU`) shown beside an event's title written in another language than `locale`; null otherwise. */
export function eventTitleLanguage(facts: Pick<EventFacts, 'title'>, locale: EventsLocale): string | null {
  return textLanguageTag(facts.title, locale);
}

const groupDigits = (digits: string) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');

/** Writes an amount with its thousands grouped by a non-breaking space, such as `150 000` or `12.5`. */
export function formatAmount(value: number): string {
  const [whole = '', fraction] = String(value).split('.');
  return fraction ? `${groupDigits(whole)}.${fraction}` : groupDigits(whole);
}

/** Writes an offer's price: `Free`, a range, `from …`, `up to …` or `Price not stated`, never 0 for unknown. */
export function formatOfferPrice(offer: EventOffer, locale: EventsLocale): string {
  if (offer.free) return eventsText('free', locale);
  const unit = offer.currency ? `\u00a0${offer.currency}` : '';
  const amount = (value: number) => `${formatAmount(value)}${unit}`;
  const min = offer.minPrice ?? null;
  const max = offer.maxPrice ?? null;
  if (min !== null && max !== null && min !== max)
    return `${formatAmount(min)}\u00a0–\u00a0${formatAmount(max)}${unit}`;
  if (min !== null && max !== null) return amount(min);
  if (min !== null) return eventsText('priceFrom', locale, { amount: amount(min) });
  if (max !== null) return eventsText('priceUpTo', locale, { amount: amount(max) });
  return eventsText('priceNotStated', locale);
}

/** Returns the first ticket offer, else the first offer; null when the event has none. */
export function ticketOffer(facts: Pick<EventFacts, 'offers'>): EventOffer | null {
  const offers = facts.offers ?? [];
  return offers.find((offer) => offer.kind === OfferKind.Ticket) ?? offers[0] ?? null;
}
