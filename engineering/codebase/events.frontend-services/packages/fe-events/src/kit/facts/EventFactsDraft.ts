import { UrlExtensions } from '@wod-sdk-beta/fe/foundation/dom';
import {
  DateCertainty,
  DatePrecision,
  DeadlineKind,
  EventsConstants,
  EventStatus,
  type EventFacts,
  type EventWhen,
} from '../../contracts';
import { isEventWhenValue } from '../dates/EventDates';
import { EventsLocale } from '../text/EventsLocale';
import type { EventsMessageKey } from '../text/EventsMessages';

/** Holds the facts a form edits as plain strings; every other fact passes through from the base unchanged. */
export interface EventFactsDraft {
  title: string;
  /** The locale the title is written under: the one it was read from, `und` for a new event. */
  titleLocale: string;
  kind: string;
  status: EventStatus;
  starts: EventWhen;
  ends: EventWhen;
  venue: string;
  city: string;
  country: string;
  organizer: string;
  website: string;
  /** The application deadline's day, `YYYY-MM-DD`; empty for none. */
  applicationDeadline: string;
  /** Where the event was found: a link that stands in for the website when it has none. */
  foundAt: string;
}

const unknownWhen: EventWhen = {
  value: null,
  precision: DatePrecision.Unknown,
  certainty: DateCertainty.Announced,
};

function titleLocaleOf(facts: EventFacts | undefined, locale: EventsLocale): string {
  const keys = Object.keys(facts?.title ?? {});
  const preferred = [locale, EventsConstants.unknownLocale, EventsLocale.En];
  return preferred.find((key) => keys.includes(key)) ?? keys[0] ?? EventsConstants.unknownLocale;
}

/** Finds the first application deadline's index in `facts`. */
const applicationIndex = (facts: EventFacts | undefined) =>
  (facts?.deadlines ?? []).findIndex((deadline) => deadline.kind === DeadlineKind.Application);

/** Starts a draft from `facts`, or an empty one with the title in the unknown language. */
export function eventFactsDraft(facts: EventFacts | undefined, locale: EventsLocale): EventFactsDraft {
  const titleLocale = titleLocaleOf(facts, locale);
  const application = facts?.deadlines?.[applicationIndex(facts)];
  return {
    title: facts?.title[titleLocale] ?? '',
    titleLocale,
    kind: facts?.kind ?? '',
    status: facts?.status ?? EventStatus.Scheduled,
    starts: facts?.starts ?? unknownWhen,
    ends: facts?.ends ?? unknownWhen,
    venue: facts?.place?.venue ?? '',
    city: facts?.place?.city ?? '',
    country: facts?.place?.country ?? '',
    organizer: facts?.organizer?.name ?? '',
    website: facts?.website ?? '',
    applicationDeadline: application?.at.precision === DatePrecision.Day ? (application.at.value ?? '') : '',
    foundAt: '',
  };
}

const text = (value: string) => value.trim() || null;
const when = (value: EventWhen): EventWhen =>
  value.precision === DatePrecision.Unknown
    ? { value: null, precision: DatePrecision.Unknown, certainty: value.certainty }
    : { ...value, value: value.value?.trim() ?? null };

/** Checks a draft against the contract's rules; returns the facts to send over `base`, or the problems found. */
export function validateEventFactsDraft(
  draft: EventFactsDraft,
  base?: EventFacts,
): { readonly facts: EventFacts | null; readonly problems: ReadonlyArray<EventsMessageKey> } {
  const problems = new Set<EventsMessageKey>();
  const title = draft.title.trim();
  const country = draft.country.trim().toUpperCase();
  const website = draft.website.trim();
  const foundAt = (draft.foundAt ?? '').trim();
  const deadlineDay = (draft.applicationDeadline ?? '').trim();
  if (!title || title.length > EventsConstants.maxTitleLength) problems.add('titleRequired');
  if (deadlineDay && !isEventWhenValue(deadlineDay, DatePrecision.Day)) problems.add('dateShape');
  if (foundAt && (!UrlExtensions.safeWeb(foundAt) || foundAt.length > EventsConstants.maxUrlLength))
    problems.add('urlShape');
  for (const value of [draft.starts, draft.ends]) {
    if (value.precision !== DatePrecision.Unknown && !isEventWhenValue(value.value ?? '', value.precision))
      problems.add('dateShape');
  }
  if (website && (!UrlExtensions.safeWeb(website) || website.length > EventsConstants.maxUrlLength))
    problems.add('urlShape');
  if (problems.size) return { facts: null, problems: [...problems] };

  const place = { ...(base?.place ?? {}), venue: text(draft.venue), city: text(draft.city), country: country || null };
  const hasPlace = Object.values(place).some((value) => value !== null && value !== undefined && value !== '');
  const organizer = text(draft.organizer);
  // The application deadline replaces the first one at day precision, or is added; clearing it removes that one only.
  const deadlines = [...(base?.deadlines ?? [])];
  const index = applicationIndex(base);
  const current = index >= 0 ? deadlines[index] : undefined;
  if (deadlineDay) {
    const at: EventWhen = { value: deadlineDay, precision: DatePrecision.Day, certainty: DateCertainty.Announced };
    if (current) deadlines[index] = { ...current, at };
    else deadlines.push({ kind: DeadlineKind.Application, at });
  } else if (current?.at.precision === DatePrecision.Day) deadlines.splice(index, 1);
  return {
    problems: [],
    facts: {
      ...(base ?? {}),
      title: { ...(base?.title ?? {}), [draft.titleLocale || EventsConstants.unknownLocale]: title },
      kind: text(draft.kind) ?? base?.kind ?? 'other',
      status: draft.status,
      starts: when(draft.starts),
      ends: draft.ends.precision === DatePrecision.Unknown ? null : when(draft.ends),
      place: hasPlace ? place : null,
      organizer: organizer ? { ...(base?.organizer ?? {}), name: organizer } : null,
      website: website || foundAt || null,
      ...(deadlines.length || base?.deadlines ? { deadlines } : {}),
    },
  };
}
