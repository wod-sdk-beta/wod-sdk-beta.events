# Migration

## From the package on fe 0.0.89 to fe 0.0.121

A `…Values` list is now a const object under its type's name: compare `EventStatus.Cancelled`, list the values with
`Object.values(EventStatus)`. Wire values and their order are the same.

| Was                                                                                                                                                 | Now                                                                                                                                      |
| --------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| peer `@wod-sdk-beta/fe` `>=0.0.89 <0.1.0`                                                                                                           | peer `@wod-sdk-beta/fe` `>=0.0.121 <0.1.0`                                                                                               |
| no `lucide-vue-next` peer                                                                                                                           | peer `lucide-vue-next` `^0.460.0`                                                                                                        |
| `EventAttendanceValues`, `EventAudienceValues`, `EventStatusValues`, `DeadlineKindValues`, `OfferKindValues`                                        | `EventAttendance`, `EventAudience`, `EventStatus`, `DeadlineKind`, `OfferKind`                                                           |
| `EventReviewStateValues`, `EventSourceKindValues`, `EventSourceStateValues`, `DatePrecisionValues`, `DateCertaintyValues`                           | `EventReviewState`, `EventSourceKind`, `EventSourceState`, `DatePrecision`, `DateCertainty`                                              |
| `TrackingPriorityValues`, `TrackingSortValues`, `ObservationStateValues`, `EventImportOutcomeValues`, `CatalogVisibilityValues`, `StageClassValues` | `TrackingPriority`, `TrackingSort`, `ObservationState`, `EventImportOutcome`, `CatalogVisibility`, `StageClass`                          |
| `DigestDayValues`, `DigestLanguageValues`, `DigestRunStatusValues`, `DigestRunTriggerValues`, `DigestRecipientStatusValues`                         | `DigestDay`, `DigestLanguage`, `DigestRunStatus`, `DigestRunTrigger`, `DigestRecipientStatus`                                            |
| `EventsLocaleValues`, `EventDatePresetValues`, `EventCardZones`                                                                                     | `EventsLocale`, `EventDatePreset`, `EventCardZone`                                                                                       |
| types `DeadlineTone`, `EventsFailureContext`                                                                                                        | const object and type under each name                                                                                                    |
| `useEventsRequest`, type `EventsRequest`                                                                                                            | removed: `useAbortableRequest` from `@wod-sdk-beta/fe/foundation/async`; `pending` is `isPending`, and a cancelled answer sets `failure` |
| `safeHttpUrl(url): string \| null`                                                                                                                  | removed: `UrlExtensions.safeWeb(url): string \| undefined` from `@wod-sdk-beta/fe/foundation/dom`                                        |
| `eventsFailureMessage` answers `''` for a `cancelled` failure                                                                                       | answers the cancelled words (message key `failureCancelled`)                                                                             |
| `formatEventPlace(facts, locale, { venue })`                                                                                                        | `formatEventPlace(facts, locale, { showVenue })`                                                                                         |
| `EventRegion.otherCountries`                                                                                                                        | `EventRegion.hasOtherCountries`                                                                                                          |
| `useEventsFilters` options `tracking`, `multipleRegions`                                                                                            | `isTracking`, `canSelectMultipleRegions`                                                                                                 |
| `EventsFilters.tracking`, `.filtered`                                                                                                               | `.isTracking`, `.isFiltered`                                                                                                             |
| facet `key: string` on `EventsFacet`                                                                                                                | `key: EventsFacetKey`, a new export                                                                                                      |
| `EventProposalOptions.withDeadline`, `.withFoundAt`, `.privateCatalog`                                                                              | `hasDeadline`, `hasFoundAt`, `isPrivateCatalog`                                                                                          |
| `EventDetail` props `trackable`, `calendar`                                                                                                         | `showTracking`, `showCalendar` (`canTrack` keeps its meaning)                                                                            |
| `EventFactsFields` props `withStatus`, `withDeadline`, `withFoundAt`, `disabled`                                                                    | `hasStatus`, `hasDeadline`, `hasFoundAt`, `isDisabled`                                                                                   |
| `EventProposalForm` props `withDeadline`, `withFoundAt`, `privateCatalog`                                                                           | `hasDeadline`, `hasFoundAt`, `isPrivateCatalog`                                                                                          |
| `EventMediaCard` props `omitCurrentYearInRange`, `trackPending`                                                                                     | `isCurrentYearOmittedInRange`, `isTrackPending`                                                                                          |
| `EventsFeed` props `omitCurrentYearInRange`, `groupByAddedMonth`                                                                                    | `isCurrentYearOmittedInRange`, `isGroupedByAddedMonth`                                                                                   |
| `EventsFeed` exposed `savingStages`                                                                                                                 | `isSavingStages`                                                                                                                         |
| `EventsFeed` slot `calendar-action`, prop `pending`                                                                                                 | `isPending`                                                                                                                              |
| card slot `pills` (feed: `card-pills`), props `ongoing`, `online`, `removed`                                                                        | `isOngoing`, `isOnline`, `isRemoved`                                                                                                     |
| card slot `actions` (feed: `card-actions`), props `highPriority`, `pending`                                                                         | `isHighPriority`, `isPending`                                                                                                            |
| card slot `meta` (feed: `card-meta`), props `finished`, `ongoing`                                                                                   | `isFinished`, `isOngoing`                                                                                                                |
| card slot `fallback` (feed: `card-fallback`), prop `tile.unknown`                                                                                   | `tile.isUnknown`                                                                                                                         |
| `FailureNotice` prop `retry`                                                                                                                        | `canRetry` (the `retry` event stays)                                                                                                     |
| `ReviewFactsEditor` prop `pending`                                                                                                                  | `isPending`                                                                                                                              |

Behaviour a consumer can see:

- When an event, digest, catalog or `client` changes, the older one's data, failures and reports leave the screen; late
  answers are dropped and emit nothing. A new `client` object counts as a change, so pass a stable one.
- `TrackingForm` emits `dirty` false when its draft goes: another event, a failed read or the form closing. A save or
  removal already sent is not cancelled when the form closes.
- A retry keeps the alert and its Reload button until the answer. A cancelled answer the screen did not cause says so
  and offers Reload.
- A component's `locale` also sets the language of the fe sdk controls inside it, over an outer `LocaleProvider` and its
  overrides; without a `locale` they speak English under any outer provider.
- A form holding a date or number the browser cannot read is not sent, and the browser says why at the field.
- `DigestEditor` cannot save a digest it has not read: it shows a skeleton while it reads one, and an alert with Reload
  when that fails. `ImportPanel` drops the earlier report when a dry run fails.
- A link whose URL carries credentials is not rendered.
- Fields, pickers and tables are the fe sdk's: import `@wod-sdk-beta/fe/styles.css`. Tables stack into cards below
  `md`, number fields have steppers, icons are Lucide's, and tooltips close after 100 ms but stay while hovered.
