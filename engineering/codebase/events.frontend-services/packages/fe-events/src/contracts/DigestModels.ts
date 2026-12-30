import type { EventDeadline, EventStatus } from './EventFacts';
import type { EventWhen } from './EventWhen';
import type { LocalizedText } from './Common';

/** Defines a day of a digest schedule, Monday first; mirrors `DayOfWeek`. */
export const DigestDay = {
  /** Refers to Monday. */
  Monday: 'monday',
  /** Refers to Tuesday. */
  Tuesday: 'tuesday',
  /** Refers to Wednesday. */
  Wednesday: 'wednesday',
  /** Refers to Thursday. */
  Thursday: 'thursday',
  /** Refers to Friday. */
  Friday: 'friday',
  /** Refers to Saturday. */
  Saturday: 'saturday',
  /** Refers to Sunday. */
  Sunday: 'sunday',
} as const;

export type DigestDay = (typeof DigestDay)[keyof typeof DigestDay];

/** Defines a language a digest is rendered in; mirrors `DigestLanguageConstants`. */
export const DigestLanguage = {
  /** Refers to Uzbek in its Latin script. */
  UzLatn: 'uz-Latn',
  /** Refers to Russian. */
  Ru: 'ru',
  /** Refers to English. */
  En: 'en',
} as const;

export type DigestLanguage = (typeof DigestLanguage)[keyof typeof DigestLanguage];

/** Mirrors `DigestChannelConstants`: the channels a host may register; a digest names one. */
export const DigestChannelConstants = { telegram: 'telegram', log: 'log' } as const;

/** Defines where a digest run stands; mirrors `DigestRunStatus`. */
export const DigestRunStatus = {
  /** Refers to a run still sending. */
  Running: 'running',
  /** Refers to a run that reached everyone. */
  Completed: 'completed',
  /** Refers to a run that reached some recipients. */
  Partial: 'partial',
  /** Refers to a run that reached nobody. */
  Failed: 'failed',
  /** Refers to a run with no event to send. */
  Empty: 'empty',
  /** Refers to a scheduled time that passed with no run. */
  Missed: 'missed',
} as const;

export type DigestRunStatus = (typeof DigestRunStatus)[keyof typeof DigestRunStatus];

/** Defines what started a digest run; mirrors `DigestRunTrigger`. */
export const DigestRunTrigger = {
  /** Refers to the digest schedule. */
  Schedule: 'schedule',
  /** Refers to a person sending it now. */
  Manual: 'manual',
} as const;

export type DigestRunTrigger = (typeof DigestRunTrigger)[keyof typeof DigestRunTrigger];

/** Defines what became of a recipient's message; mirrors Identity's app notice words. */
export const DigestRecipientStatus = {
  /** Refers to a message not sent yet. */
  Pending: 'pending',
  /** Refers to a delivered message. */
  Sent: 'sent',
  /** Refers to a person with no Telegram link. */
  NotLinked: 'not_linked',
  /** Refers to a person who muted the app. */
  Muted: 'muted',
  /** Refers to a message that could not be sent. */
  Failed: 'failed',
} as const;

export type DigestRecipientStatus = (typeof DigestRecipientStatus)[keyof typeof DigestRecipientStatus];

/** Mirrors `DigestSchedule`: days and local times (`HH:mm`) in an IANA zone. */
export interface DigestSchedule {
  readonly days: ReadonlyArray<DigestDay>;
  readonly times: ReadonlyArray<string>;
  readonly timeZone: string;
}

/** Mirrors `DigestSelection`: rules (any) and filters (all) over the catalog's published events. */
export interface DigestSelection {
  readonly newSinceLastRun?: boolean;
  readonly startingWithinDays?: number | null;
  readonly deadlineWithinDays?: number | null;
  readonly statuses?: ReadonlyArray<EventStatus>;
  /** The catalog's kinds (formats). */
  readonly kinds?: ReadonlyArray<string>;
  readonly cities?: ReadonlyArray<string>;
  readonly trackedOnly?: boolean;
  /** The workflow stage keys an event must be in; empty takes every stage. */
  readonly stages?: ReadonlyArray<string>;
  /** The stages that keep an event out, such as `skipped`. */
  readonly excludeStages?: ReadonlyArray<string>;
}

/** Mirrors `DigestRecipient`: a person by Identity `sub`, or an organization role; an optional language. */
export interface DigestRecipient {
  readonly subject?: string | null;
  readonly role?: string | null;
  readonly language?: DigestLanguage | null;
}

/** Mirrors `DigestSpec`. */
export interface DigestSpec {
  readonly name: string;
  readonly enabled?: boolean;
  readonly channel?: string;
  readonly schedule: DigestSchedule;
  readonly selection?: DigestSelection;
  readonly recipients: ReadonlyArray<DigestRecipient>;
  readonly language?: DigestLanguage;
  readonly itemCap?: number;
  /** An absolute URL with `{id}`, `{key}` or `{catalog}`; none takes the host's template for the catalog. */
  readonly linkTemplate?: string | null;
  readonly expectedRevision?: number | null;
}

/** Mirrors `DigestModel`. */
export interface DigestModel {
  readonly id: string;
  readonly catalog: string;
  readonly name: string;
  readonly enabled: boolean;
  readonly channel: string;
  readonly schedule: DigestSchedule;
  readonly selection: DigestSelection;
  readonly recipients: ReadonlyArray<DigestRecipient>;
  readonly language: DigestLanguage;
  readonly itemCap: number;
  readonly linkTemplate?: string | null;
  readonly nextRunAtUtc?: string | null;
  readonly lastRunAtUtc?: string | null;
  readonly revision: number;
  readonly createdAtUtc: string;
  readonly updatedAtUtc: string;
}

/** Mirrors `DigestItemModel`: one event a digest lists, in no language. */
export interface DigestItemModel {
  readonly eventId: string;
  readonly key?: string | null;
  readonly title: LocalizedText;
  readonly starts: EventWhen;
  readonly ends?: EventWhen | null;
  readonly city?: string | null;
  readonly status?: EventStatus;
  readonly nextDeadline?: EventDeadline | null;
  readonly url?: string | null;
  readonly isNew?: boolean;
}

/** Mirrors `DigestTextModel`: the message in one language, Telegram's HTML subset (`b`, `i`, `a href`). */
export interface DigestTextModel {
  readonly language: DigestLanguage;
  readonly text: string;
  readonly recipients: number;
}

/** Mirrors `DigestRunRecipientModel`. */
export interface DigestRunRecipientModel {
  readonly subject: string;
  readonly language: DigestLanguage;
  readonly status: DigestRecipientStatus;
  readonly error?: string | null;
  readonly attempts: number;
  readonly updatedAtUtc: string;
}

/** Mirrors `DigestRunModel`: one occurrence (or send now) and each recipient's result. */
export interface DigestRunModel {
  readonly id: string;
  readonly digestId: string;
  readonly occurrenceAtUtc: string;
  readonly trigger: DigestRunTrigger;
  readonly status: DigestRunStatus;
  readonly matched: number;
  readonly selected: number;
  readonly eventIds?: ReadonlyArray<string>;
  readonly texts?: ReadonlyArray<DigestTextModel>;
  readonly recipients?: ReadonlyArray<DigestRunRecipientModel>;
  readonly notes?: ReadonlyArray<string>;
  readonly startedAtUtc: string;
  readonly finishedAtUtc?: string | null;
}

/** Mirrors `DigestRunPage`, newest first. */
export interface DigestRunPage {
  readonly items: ReadonlyArray<DigestRunModel>;
  readonly nextCursor?: string | null;
}

/** Mirrors `DigestRunQuery`. */
export interface DigestRunQuery {
  readonly cursor?: string;
  readonly limit?: number;
}

/** Mirrors `DigestPreviewModel`: what a send now at this instant sends, without sending. */
export interface DigestPreviewModel {
  readonly digestId: string;
  readonly asOfUtc: string;
  readonly matched: number;
  readonly items: ReadonlyArray<DigestItemModel>;
  readonly texts: ReadonlyArray<DigestTextModel>;
  readonly recipients: ReadonlyArray<DigestRunRecipientModel>;
  readonly notes?: ReadonlyArray<string>;
}
