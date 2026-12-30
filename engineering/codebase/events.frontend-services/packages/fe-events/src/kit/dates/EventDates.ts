import { DateCertainty, DatePrecision, type EventDeadline, type EventModel, type EventWhen } from '../../contracts';
import { eventHarvestedAt } from '../facts/EventSources';
import { EventsLocale } from '../text/EventsLocale';
import { eventsText } from '../text/EventsMessages';

/** Holds the parts of a date that are known; a part beyond `precision` is never filled in. */
export interface EventWhenParts {
  readonly precision: Exclude<DatePrecision, typeof DatePrecision.Unknown>;
  readonly year: number;
  /** 0-based month, from `month` precision on. */
  readonly month?: number;
  readonly day?: number;
  readonly hour?: number;
  readonly minute?: number;
}

/** Holds the calendar days a date covers: a month covers its whole month, a year its whole year. */
export interface EventWhenRange {
  /** `YYYY-MM-DD` of the first day covered. */
  readonly first: string;
  /** `YYYY-MM-DD` of the last day covered. */
  readonly last: string;
}

interface MonthNames {
  readonly short: ReadonlyArray<string>;
  readonly standalone: ReadonlyArray<string>;
  readonly long: ReadonlyArray<string>;
}

const English = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const EnglishShort = English.map((name) => name.slice(0, 3));
const UzbekShort = ['yan', 'fev', 'mar', 'apr', 'may', 'iyn', 'iyl', 'avg', 'sen', 'okt', 'noy', 'dek'];

/** Fixed tables keep dates identical in every browser, whatever its ICU data. */
const monthNames: Record<EventsLocale, MonthNames> = {
  [EventsLocale.En]: { short: EnglishShort, standalone: EnglishShort, long: English },
  [EventsLocale.Uz]: {
    short: UzbekShort,
    standalone: UzbekShort,
    long: [
      'Yanvar',
      'Fevral',
      'Mart',
      'Aprel',
      'May',
      'Iyun',
      'Iyul',
      'Avgust',
      'Sentabr',
      'Oktabr',
      'Noyabr',
      'Dekabr',
    ],
  },
  [EventsLocale.Ru]: {
    short: ['янв.', 'февр.', 'мар.', 'апр.', 'мая', 'июн.', 'июл.', 'авг.', 'сент.', 'окт.', 'нояб.', 'дек.'],
    standalone: ['янв.', 'февр.', 'март', 'апр.', 'май', 'июнь', 'июль', 'авг.', 'сент.', 'окт.', 'нояб.', 'дек.'],
    long: [
      'Январь',
      'Февраль',
      'Март',
      'Апрель',
      'Май',
      'Июнь',
      'Июль',
      'Август',
      'Сентябрь',
      'Октябрь',
      'Ноябрь',
      'Декабрь',
    ],
  },
};

const Rank: Record<DatePrecision, number> = {
  [DatePrecision.Unknown]: 0,
  [DatePrecision.Year]: 1,
  [DatePrecision.Month]: 2,
  [DatePrecision.Day]: 3,
  [DatePrecision.Minute]: 4,
};
const ByRank = [
  DatePrecision.Unknown,
  DatePrecision.Year,
  DatePrecision.Month,
  DatePrecision.Day,
  DatePrecision.Minute,
] as const;
const valuePattern = /^(\d{4})(?:-(\d{2})(?:-(\d{2})(?:T(\d{2}):(\d{2}))?)?)?$/;
const pad = (value: number) => String(value).padStart(2, '0');
const daysInMonth = (year: number, month: number) => new Date(Date.UTC(year, month + 1, 0)).getUTCDate();

/** Reads what a date says, at the lower of its precision and its value's shape; null when unknown or unreadable. */
export function readEventWhen(when: EventWhen | null | undefined): EventWhenParts | null {
  if (!when || when.precision === DatePrecision.Unknown || !when.value) return null;
  const match = valuePattern.exec(when.value.trim());
  if (!match) return null;
  const [, yearText, monthText, dayText, hourText, minuteText] = match;
  const shape = minuteText !== undefined ? 4 : dayText !== undefined ? 3 : monthText !== undefined ? 2 : 1;
  const limit = when.certainty === DateCertainty.Estimated ? Rank[DatePrecision.Month] : Rank[DatePrecision.Minute];
  const known = Math.min(shape, Rank[when.precision] ?? 0, limit);
  if (known < 1) return null;

  const year = Number(yearText);
  const month = Number(monthText) - 1;
  const day = Number(dayText);
  const hour = Number(hourText);
  const minute = Number(minuteText);
  if (known >= 2 && !(month >= 0 && month <= 11)) return null;
  if (known >= 3 && !(day >= 1 && day <= daysInMonth(year, month))) return null;
  if (known >= 4 && !(hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59)) return null;

  const precision = ByRank[known] as EventWhenParts['precision'];
  return {
    precision,
    year,
    ...(known >= 2 ? { month } : {}),
    ...(known >= 3 ? { day } : {}),
    ...(known >= 4 ? { hour, minute } : {}),
  };
}

/** Says whether `value` has exactly the shape `precision` asks for, such as `2026-03` for a month. */
export function isEventWhenValue(value: string, precision: DatePrecision): boolean {
  if (precision === DatePrecision.Unknown) return value.trim() === '';
  const parts = readEventWhen({ value, precision, certainty: DateCertainty.Announced });
  return parts !== null && parts.precision === precision && value.trim().length === shapeLength[precision];
}
const shapeLength: Record<Exclude<DatePrecision, typeof DatePrecision.Unknown>, number> = {
  [DatePrecision.Year]: 4,
  [DatePrecision.Month]: 7,
  [DatePrecision.Day]: 10,
  [DatePrecision.Minute]: 16,
};

/** Returns the calendar days a date covers, or null when it is unknown. */
export function eventWhenRange(when: EventWhen | null | undefined): EventWhenRange | null {
  const parts = readEventWhen(when);
  if (!parts) return null;
  const { year } = parts;
  if (parts.month === undefined) return { first: `${year}-01-01`, last: `${year}-12-31` };
  const month = `${year}-${pad(parts.month + 1)}`;
  if (parts.day === undefined) return { first: `${month}-01`, last: `${month}-${pad(daysInMonth(year, parts.month))}` };
  const day = `${month}-${pad(parts.day)}`;
  return { first: day, last: day };
}

/** Defines how a month's name is written. */
export const MonthNameForm = {
  /** Refers to the name written beside a day. */
  Short: 'short',
  /** Refers to the name alone, abbreviated where the language abbreviates. */
  Standalone: 'standalone',
  /** Refers to the full name a heading writes. */
  Long: 'long',
} as const;

export type MonthNameForm = (typeof MonthNameForm)[keyof typeof MonthNameForm];

/** Returns a month's name in `locale` from the kit's fixed tables, in the asked form. */
export function eventMonthName(month: number, locale: EventsLocale, form: MonthNameForm = MonthNameForm.Short): string {
  return monthNames[locale][form][month] ?? '';
}

function formatParts(parts: EventWhenParts, locale: EventsLocale, showYear = true): string {
  const names = monthNames[locale];
  if (parts.month === undefined) return String(parts.year);
  const year = showYear ? ` ${parts.year}` : '';
  if (parts.day === undefined) return `${names.standalone[parts.month]}${year}`;
  const day = `${parts.day} ${names.short[parts.month]}${year}`;
  return parts.hour === undefined ? day : `${day}, ${pad(parts.hour)}:${pad(parts.minute ?? 0)}`;
}

const expected = (text: string, locale: EventsLocale) => eventsText('expected', locale, { date: text });

/** Writes a date as precisely as it is known: `2026`, `Mar 2026`, `14 Mar 2026` or `14 Mar 2026, 19:00`. */
export function formatEventWhen(when: EventWhen | null | undefined, locale: EventsLocale): string {
  const parts = readEventWhen(when);
  if (!parts) return eventsText('dateNotAnnounced', locale);
  const text = formatParts(parts, locale);
  return when?.certainty === DateCertainty.Estimated ? expected(text, locale) : text;
}

function formatSpanParts(start: EventWhenParts, end: EventWhenParts, locale: EventsLocale, showYear: boolean): string {
  const names = monthNames[locale];
  const fullSpan = () => `${formatParts(start, locale, showYear)} – ${formatParts(end, locale, showYear)}`;
  if (start.precision !== end.precision) return fullSpan();
  const sameYear = start.year === end.year;
  const sameMonth = sameYear && start.month === end.month;
  const year = showYear ? ` ${start.year}` : '';
  switch (start.precision) {
    case DatePrecision.Year:
      return `${start.year}–${end.year}`;
    case DatePrecision.Month:
      return sameYear
        ? `${names.standalone[start.month ?? 0]} – ${names.standalone[end.month ?? 0]}${year}`
        : fullSpan();
    case DatePrecision.Day:
      if (sameMonth) return `${start.day}–${end.day} ${names.short[start.month ?? 0]}${year}`;
      if (sameYear)
        return `${start.day} ${names.short[start.month ?? 0]} – ${end.day} ${names.short[end.month ?? 0]}${year}`;
      return fullSpan();
    default:
      if (sameMonth && start.day === end.day)
        return `${formatParts({ ...start, precision: DatePrecision.Day, hour: undefined }, locale, showYear)}, ${pad(start.hour ?? 0)}:${pad(start.minute ?? 0)}–${pad(end.hour ?? 0)}:${pad(end.minute ?? 0)}`;
      return fullSpan();
  }
}

/** Holds the zones a start time is written for: the event's own (`facts.timeZone`) and the viewer's. */
export interface EventZoneOptions {
  /** The event's IANA zone; a start time in another offset than the viewer's adds the zone's short name. */
  readonly timeZone?: string | null;
  /** The viewer's IANA zone; the browser's by default. */
  readonly viewerZone?: string | null;
}

export interface EventDateFormatOptions extends EventZoneOptions {
  /** Hides the year when both endpoints fall in this year and their months are known. */
  readonly omitYearForRangesIn?: number;
}

/** Returns the browser's own IANA time zone; undefined where it names none. */
export function browserTimeZone(): string | undefined {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || undefined;
  } catch {
    return undefined;
  }
}

/** Counts the minutes a zone runs ahead of UTC at an instant; null for a zone the browser does not know. */
export function zoneOffsetMinutes(zone: string, instant: number): number | null {
  try {
    const fields = new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).formatToParts(new Date(instant));
    const field = (type: Intl.DateTimeFormatPartTypes) => Number(fields.find((item) => item.type === type)?.value);
    const wall = Date.UTC(
      field('year'),
      field('month') - 1,
      field('day'),
      field('hour'),
      field('minute'),
      field('second'),
    );
    const offset = Math.round((wall - Math.floor(instant / 1000) * 1000) / 60_000);
    return Number.isFinite(offset) ? offset : null;
  } catch {
    return null;
  }
}

/** Returns the UTC instant of a local date and time in a zone; null for a zone the browser does not know. */
export function zonedInstant(parts: EventWhenParts, zone: string): number | null {
  const wall = Date.UTC(parts.year, parts.month ?? 0, parts.day ?? 1, parts.hour ?? 0, parts.minute ?? 0);
  const first = zoneOffsetMinutes(zone, wall);
  if (first === null) return null;
  const second = zoneOffsetMinutes(zone, wall - first * 60_000);
  return second === null ? null : wall - second * 60_000;
}

/** Names a start time's zone (`GMT+5`) when it runs at another offset than the viewer's, else null. */
export function startZoneName(
  starts: EventWhen | null | undefined,
  locale: EventsLocale,
  options: EventZoneOptions = {},
): string | null {
  const parts = readEventWhen(starts);
  const zone = options.timeZone?.trim();
  if (!parts || parts.precision !== DatePrecision.Minute || !zone) return null;
  const instant = zonedInstant(parts, zone);
  if (instant === null) return null;
  const viewer = options.viewerZone === undefined ? browserTimeZone() : options.viewerZone;
  if (viewer && zoneOffsetMinutes(viewer, instant) === zoneOffsetMinutes(zone, instant)) return null;
  try {
    return (
      new Intl.DateTimeFormat(locale, { timeZone: zone, timeZoneName: 'short' })
        .formatToParts(new Date(instant))
        .find((part) => part.type === 'timeZoneName')?.value ?? null
    );
  } catch {
    return null;
  }
}

const whenKey = (parts: EventWhenParts) =>
  `${parts.year}-${pad((parts.month ?? -1) + 1)}-${pad(parts.day ?? 0)}T${pad(parts.hour ?? 0)}:${pad(parts.minute ?? 0)}`;

/** Writes an event's span, each end as precisely as it is known, such as `28 Oct – 2 Nov 2026`. */
export function formatEventSpan(
  starts: EventWhen | null | undefined,
  ends: EventWhen | null | undefined,
  locale: EventsLocale,
  options: EventDateFormatOptions = {},
): string {
  const start = readEventWhen(starts);
  if (!start) return eventsText('datesNotAnnounced', locale);
  const end = readEventWhen(ends);
  const startRange = eventWhenRange(starts);
  const endRange = eventWhenRange(ends);
  const validEnd = end && startRange && endRange && endRange.last >= startRange.first ? end : null;
  const usable = validEnd !== null && !(validEnd.precision === start.precision && whenKey(validEnd) === whenKey(start));
  const showYear =
    start.month === undefined ||
    validEnd?.month === undefined ||
    start.year !== options.omitYearForRangesIn ||
    validEnd.year !== options.omitYearForRangesIn;
  const spanned = usable ? formatSpanParts(start, validEnd, locale, showYear) : formatParts(start, locale, showYear);
  const zone = startZoneName(starts, locale, options);
  const text = zone ? `${spanned} ${zone}` : spanned;
  const estimated =
    starts?.certainty === DateCertainty.Estimated || (usable && ends?.certainty === DateCertainty.Estimated);
  return estimated ? expected(text, locale) : text;
}

/** Writes an event's dates from its facts, the start time's zone named only when it is not the viewer's offset. */
export function formatEventDates(
  event: Pick<EventModel, 'facts'>,
  locale: EventsLocale,
  options: Pick<EventDateFormatOptions, 'viewerZone' | 'omitYearForRangesIn'> = {},
): string {
  return formatEventSpan(event.facts.starts, event.facts.ends, locale, {
    timeZone: event.facts.timeZone ?? null,
    ...options,
  });
}

/** Orders two dates by the first day each covers, then the last; an unknown date sorts last. */
export function compareEventWhen(a: EventWhen | null | undefined, b: EventWhen | null | undefined): number {
  const left = eventWhenRange(a);
  const right = eventWhenRange(b);
  if (!left || !right) return left ? -1 : right ? 1 : 0;
  if (left.first !== right.first) return left.first < right.first ? -1 : 1;
  if (left.last !== right.last) return left.last < right.last ? -1 : 1;
  const leftTime = readEventWhen(a)?.hour ?? -1;
  const rightTime = readEventWhen(b)?.hour ?? -1;
  return leftTime - rightTime;
}

/** Sorts events by when they start; undated events close the list, in their original order. */
export function sortEventsByDate<T extends Pick<EventModel, 'facts'>>(events: ReadonlyArray<T>): Array<T> {
  return events
    .map((event, index) => ({ event, index }))
    .sort((a, b) => compareEventWhen(a.event.facts.starts, b.event.facts.starts) || a.index - b.index)
    .map(({ event }) => event);
}

/** Holds the events in one month (`YYYY-MM`), one year with no month (`YYYY`), or with no date. */
export interface EventMonthGroup<T> {
  readonly key: string;
  readonly events: ReadonlyArray<T>;
}

/** Names the group of events with no date. */
export const undatedGroupKey = 'undated';

/** Groups events by start month, oldest first; a year-only one closes its year, undated ones close the list. */
export function groupEventsByMonth<T extends Pick<EventModel, 'facts'>>(
  events: ReadonlyArray<T>,
): Array<EventMonthGroup<T>> {
  const groups = groupByDateKey(sortEventsByDate(events), (event) => {
    const parts = readEventWhen(event.facts.starts);
    return !parts
      ? undatedGroupKey
      : parts.month === undefined
        ? String(parts.year)
        : `${parts.year}-${pad(parts.month + 1)}`;
  });
  const order = (key: string) => (key === undatedGroupKey ? '9999-99' : key.length === 4 ? `${key}-13` : key);
  return groups.sort((a, b) => order(a.key).localeCompare(order(b.key)));
}

/** Groups the Date added results by local month, newest first, in list order within each month. */
export function groupEventsByAddedMonth<T extends Pick<EventModel, 'publishedAtUtc'>>(
  events: ReadonlyArray<T>,
): Array<EventMonthGroup<T>> {
  return groupByInstantMonth(events, (event) => (event.publishedAtUtc ? new Date(event.publishedAtUtc) : null));
}

/** Groups the Date harvested results by local month, keeping list order within each month. */
export function groupEventsByHarvestedMonth<T extends Pick<EventModel, 'sources'>>(
  events: ReadonlyArray<T>,
): Array<EventMonthGroup<T>> {
  return groupByInstantMonth(events, eventHarvestedAt);
}

function groupByInstantMonth<T>(
  events: ReadonlyArray<T>,
  dateOf: (event: T) => Date | null,
): Array<EventMonthGroup<T>> {
  const groups = groupByDateKey(events, (event) => {
    const date = dateOf(event);
    return date && Number.isFinite(date.getTime()) ? localIsoDate(date).slice(0, 7) : undatedGroupKey;
  });
  const order = (key: string) => (key === undatedGroupKey ? '' : key);
  return groups.sort((a, b) => order(b.key).localeCompare(order(a.key)));
}

function groupByDateKey<T>(events: ReadonlyArray<T>, keyOf: (event: T) => string): Array<EventMonthGroup<T>> {
  const groups = new Map<string, Array<T>>();
  for (const event of events) {
    const key = keyOf(event);
    const group = groups.get(key);
    if (group) group.push(event);
    else groups.set(key, [event]);
  }
  return Array.from(groups, ([key, items]) => ({ key, events: items }));
}

/** Writes a group heading: `October 2026`, `2026, month not announced` or `Date not announced`. */
export function eventGroupHeading(key: string, locale: EventsLocale): string {
  if (key === undatedGroupKey) return eventsText('dateNotAnnounced', locale);
  if (key.length === 4) return eventsText('yearOnly', locale, { year: key });
  const month = Number(key.slice(5, 7)) - 1;
  return `${monthNames[locale].long[month] ?? key} ${key.slice(0, 4)}`;
}

/** Returns the browser's own calendar day as `YYYY-MM-DD`, so "today" matches the person's wall clock. */
export function localIsoDate(now: Date = new Date()): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

const utcDay = (date: string) =>
  Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10)));

/** Counts whole calendar days from `today` to `date` (both `YYYY-MM-DD`); negative once the date has passed. */
export function daysUntil(date: string, today: string): number {
  return Math.round((utcDay(date) - utcDay(today)) / 86_400_000);
}

/** Defines how close a deadline is. */
export const DeadlineTone = {
  /** Refers to a deadline within two weeks. */
  Urgent: 'urgent',
  /** Refers to a deadline further away. */
  Upcoming: 'upcoming',
  /** Refers to a deadline gone by, kept on record. */
  Passed: 'passed',
} as const;

export type DeadlineTone = (typeof DeadlineTone)[keyof typeof DeadlineTone];

/** Returns how close a deadline `days` ahead is: urgent within two weeks. */
export function deadlineTone(days: number): DeadlineTone {
  if (days < 0) return DeadlineTone.Passed;
  return days <= 14 ? DeadlineTone.Urgent : DeadlineTone.Upcoming;
}

/** Writes `Deadline today`, `1 day left`, `{count} days left` or `Deadline passed`. */
export function daysLeftLabel(days: number, locale: EventsLocale): string {
  if (days < 0) return eventsText('deadlinePassed', locale);
  if (days === 0) return eventsText('deadlineToday', locale);
  return days === 1 ? eventsText('oneDayLeft', locale) : eventsText('daysLeft', locale, { count: days });
}

/** Counts the days to a deadline known to its day; null for a deadline known only to its month or year. */
export function deadlineDaysLeft(deadline: Pick<EventDeadline, 'at'>, today: string): number | null {
  const parts = readEventWhen(deadline.at);
  const range = eventWhenRange(deadline.at);
  return parts && range && parts.day !== undefined ? daysUntil(range.first, today) : null;
}

/** Returns the nearest deadline whose days have not all passed, or null. */
export function nextDeadline<T extends Pick<EventDeadline, 'at'>>(
  deadlines: ReadonlyArray<T> | undefined,
  today: string,
): T | null {
  const open = (deadlines ?? []).filter((deadline) => {
    const range = eventWhenRange(deadline.at);
    return range !== null && range.last >= today;
  });
  return open.sort((a, b) => compareEventWhen(a.at, b.at))[0] ?? null;
}

/** Says whether an event is over by `today`: its end (or its start) covers no day from `today` on. */
export function isEventPast(event: Pick<EventModel, 'facts'>, today: string): boolean {
  const range = eventWhenRange(event.facts.ends) ?? eventWhenRange(event.facts.starts);
  return range !== null && range.last < today;
}

/** Writes a UTC timestamp in the browser's time zone with the kit's month names: `12 Oct 2026, 14:05`. */
export function formatTimestamp(value: string | null | undefined, locale: EventsLocale): string {
  if (!value) return eventsText('never', locale);
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return `${date.getDate()} ${monthNames[locale].short[date.getMonth()]} ${date.getFullYear()}, ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
