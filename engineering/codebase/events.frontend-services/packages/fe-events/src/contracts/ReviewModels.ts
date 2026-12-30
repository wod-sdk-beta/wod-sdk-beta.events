import type { JsonValue } from './Common';
import type { EventFacts } from './EventFacts';
import type { EventModel, EventSourceKind } from './EventModel';

/** Defines what intake did with an observation; mirrors `ObservationState`. */
export const ObservationState = {
  /** Refers to an observation written into its event. */
  Applied: 'applied',
  /** Refers to a change waiting for a reviewer. */
  Pending: 'pending',
  /** Refers to a change a newer one replaced. */
  Superseded: 'superseded',
  /** Refers to a malformed record kept and never applied. */
  Quarantined: 'quarantined',
  /** Refers to an observation kept as evidence. */
  Recorded: 'recorded',
  /** Refers to a change a reviewer accepted. */
  Accepted: 'accepted',
  /** Refers to a change a reviewer dismissed. */
  Dismissed: 'dismissed',
  /** Refers to an observation intake left aside. */
  Ignored: 'ignored',
} as const;

export type ObservationState = (typeof ObservationState)[keyof typeof ObservationState];

/** Mirrors `ObservationLinkModel`: one source link behind an observation — where it was read and what was captured. */
export interface ObservationLinkModel {
  readonly url?: string | null;
  readonly sourceId?: string | null;
  readonly captureId?: string | null;
  readonly capturedAtUtc?: string | null;
  readonly sourceFields?: JsonValue;
}

/** Mirrors `ObservationModel`: one record a source delivered, with its evidence and what intake did with it. */
export interface ObservationModel {
  readonly id: string;
  readonly catalog: string;
  readonly sourceKind: EventSourceKind;
  readonly sourceInstance?: string | null;
  readonly subscriptionId?: string | null;
  readonly pipelineId?: string | null;
  readonly deliveryEventId?: string | null;
  readonly itemId?: string | null;
  readonly type: string;
  readonly reason?: string | null;
  readonly postId?: string | null;
  readonly revision?: number | null;
  readonly observedAtUtc: string;
  readonly receivedAtUtc: string;
  readonly mappingVersion?: string | null;
  readonly links?: ReadonlyArray<ObservationLinkModel>;
  readonly state: ObservationState;
  readonly quarantineReason?: string | null;
  readonly eventId?: string | null;
  readonly proposed?: EventFacts | null;
  readonly payload?: JsonValue;
}

/** Mirrors `ObservationPage`. */
export interface ObservationPage {
  readonly items: ReadonlyArray<ObservationModel>;
  readonly nextCursor?: string | null;
}

/** Mirrors `ObservationQuery`. */
export interface ObservationQuery {
  readonly state?: ObservationState;
  readonly eventId?: string;
  readonly cursor?: string;
  readonly limit?: number;
}

/** Mirrors `ReviewItemModel`: a candidate with its evidence, or a published event with pending source changes. */
export interface ReviewItemModel {
  readonly event: EventModel;
  readonly observations?: ReadonlyArray<ObservationModel>;
}

/** Mirrors `ReviewPage`. */
export interface ReviewPage {
  readonly items: ReadonlyArray<ReviewItemModel>;
  readonly nextCursor?: string | null;
}

/** Mirrors `ReviewQuery`. */
export interface ReviewQuery {
  readonly cursor?: string;
  readonly limit?: number;
}

/** Mirrors `ReviewDecision`: accepting or applying, with the reviewer's edits when `facts` is given. */
export interface ReviewDecision {
  readonly expectedRevision: number;
  readonly facts?: EventFacts | null;
}

/** Mirrors `SourceSplitDecision`: the source that leaves an event for a candidate of its own, and the revision read. */
export interface SourceSplitDecision {
  readonly kind: EventSourceKind;
  readonly sourceId: string;
  readonly expectedRevision: number;
}

/** Mirrors `MergeDecision`: merging a candidate into an existing event. */
export interface MergeDecision {
  readonly intoId: string;
  readonly expectedRevision: number;
  readonly intoExpectedRevision: number;
}
