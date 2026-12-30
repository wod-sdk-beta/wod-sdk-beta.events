import { describe, expect, it } from 'vitest';
import {
  CatalogVisibility,
  DateCertainty,
  DatePrecision,
  DeadlineKind,
  DigestDay,
  DigestLanguage,
  DigestRecipientStatus,
  DigestRunStatus,
  DigestRunTrigger,
  EventAttendance,
  EventAudience,
  EventImportOutcome,
  EventReviewState,
  EventSourceKind,
  EventSourceState,
  EventStatus,
  ObservationState,
  OfferKind,
  StageClass,
  TrackingPriority,
  TrackingSort,
} from '../src/contracts';
import { EventCardZone, EventDatePreset, EventsLocale } from '../src/kit';

/** Lists each closed set beside its wire values, in the order a picker or a list shows them. */
const sets: ReadonlyArray<readonly [string, Readonly<Record<string, string>>, ReadonlyArray<string>]> = [
  ['EventAttendance', EventAttendance, ['offline', 'online', 'mixed']],
  ['EventAudience', EventAudience, ['public', 'trade', 'inviteOnly']],
  ['EventStatus', EventStatus, ['scheduled', 'postponed', 'rescheduled', 'cancelled', 'movedOnline']],
  ['DeadlineKind', DeadlineKind, ['application', 'registration', 'earlyBird', 'submission', 'payment', 'other']],
  ['OfferKind', OfferKind, ['ticket', 'exhibitor', 'sponsorship', 'submission', 'other']],
  ['EventReviewState', EventReviewState, ['candidate', 'published', 'rejected', 'archived']],
  ['EventSourceKind', EventSourceKind, ['scfd', 'import', 'manual']],
  ['EventSourceState', EventSourceState, ['live', 'suspect', 'gone', 'unmatched']],
  ['DatePrecision', DatePrecision, ['unknown', 'year', 'month', 'day', 'minute']],
  ['DateCertainty', DateCertainty, ['announced', 'confirmed', 'estimated']],
  ['TrackingPriority', TrackingPriority, ['high', 'normal', 'low']],
  ['TrackingSort', TrackingSort, ['starts', 'added', 'deadline', 'harvested']],
  ['DigestDay', DigestDay, ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']],
  ['DigestLanguage', DigestLanguage, ['uz-Latn', 'ru', 'en']],
  ['DigestRunStatus', DigestRunStatus, ['running', 'completed', 'partial', 'failed', 'empty', 'missed']],
  ['DigestRunTrigger', DigestRunTrigger, ['schedule', 'manual']],
  ['DigestRecipientStatus', DigestRecipientStatus, ['pending', 'sent', 'not_linked', 'muted', 'failed']],
  [
    'ObservationState',
    ObservationState,
    ['applied', 'pending', 'superseded', 'quarantined', 'recorded', 'accepted', 'dismissed', 'ignored'],
  ],
  ['EventImportOutcome', EventImportOutcome, ['created', 'updated', 'unchanged', 'failed']],
  ['CatalogVisibility', CatalogVisibility, ['private', 'shared', 'public']],
  ['StageClass', StageClass, ['open', 'active', 'won', 'lost']],
  ['EventsLocale', EventsLocale, ['en', 'ru', 'uz']],
  ['EventDatePreset', EventDatePreset, ['upcoming', 'today', 'thisMonth', 'next3Months', 'thisYear', 'past', 'custom']],
  ['EventCardZone', EventCardZone, ['media', 'fallback', 'pills', 'actions', 'title', 'meta', 'detail']],
];

describe('the closed sets', () => {
  it.each(sets)('%s keeps its wire values and their order', (_name, set, values) => {
    expect(Object.values(set)).toEqual(values);
  });
});
