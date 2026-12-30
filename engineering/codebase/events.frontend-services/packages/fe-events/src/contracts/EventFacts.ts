import type { LocalizedText } from './Common';
import type { EventWhen } from './EventWhen';

/** Defines where people attend; mirrors `EventAttendance`. */
export const EventAttendance = {
  /** Refers to attending in person. */
  Offline: 'offline',
  /** Refers to attending online. */
  Online: 'online',
  /** Refers to attending in person or online. */
  Mixed: 'mixed',
} as const;

export type EventAttendance = (typeof EventAttendance)[keyof typeof EventAttendance];

/** Defines who may attend; mirrors `EventAudience`. */
export const EventAudience = {
  /** Refers to an event open to anyone. */
  Public: 'public',
  /** Refers to an event for trade visitors. */
  Trade: 'trade',
  /** Refers to an event for invited people. */
  InviteOnly: 'inviteOnly',
} as const;

export type EventAudience = (typeof EventAudience)[keyof typeof EventAudience];

/** Defines whether the event still happens as announced; mirrors `EventStatus`. */
export const EventStatus = {
  /** Refers to an event going ahead as announced. */
  Scheduled: 'scheduled',
  /** Refers to an event put off with no new date. */
  Postponed: 'postponed',
  /** Refers to an event moved to a new date. */
  Rescheduled: 'rescheduled',
  /** Refers to an event that will not happen. */
  Cancelled: 'cancelled',
  /** Refers to an event now held online. */
  MovedOnline: 'movedOnline',
} as const;

export type EventStatus = (typeof EventStatus)[keyof typeof EventStatus];

/** Defines what a deadline closes; mirrors `DeadlineKind`. */
export const DeadlineKind = {
  /** Refers to the last day to apply. */
  Application: 'application',
  /** Refers to the last day to register. */
  Registration: 'registration',
  /** Refers to the last day of the early price. */
  EarlyBird: 'earlyBird',
  /** Refers to the last day to send work. */
  Submission: 'submission',
  /** Refers to the last day to pay. */
  Payment: 'payment',
  /** Refers to any other deadline. */
  Other: 'other',
} as const;

export type DeadlineKind = (typeof DeadlineKind)[keyof typeof DeadlineKind];

/** Defines what an offer sells; mirrors `OfferKind`. */
export const OfferKind = {
  /** Refers to entry for a visitor. */
  Ticket: 'ticket',
  /** Refers to a place to exhibit. */
  Exhibitor: 'exhibitor',
  /** Refers to sponsoring the event. */
  Sponsorship: 'sponsorship',
  /** Refers to sending work in. */
  Submission: 'submission',
  /** Refers to any other offer. */
  Other: 'other',
} as const;

export type OfferKind = (typeof OfferKind)[keyof typeof OfferKind];

/** Mirrors `EventOrganizer`. */
export interface EventOrganizer {
  readonly name: string;
  readonly website?: string | null;
}

/** Mirrors `EventPlace`; `country` is ISO 3166-1 alpha-2. */
export interface EventPlace {
  readonly venue?: string | null;
  readonly address?: string | null;
  readonly city?: string | null;
  readonly region?: string | null;
  readonly country?: string | null;
  readonly latitude?: number | null;
  readonly longitude?: number | null;
}

/** Mirrors `EventDeadline`. */
export interface EventDeadline {
  readonly kind: DeadlineKind;
  readonly at: EventWhen;
  readonly label?: string | null;
  readonly url?: string | null;
}

/** Mirrors `EventOffer`; a price is absent when unknown, never 0. */
export interface EventOffer {
  readonly kind: OfferKind;
  readonly name?: string | null;
  readonly minPrice?: number | null;
  readonly maxPrice?: number | null;
  readonly currency?: string | null;
  readonly free?: boolean;
  readonly terms?: string | null;
  readonly url?: string | null;
}

/** Mirrors `EventImage`: an image reference, never bytes; a sourced image's `url` is the link that credits it. */
export interface EventImage {
  readonly url: string;
  /** The Files id (a GUID) of SCFD's copy, when SCFD holds one; read it through the consumer's own Files access. */
  readonly fileRef?: string | null;
  readonly sourceUrl?: string | null;
  readonly captureId?: string | null;
  readonly attribution?: string | null;
}

/** Mirrors `EventFacts`: what an event is; every member but the title has a server default. */
export interface EventFacts {
  readonly key?: string | null;
  readonly title: LocalizedText;
  readonly summary?: LocalizedText;
  readonly kind?: string;
  readonly tags?: ReadonlyArray<string>;
  readonly organizer?: EventOrganizer | null;
  readonly place?: EventPlace | null;
  readonly attendance?: EventAttendance;
  readonly audience?: EventAudience;
  readonly status?: EventStatus;
  readonly starts?: EventWhen;
  readonly ends?: EventWhen | null;
  readonly timeZone?: string | null;
  readonly deadlines?: ReadonlyArray<EventDeadline>;
  readonly offers?: ReadonlyArray<EventOffer>;
  readonly website?: string | null;
  readonly ticketUrl?: string | null;
  readonly onlineUrl?: string | null;
  readonly images?: ReadonlyArray<EventImage>;
  readonly languages?: ReadonlyArray<string>;
}
