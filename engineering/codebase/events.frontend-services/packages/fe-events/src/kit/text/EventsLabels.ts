import {
  DateCertainty,
  DatePrecision,
  DeadlineKind,
  EventAttendance,
  EventAudience,
  EventReviewState,
  EventSourceState,
  EventStatus,
  ObservationState,
  OfferKind,
  TrackingPriority,
  type CatalogKindModel,
  type WorkflowStageModel,
} from '../../contracts';
import { EventsFailureReason, type EventsFailure } from '../client/EventsFailure';
import { pickText, type EventsLocale } from './EventsLocale';
import { eventsText, type EventsMessageKey } from './EventsMessages';

const reviewKeys: Record<EventReviewState, EventsMessageKey> = {
  [EventReviewState.Candidate]: 'reviewCandidate',
  [EventReviewState.Published]: 'reviewPublished',
  [EventReviewState.Rejected]: 'reviewRejected',
  [EventReviewState.Archived]: 'reviewArchived',
};
const statusKeys: Record<EventStatus, EventsMessageKey> = {
  [EventStatus.Scheduled]: 'statusScheduled',
  [EventStatus.Postponed]: 'statusPostponed',
  [EventStatus.Rescheduled]: 'statusRescheduled',
  [EventStatus.Cancelled]: 'statusCancelled',
  [EventStatus.MovedOnline]: 'statusMovedOnline',
};
const attendanceKeys: Record<EventAttendance, EventsMessageKey> = {
  [EventAttendance.Offline]: 'attendanceOffline',
  [EventAttendance.Online]: 'attendanceOnline',
  [EventAttendance.Mixed]: 'attendanceMixed',
};
const audienceKeys: Record<EventAudience, EventsMessageKey> = {
  [EventAudience.Public]: 'audiencePublic',
  [EventAudience.Trade]: 'audienceTrade',
  [EventAudience.InviteOnly]: 'audienceInviteOnly',
};
const deadlineKeys: Record<DeadlineKind, EventsMessageKey> = {
  [DeadlineKind.Application]: 'deadlineApplication',
  [DeadlineKind.Registration]: 'deadlineRegistration',
  [DeadlineKind.EarlyBird]: 'deadlineEarlyBird',
  [DeadlineKind.Submission]: 'deadlineSubmission',
  [DeadlineKind.Payment]: 'deadlinePayment',
  [DeadlineKind.Other]: 'deadlineOther',
};
const offerKeys: Record<OfferKind, EventsMessageKey> = {
  [OfferKind.Ticket]: 'offerTicket',
  [OfferKind.Exhibitor]: 'offerExhibitor',
  [OfferKind.Sponsorship]: 'offerSponsorship',
  [OfferKind.Submission]: 'offerSubmission',
  [OfferKind.Other]: 'offerOther',
};
const priorityKeys: Record<TrackingPriority, EventsMessageKey> = {
  [TrackingPriority.High]: 'priorityHigh',
  [TrackingPriority.Normal]: 'priorityNormal',
  [TrackingPriority.Low]: 'priorityLow',
};
const sourceStateKeys: Record<EventSourceState, EventsMessageKey> = {
  [EventSourceState.Live]: 'sourceStateLive',
  [EventSourceState.Suspect]: 'sourceStateSuspect',
  [EventSourceState.Gone]: 'sourceStateGone',
  [EventSourceState.Unmatched]: 'sourceStateUnmatched',
};
const precisionKeys: Record<DatePrecision, EventsMessageKey> = {
  [DatePrecision.Unknown]: 'precisionUnknown',
  [DatePrecision.Year]: 'precisionYear',
  [DatePrecision.Month]: 'precisionMonth',
  [DatePrecision.Day]: 'precisionDay',
  [DatePrecision.Minute]: 'precisionMinute',
};
const certaintyKeys: Record<DateCertainty, EventsMessageKey> = {
  [DateCertainty.Announced]: 'certaintyAnnounced',
  [DateCertainty.Confirmed]: 'certaintyConfirmed',
  [DateCertainty.Estimated]: 'certaintyEstimated',
};
const observationKeys: Record<ObservationState, EventsMessageKey> = {
  [ObservationState.Applied]: 'observationApplied',
  [ObservationState.Pending]: 'observationPending',
  [ObservationState.Superseded]: 'observationSuperseded',
  [ObservationState.Quarantined]: 'observationQuarantined',
  [ObservationState.Recorded]: 'observationRecorded',
  [ObservationState.Accepted]: 'observationAccepted',
  [ObservationState.Dismissed]: 'observationDismissed',
  [ObservationState.Ignored]: 'observationIgnored',
};

/** Labels a value of one of the contract's sets, or returns the raw value for one the kit does not know. */
function label<T extends string>(keys: Record<T, EventsMessageKey>, value: T, locale: EventsLocale): string {
  const key = keys[value] as EventsMessageKey | undefined;
  return key ? eventsText(key, locale) : value;
}

/** Labels the contract's value sets in the kit's languages. */
export const EventsLabels = {
  review: (value: EventReviewState, locale: EventsLocale) => label(reviewKeys, value, locale),
  status: (value: EventStatus, locale: EventsLocale) => label(statusKeys, value, locale),
  attendance: (value: EventAttendance, locale: EventsLocale) => label(attendanceKeys, value, locale),
  audience: (value: EventAudience, locale: EventsLocale) => label(audienceKeys, value, locale),
  deadline: (value: DeadlineKind, locale: EventsLocale) => label(deadlineKeys, value, locale),
  offer: (value: OfferKind, locale: EventsLocale) => label(offerKeys, value, locale),
  priority: (value: TrackingPriority, locale: EventsLocale) => label(priorityKeys, value, locale),
  precision: (value: DatePrecision, locale: EventsLocale) => label(precisionKeys, value, locale),
  certainty: (value: DateCertainty, locale: EventsLocale) => label(certaintyKeys, value, locale),
  observation: (value: ObservationState, locale: EventsLocale) => label(observationKeys, value, locale),
  sourceState: (value: EventSourceState, locale: EventsLocale) => label(sourceStateKeys, value, locale),
  /** Labels a catalog kind by the catalog's own label, or its key. */
  kind: (value: string | undefined, kinds: ReadonlyArray<CatalogKindModel> | undefined, locale: EventsLocale) => {
    const kind = kinds?.find((item) => item.key === value);
    return pickText(kind?.label, locale) || value || '';
  },
  /** Labels a workflow stage by the organization's own label, or its key. */
  stage: (value: string, stages: ReadonlyArray<WorkflowStageModel> | undefined, locale: EventsLocale) =>
    pickText(stages?.find((item) => item.key === value)?.label, locale) || value,
} as const;

/** Defines what a refused screen needs, so a 403 names the missing permission. */
export const EventsFailureContext = {
  /** Refers to a screen that reads. */
  Read: 'read',
  /** Refers to a screen that reviews. */
  Review: 'review',
  /** Refers to a screen that administers. */
  Admin: 'admin',
} as const;

export type EventsFailureContext = (typeof EventsFailureContext)[keyof typeof EventsFailureContext];

/** Writes a failure for a person: the reason's own message, with the problem's detail on a validation failure. */
export function eventsFailureMessage(
  failure: EventsFailure,
  locale: EventsLocale,
  context: EventsFailureContext = EventsFailureContext.Read,
): string {
  switch (failure.reason) {
    case EventsFailureReason.Validation:
      return failure.detail
        ? `${eventsText('failureValidation', locale)} ${failure.detail}`
        : eventsText('failureValidation', locale);
    case EventsFailureReason.SignInRequired:
      return eventsText('failureSignIn', locale);
    case EventsFailureReason.Forbidden:
      if (context === EventsFailureContext.Review) return eventsText('failureReviewForbidden', locale);
      if (context === EventsFailureContext.Admin) return eventsText('failureAdminForbidden', locale);
      return eventsText('failureForbidden', locale);
    case EventsFailureReason.NotFound:
      return eventsText('failureNotFound', locale);
    case EventsFailureReason.Conflict:
      return eventsText('failureConflict', locale);
    case EventsFailureReason.Unavailable:
      return eventsText('failureUnavailable', locale);
    case EventsFailureReason.Protocol:
      return eventsText('failureProtocol', locale);
    case EventsFailureReason.Cancelled:
      return eventsText('failureCancelled', locale);
    default:
      return eventsText('failureUnexpected', locale);
  }
}
