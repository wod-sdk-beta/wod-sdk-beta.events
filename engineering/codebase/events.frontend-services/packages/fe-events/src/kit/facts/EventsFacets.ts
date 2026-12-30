import type { TrackingFacetCount } from '../../contracts/TrackingModels';

/** Defines how a facet takes its value: one, several, or on-off. */
export const EventsFacetKind = {
  /** Refers to at most one chosen value; choosing the chosen one again clears it. */
  Single: 'single',
  /** Refers to any number of chosen values. */
  Multi: 'multi',
  /** Refers to one on-or-off value, `true` when on and no key when off; it has no options. */
  Toggle: 'toggle',
} as const;
export type EventsFacetKind = (typeof EventsFacetKind)[keyof typeof EventsFacetKind];

/** Defines the facets the filter state offers, each by its key in the selection. */
export const EventsFacetKey = {
  /** Refers to the consumer's regions. */
  Scope: 'scope',
  /** Refers to the event's kind. */
  Kind: 'kind',
  /** Refers to the tracking's stage. */
  Stage: 'stage',
  /** Refers to the switch that shows the hidden stages. */
  Hidden: 'hidden',
  /** Refers to the event's city. */
  City: 'city',
  /** Refers to the event's source. */
  Source: 'source',
  /** Refers to the event's country. */
  Country: 'country',
  /** Refers to the high-priority switch. */
  Priority: 'priority',
  /** Refers to the switch for events with a deadline soon. */
  Deadline: 'deadline',
  /** Refers to the date preset. */
  When: 'when',
} as const;

export type EventsFacetKey = (typeof EventsFacetKey)[keyof typeof EventsFacetKey];

/** Defines where a bar offers a facet. */
export const EventsFacetPlacement = {
  /** Refers to a row of chips beside the search, one click from every value. */
  Inline: 'inline',
  /** Refers to a picker or switch row behind the bar's "Filters" button, its chosen values shown as removable chips. */
  Popover: 'popover',
} as const;
export type EventsFacetPlacement = (typeof EventsFacetPlacement)[keyof typeof EventsFacetPlacement];

/** Defines one choice of a facet. */
export interface EventsFacetOption {
  /** The value stored in the selection. */
  readonly value: string;
  /** The text on the chip, in the picker and on the removable chip. */
  readonly label: string;
  /** How many rows this value would match; absent without the server's counts (outside `tracking`, or not read yet). */
  readonly count?: number;
  /** Independently selectable channels of a source choice. */
  readonly sourceChannels?: NonNullable<TrackingFacetCount['channels']>;
}

/** Defines what every facet carries, whatever its kind. */
interface EventsFacetBase {
  /** The facet's key in the selection. */
  readonly key: EventsFacetKey;
  /** The facet's name: the group's accessible name, the picker's heading and the prefix of its chips. */
  readonly label: string;
  /** Whether the facet sits in the bar or behind its "Filters" button. */
  readonly placement: EventsFacetPlacement;
}

/** Defines a facet that offers choices: a named dimension rows are filtered by, with the values the reader sees. */
export interface EventsChoiceFacet extends EventsFacetBase {
  /** Whether the facet takes one value or several. */
  readonly kind: Exclude<EventsFacetKind, typeof EventsFacetKind.Toggle>;
  /** The choices, in display order. */
  readonly options: ReadonlyArray<EventsFacetOption>;
}

/** Defines a facet with one on-or-off value ("High priority", "Show skipped") and no options. */
export interface EventsToggleFacet extends EventsFacetBase {
  /** Marks the facet as an on-off switch; its selection value is `true` while on, and the key is absent while off. */
  readonly kind: typeof EventsFacetKind.Toggle;
  /** How many rows turning the toggle on would match; absent without the server's counts. */
  readonly count?: number;
}

/** Defines one facet: a choice facet (`single`, `multi`) or a `toggle`, told apart by `kind`. */
export type EventsFacet = EventsChoiceFacet | EventsToggleFacet;

/** The picks by facet key: a string (`single`), an array (`multi`) or `true` (`toggle`); absent when none. */
export type EventsFilterSelection = Readonly<
  Record<string, string | ReadonlyArray<string> | boolean | null | undefined>
>;
