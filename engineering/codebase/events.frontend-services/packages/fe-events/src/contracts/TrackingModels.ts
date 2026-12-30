import type { JsonValue, LocalizedText } from './Common';
import type { DeadlineKind, EventDeadline, EventStatus } from './EventFacts';
import type { EventModel } from './EventModel';

/** Defines how much a tracked event matters; mirrors `TrackingPriority`. */
export const TrackingPriority = {
  /** Refers to the events that matter most. */
  High: 'high',
  /** Refers to the usual priority. */
  Normal: 'normal',
  /** Refers to the events that matter least. */
  Low: 'low',
} as const;

export type TrackingPriority = (typeof TrackingPriority)[keyof typeof TrackingPriority];

/** Defines how a tracking list is ordered; mirrors `TrackingSort`. */
export const TrackingSort = {
  /** Refers to start date ascending, unknown dates last. */
  Starts: 'starts',
  /** Refers to newest published first. */
  Added: 'added',
  /** Refers to nearest open deadline first, none last. */
  Deadline: 'deadline',
  /** Refers to newest harvest first, events never harvested last. */
  Harvested: 'harvested',
} as const;

export type TrackingSort = (typeof TrackingSort)[keyof typeof TrackingSort];

/** Mirrors `TrackingReference`: a product entity the tracking points at, by opaque type and id. */
export interface TrackingReference {
  readonly type: string;
  readonly id: string;
}

/** Mirrors `TrackingModel`: one organization's private record about one event. */
export interface TrackingModel {
  readonly id: string;
  readonly eventId: string;
  readonly stage: string;
  readonly priority: TrackingPriority;
  readonly assignee?: string | null;
  readonly notes?: string;
  readonly fields?: JsonValue;
  readonly references?: ReadonlyArray<TrackingReference>;
  readonly revision: number;
  readonly createdAtUtc: string;
  readonly updatedAtUtc: string;
}

/** Mirrors `TrackedEventModel`: an event with the caller's organization's tracking, when it has any. */
export interface TrackedEventModel {
  readonly event: EventModel;
  readonly tracking?: TrackingModel | null;
}

/** Mirrors `TrackingPage`. */
export interface TrackingPage {
  readonly items: ReadonlyArray<TrackedEventModel>;
  readonly nextCursor?: string | null;
}

/** Mirrors `TrackingQuery`; dates are `YYYY-MM-DD`, and a list filter matches an event in any of its values. */
export interface TrackingQuery {
  readonly trackedOnly?: boolean;
  readonly stage?: string;
  /** Stages to list, with `stage`. */
  readonly stages?: ReadonlyArray<string>;
  /** Stages to leave out; never one `stages` names. */
  readonly excludeStages?: ReadonlyArray<string>;
  readonly priority?: TrackingPriority;
  readonly from?: string;
  readonly to?: string;
  readonly kind?: string;
  /** Kinds to list, with `kind`; at most 50. */
  readonly kinds?: ReadonlyArray<string>;
  /** The city to list, matched without case. */
  readonly city?: string;
  /** Cities to list, with `city`, matched without case; at most 50. */
  readonly cities?: ReadonlyArray<string>;
  /** The event status to list. */
  readonly status?: EventStatus;
  /** Source names to list, without case; `EventsConstants.curatedSource` for events no intake source reported. */
  readonly sources?: ReadonlyArray<string>;
  /** Lists events published at or after this instant (`2026-11-10T09:00:00Z`). */
  readonly publishedSince?: string;
  readonly country?: string;
  /** ISO-2 countries to list, with `country`. */
  readonly countries?: ReadonlyArray<string>;
  /** ISO-2 countries to leave out. */
  readonly excludeCountries?: ReadonlyArray<string>;
  /** Whether an event with no country matches a country filter; false by default. */
  readonly includeUnknownCountry?: boolean;
  readonly text?: string;
  readonly deadlineBefore?: string;
  readonly includeUndated?: boolean;
  /** The list's order; `starts` when absent. */
  readonly sort?: TrackingSort;
  /** The cursor a page returned; it holds for the sort it came from, and another sort answers a validation failure. */
  readonly cursor?: string;
  readonly limit?: number;
}

/** Mirrors `TrackingSpec`; the stage defaults to the workflow's default stage. */
export interface TrackingSpec {
  readonly stage?: string | null;
  readonly priority?: TrackingPriority;
  readonly assignee?: string | null;
  readonly notes?: string;
  readonly fields?: JsonValue;
  readonly references?: ReadonlyArray<TrackingReference>;
  readonly expectedRevision?: number | null;
}

/** Mirrors `TrackingHistoryEntryModel`: one stage change. */
export interface TrackingHistoryEntryModel {
  readonly fromStage?: string | null;
  readonly toStage: string;
  readonly actorIssuer?: string | null;
  readonly actorSubject?: string | null;
  readonly atUtc: string;
}

/** Mirrors `UpcomingDeadlineModel`. */
export interface UpcomingDeadlineModel {
  readonly eventId: string;
  readonly title: LocalizedText;
  readonly deadline: EventDeadline;
  /** The tracking's stage; the workflow's default stage for an untracked event. */
  readonly stage: string;
  /** Whether the organization tracks the event; absent (tracked) from a service before untracked deadlines. */
  readonly tracked?: boolean;
}

/** Mirrors `TrackingSummaryModel`: counts per stage, the untracked events and the nearest open deadlines. */
export interface TrackingSummaryModel {
  readonly byStage: Readonly<Record<string, number>>;
  /** Published events the organization does not track; absent from a service before E21. */
  readonly untracked?: number;
  readonly upcomingDeadlines: ReadonlyArray<UpcomingDeadlineModel>;
}

/** Mirrors `TrackingSummaryQuery`: the day deadlines count from (`YYYY-MM-DD`) and the deadline kinds to list. */
export interface TrackingSummaryQuery {
  readonly today: string;
  /** Every kind when absent or empty. */
  readonly deadlineKinds?: ReadonlyArray<DeadlineKind>;
}

/** Mirrors `TrackingFacetCount`: how many events one facet value matches; `value` is what the filter takes back. */
export interface TrackingFacetCount {
  readonly value: string;
  readonly count: number;
  readonly label?: string | null;
  readonly channels?: ReadonlyArray<TrackingSourceChannelCount> | null;
}

/** A source's independently selectable platform. */
export interface TrackingSourceChannelCount {
  readonly value: string;
  readonly platform: string;
  readonly count: number;
}

/** Mirrors `TrackingDeadlineFacet`: the events with an open deadline starting on or before `before` (`YYYY-MM-DD`). */
export interface TrackingDeadlineFacet {
  /** The query's `deadlineBefore`, else 30 days after today (UTC). */
  readonly before: string;
  readonly count: number;
}

/** Mirrors `TrackingFacetsModel`: the counts behind a tracking list's filter chips for one query. */
export interface TrackingFacetsModel {
  readonly total: number;
  /** ISO-2 country counts, most first; events with no country count nowhere. */
  readonly countries: ReadonlyArray<TrackingFacetCount>;
  /** Lowercase city counts, most first. */
  readonly cities: ReadonlyArray<TrackingFacetCount>;
  /** The catalog's kinds in its order, zeros included, then any other kind found. */
  readonly kinds: ReadonlyArray<TrackingFacetCount>;
  /** The workflow's stages in order, zeros included; an untracked event counts under the default stage. */
  readonly stages: ReadonlyArray<TrackingFacetCount>;
  /** `high`, `normal` and `low`, zeros included; tracked events only. */
  readonly priorities: ReadonlyArray<TrackingFacetCount>;
  /** Lowercase source-name counts with their labels, most first, plus `curated`. */
  readonly sources: ReadonlyArray<TrackingFacetCount>;
  readonly openDeadline: TrackingDeadlineFacet;
}
