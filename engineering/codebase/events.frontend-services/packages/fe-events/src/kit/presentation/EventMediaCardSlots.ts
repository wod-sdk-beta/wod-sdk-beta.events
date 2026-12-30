import type { EventModel, TrackingModel } from '../../contracts';
import type { DeadlineTone } from '../dates/EventDates';

/** Holds what every `EventMediaCard` slot receives: the event and the organization's tracking of it, if any. */
export interface EventCardSlotBase {
  readonly event: EventModel;
  readonly tracking: TrackingModel | null;
}

/** `media`: the zone behind the card. The image is the default; with no image the `fallback` zone shows. */
export interface EventCardMediaSlot extends EventCardSlotBase {
  /** The card's image with the source it tries now; null with none, or once every source failed to load. */
  readonly image: { readonly url: string; readonly alt: string } | null;
}

/** `fallback`: the tile shown when there is no media. The date tile is the default. */
export interface EventCardFallbackSlot extends EventCardSlotBase {
  /** The start as a tile: the day or `?`, the month or `TBA`, the year or `this year`. */
  readonly tile: {
    readonly big: string;
    readonly small: string;
    readonly month: string;
    /** Whether the start is not known at all: `big` is `?`, `month` and `small` are empty. */
    readonly isUnknown: boolean;
  };
  /** The event's kind key, for an icon. */
  readonly kindKey: string | undefined;
}

/** `pills` (top start): the ongoing, kind, stage, status, online and removed pills. Labels are not lower-cased. */
export interface EventCardPillsSlot extends EventCardSlotBase {
  /** Whether the card would show the ongoing icon before the kind. */
  readonly isOngoing: boolean;
  /** The kind's label; empty without a kind. */
  readonly kind: string;
  /** The stage's label; empty while the event is untracked. */
  readonly stage: string;
  /** "Cancelled" or "postponed" when the facts say so, else empty. */
  readonly status: string;
  readonly isOnline: boolean;
  /** Whether every source listing is gone. */
  readonly isRemoved: boolean;
}

/** `actions` (top end): the high-priority mark and the quick-stage menu are the default. */
export interface EventCardActionsSlot extends EventCardSlotBase {
  readonly isHighPriority: boolean;
  /** The quick stages the menu offers: only for an event at the default stage that the person may track. */
  readonly quickStages: ReadonlyArray<string>;
  /** Whether a quick stage's write is running. */
  readonly isPending: boolean;
  /** Asks the owner to move the event to a stage; the card emits `track`. */
  track(stage: string): void;
}

/** `title`: the content of the card's title heading; the stretched link (or the `open` button) is the default. */
export interface EventCardTitleSlot extends EventCardSlotBase {
  readonly title: string;
  /** The event's own page, when the owner built one. */
  readonly href: string | undefined;
  /** Opens the event: the card emits `open`. */
  open(): void;
  /** A click handler for a link to `href`: a plain click emits `open`, a modified one follows the link. */
  follow(event: MouseEvent): void;
}

/** `meta`: the dates · city line; the dates, an ongoing or finished mark and the city are the default. */
export interface EventCardMetaSlot extends EventCardSlotBase {
  readonly dates: string;
  readonly city: string;
  readonly isFinished: boolean;
  readonly isOngoing: boolean;
}

/** `detail`: the line under the meta; the next open deadline, else the source names, are the default. */
export interface EventCardDetailSlot extends EventCardSlotBase {
  /** The next open deadline, as the card words it: `apply by 3 Mar`, days left (`5d`) and its tone. */
  readonly deadline: {
    readonly label: string;
    readonly left: string;
    readonly tone: DeadlineTone;
  } | null;
  /** The sources' names without repeats, as stored. */
  readonly sources: ReadonlyArray<string>;
}

/** Defines a zone of an `EventMediaCard` that takes a slot. */
export const EventCardZone = {
  /** Refers to the image behind the card. */
  Media: 'media',
  /** Refers to the tile shown with no media. */
  Fallback: 'fallback',
  /** Refers to the pills at the top start. */
  Pills: 'pills',
  /** Refers to the mark and menu at the top end. */
  Actions: 'actions',
  /** Refers to the heading's content. */
  Title: 'title',
  /** Refers to the dates and city line. */
  Meta: 'meta',
  /** Refers to the deadline or sources line. */
  Detail: 'detail',
} as const;

export type EventCardZone = (typeof EventCardZone)[keyof typeof EventCardZone];
