import type { EventFacts, EventStatus } from './EventFacts';

/** Defines where an event stands in review; mirrors `EventReviewState`. */
export const EventReviewState = {
  /** Refers to an event awaiting review. */
  Candidate: 'candidate',
  /** Refers to an event consumers see. */
  Published: 'published',
  /** Refers to an event a reviewer refused. */
  Rejected: 'rejected',
  /** Refers to an event taken off the catalog. */
  Archived: 'archived',
} as const;

export type EventReviewState = (typeof EventReviewState)[keyof typeof EventReviewState];

/** Defines how an event reached the catalog; mirrors `EventSourceKind`. */
export const EventSourceKind = {
  /** Refers to a record SCFD delivered. */
  Scfd: 'scfd',
  /** Refers to a row of an imported bundle. */
  Import: 'import',
  /** Refers to an entry a person wrote. */
  Manual: 'manual',
} as const;

export type EventSourceKind = (typeof EventSourceKind)[keyof typeof EventSourceKind];

/** Defines where a source's listing stands, as last reported; mirrors `EventSourceState`. */
export const EventSourceState = {
  /** Refers to a listing the source still shows. */
  Live: 'live',
  /** Refers to a listing that may be gone. */
  Suspect: 'suspect',
  /** Refers to a listing the source removed. */
  Gone: 'gone',
  /** Refers to a listing that no longer matches the event. */
  Unmatched: 'unmatched',
} as const;

export type EventSourceState = (typeof EventSourceState)[keyof typeof EventSourceState];

/** Mirrors `EventSourceModel`: one source identity that reported an event. */
export interface EventSourceModel {
  readonly kind: EventSourceKind;
  readonly id: string;
  readonly url?: string | null;
  /** The source's name as people know it, such as `Afisha`; none for an import or a curator's entry. */
  readonly name?: string | null;
  /** Where the source's listing stands; none when the source reports no state. */
  readonly state?: EventSourceState | null;
  /** When the source posted the listing (UTC); none when it does not say. */
  readonly postedAtUtc?: string | null;
  /** The earliest capture time reported by Harvest (UTC), when known. */
  readonly harvestedAtUtc?: string | null;
  /** The rule that joined this source to another's event, such as `rule:title-date-city`; else none. */
  readonly matchedBy?: string | null;
  readonly firstSeenAtUtc: string;
  readonly lastSeenAtUtc: string;
}

/** Mirrors `EventModel`: a catalog's event, as reviewed. */
export interface EventModel {
  readonly id: string;
  readonly catalog: string;
  readonly facts: EventFacts;
  readonly review: EventReviewState;
  readonly mergedInto?: string | null;
  readonly sources?: ReadonlyArray<EventSourceModel>;
  readonly pendingChanges?: number;
  readonly revision: number;
  readonly createdAtUtc: string;
  readonly updatedAtUtc: string;
  readonly publishedAtUtc?: string | null;
  /** Who decided the review: `person:{subject}` or `classifier:{name}`. */
  readonly reviewedBy?: string | null;
  /** Why: a filter that passed it, or the reason a classifier held it. */
  readonly reviewReason?: string | null;
  readonly reviewedAtUtc?: string | null;
}

/** Mirrors `EventPage`. */
export interface EventPage {
  readonly items: ReadonlyArray<EventModel>;
  readonly nextCursor?: string | null;
}

/** Mirrors `EventSpec`: the facts a curator writes or a member proposes. */
export interface EventSpec {
  readonly facts: EventFacts;
  readonly expectedRevision?: number | null;
}

/** Mirrors `EventQuery`; dates are `YYYY-MM-DD`, a month value covers its whole month. */
export interface EventQuery {
  readonly from?: string;
  readonly to?: string;
  readonly kind?: string;
  readonly country?: string;
  readonly city?: string;
  readonly text?: string;
  readonly status?: EventStatus;
  readonly review?: EventReviewState;
  readonly deadlineBefore?: string;
  readonly includeUndated?: boolean;
  readonly cursor?: string;
  readonly limit?: number;
}
