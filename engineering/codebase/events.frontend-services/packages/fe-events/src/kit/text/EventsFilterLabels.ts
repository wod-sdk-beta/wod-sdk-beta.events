import { eventsText } from './EventsMessages';
import { EventsLocale } from './EventsLocale';

/** Holds the strings a page's own filter bar needs, in the words the events feed uses. */
export interface EventsFilterLabels {
  readonly searchLabel: string;
  readonly searchPlaceholder: string;
  readonly filtersLabel: string;
  readonly clearAllLabel: string;
  readonly anyLabel: string;
  readonly selectedLabel: string;
  readonly removeLabel: string;
  readonly removeToggleLabel: string;
  readonly matchLabel: string;
}

/** Writes the filter bar's strings in `locale`; their `{…}` placeholders stay for the bar to fill. */
export function eventsFilterLabels(locale: EventsLocale = EventsLocale.En): EventsFilterLabels {
  return {
    searchLabel: eventsText('searchEvents', locale),
    searchPlaceholder: eventsText('searchPlaceholder', locale),
    filtersLabel: eventsText('filters', locale),
    clearAllLabel: eventsText('clearAll', locale),
    anyLabel: eventsText('anyValue', locale),
    selectedLabel: eventsText('selectedCount', locale, { count: '{count}' }),
    removeLabel: eventsText('removeFilter', locale, { facet: '{facet}', value: '{value}' }),
    removeToggleLabel: eventsText('removeToggleFilter', locale, { facet: '{facet}' }),
    matchLabel: eventsText('matchOf', locale, { matched: '{matched}', total: '{total}' }),
  };
}
