<script lang="ts">
import type { CatalogKindModel, EventImage, EventModel, WorkflowModel } from '../../contracts';
import type { EventsClient } from '../client/CreateEventsClient';
import type { EventProposalOptions } from '../facts/EventProposalOptions';
import type { EventRegion } from '../facts/EventRegions';
import type { EventsFilters } from '../hooks/UseEventsFilters';
import { EventsLocale } from '../text/EventsLocale';

/** Defines props for the events feed. */
export interface EventsFeedProps {
  /** Lists the events and writes tracking and proposals. */
  readonly client: EventsClient;

  /** Names the catalog listed. */
  readonly catalog: string;

  /** Sets the language of the labels. */
  readonly locale?: EventsLocale;

  /** Sets the person's calendar day, `YYYY-MM-DD`; the browser's by default. */
  readonly today?: string;

  /** Shortens date ranges whose endpoints both fall in today's year. */
  readonly isCurrentYearOmittedInRange?: boolean;

  /** Groups the "Date added" order by catalog publication month, newest first. */
  readonly isGroupedByAddedMonth?: boolean;

  /** Lists the catalog's kinds, for the cards' labels and the proposal form. */
  readonly kinds?: ReadonlyArray<CatalogKindModel>;

  /** Sets how many events one page of the list holds. */
  readonly pageSize?: number;

  /** Whether the person may propose an event, as a member of the catalog's readers. */
  readonly canPropose?: boolean;

  /** Builds an event's page link; the cards emit `open` either way. */
  readonly eventHref?: (id: string) => string;

  /** Overrides the workflow the filter state read or was given. */
  readonly workflow?: Pick<WorkflowModel, 'stages' | 'defaultStage'> | null;

  /** Lists the consumer's regions, for the proposal form's scope. */
  readonly regions?: ReadonlyArray<EventRegion>;

  /** Lists the stages offered as one-click actions on cards at the default stage. */
  readonly quickStages?: ReadonlyArray<string>;

  /** Whether the person may write tracking (`events:track`), for the quick actions. */
  readonly canTrack?: boolean;

  /** Shows a card badge for stored tracking in the workflow's default stage. */
  readonly showDefaultStageBadge?: boolean;

  /** Moves the cards' ongoing status to an icon before the kind pill. */
  readonly showOngoingBadge?: boolean;

  /** Shapes the proposal form. */
  readonly proposal?: EventProposalOptions;

  /** Names the viewer's IANA zone, so a start time's zone shows only when it differs; the browser's by default. */
  readonly viewerZone?: string;

  /** Lists the consumer's attention pills, after the built-in deadlines pill; a `count` of 0 hides one. */
  readonly attention?: ReadonlyArray<{ readonly key: string; readonly label: string; readonly count: number }>;

  /** Gives every card the source to show for an event's image; null keeps the `url`. */
  readonly imageSrc?: (event: EventModel, image: EventImage, index: number) => string | null;

  /** Gives every card a CSS background-image for the built-in date tile. */
  readonly dateTileBackground?: (event: EventModel) => string;

  /** Caps the height of every card's text panel. */
  readonly cardPanelHeight?: string;

  /** Holds the page's filter state (`useEventsFilters`): the feed lists by its query and sort. */
  readonly filters: EventsFilters;

  /** Selects the element the `events-actions` row moves into. */
  readonly actionsTo?: string;

  /** Shows the feed's own sort and custom date range controls. */
  readonly showQueryControls?: boolean;
}
</script>

<script setup lang="ts">
import { useAbortableRequest } from '@wod-sdk-beta/fe/foundation/async';
import { ResultExtensions } from '@wod-sdk-beta/fe/foundation/results';
import { useAdaptiveList } from '@wod-sdk-beta/fe/foundation/virtualization';
import { SkeletonState } from '@wod-sdk-beta/fe/presentation/feedback';
import { computed, nextTick, onMounted, onScopeDispose, shallowReactive, shallowRef, useTemplateRef, watch } from 'vue';
import {
  DeadlineKind,
  EventReviewState,
  TrackingSort,
  type TrackingModel,
  type TrackingQuery,
  type TrackingSpec,
} from '../../contracts';
import { downloadEventsCalendar } from '../calendar/DownloadEventsCalendar';
import type { EventsResult } from '../client/CreateEventsClient';
import { EventsFailureReason, type EventsFailure } from '../client/EventsFailure';
import {
  deadlineDaysLeft,
  eventGroupHeading,
  groupEventsByAddedMonth,
  groupEventsByHarvestedMonth,
  groupEventsByMonth,
  localIsoDate,
  undatedGroupKey,
} from '../dates/EventDates';
import { EventDatePreset } from '../facts/EventDatePresets';
import { eventTitle } from '../facts/EventFactsText';
import { eventsText } from '../text/EventsMessages';
import { provideSdkLocale } from '../text/ProvideSdkLocale';
import EventMediaCard from './EventMediaCard.vue';
import {
  type EventCardActionsSlot,
  type EventCardDetailSlot,
  type EventCardFallbackSlot,
  type EventCardMediaSlot,
  type EventCardMetaSlot,
  type EventCardPillsSlot,
  type EventCardTitleSlot,
} from './EventMediaCardSlots';
import EventProposalForm from './EventProposalForm.vue';
import EventsDeadlines from './EventsDeadlines.vue';
import EventsFeedActions from './EventsFeedActions.vue';
import { feedPillClass } from './EventsFeedStyles';
import FailureNotice from './FailureNotice.vue';

interface FeedItem {
  readonly event: EventModel;
  readonly tracking: TrackingModel | null;
}

interface FeedPage {
  readonly items: ReadonlyArray<FeedItem>;
  readonly nextCursor: string | null;
}

/** Renders a catalog's events, or the organization's tracking, as a grid of cards that loads as it scrolls. */
defineOptions({ name: 'EventsFeed' });

const props = withDefaults(defineProps<EventsFeedProps>(), {
  locale: EventsLocale.En,
  today: undefined,
  isCurrentYearOmittedInRange: false,
  isGroupedByAddedMonth: false,
  kinds: undefined,
  pageSize: 50,
  canPropose: false,
  eventHref: undefined,
  workflow: undefined,
  regions: undefined,
  quickStages: () => [],
  canTrack: false,
  showDefaultStageBadge: true,
  showOngoingBadge: false,
  proposal: () => ({}),
  viewerZone: undefined,
  attention: () => [],
  imageSrc: undefined,
  dateTileBackground: undefined,
  cardPanelHeight: undefined,
  actionsTo: undefined,
  showQueryControls: true,
});

const emit = defineEmits<{
  open: [id: string];
  /** Fires with the event a proposal created: published (a private catalog) or a candidate awaiting review. */
  proposed: [event: EventModel];
  /** Fires with the tracking a quick stage action wrote. */
  tracked: [tracking: TrackingModel];
}>();

provideSdkLocale(() => props.locale);

const slots = defineSlots<{
  /** Renders a consumer-owned calendar control with the feed's export action and pending state. */
  'calendar-action'?(props: { isPending: boolean; download: () => Promise<void> }): unknown;
  /** The body of a consumer attention pill once it is expanded. */
  attention?(props: { key: string; close: () => void }): unknown;
  /** Forwarded to each card's `media` slot: replaces the curated image. */
  'card-media'?(props: EventCardMediaSlot): unknown;
  /** Forwarded to each card's `fallback` slot: replaces the date tile. */
  'card-fallback'?(props: EventCardFallbackSlot): unknown;
  /** Forwarded to each card's `pills` slot: replaces the top-start pills. */
  'card-pills'?(props: EventCardPillsSlot): unknown;
  /** Forwarded to each card's `actions` slot: replaces the top-end mark and menu. */
  'card-actions'?(props: EventCardActionsSlot): unknown;
  /** Forwarded to each card's `title` slot: replaces the heading's content. */
  'card-title'?(props: EventCardTitleSlot): unknown;
  /** Forwarded to each card's `meta` slot: replaces the dates · city line. */
  'card-meta'?(props: EventCardMetaSlot): unknown;
  /** Forwarded to each card's `detail` slot: replaces the deadline-or-sources line. */
  'card-detail'?(props: EventCardDetailSlot): unknown;
}>();

const DeadlinesPill = 'deadlines';
const DeadlinesWindow = 14;

const day = computed(() => props.today ?? localIsoDate());
const openPill = shallowRef<string | null>(null);
const settled = shallowRef(false);
const proposing = shallowRef(false);
const proposedTitle = shallowRef<string | null>(null);
const proposedPublished = shallowRef(false);
const trackingNotSaved = shallowRef(false);
const trackNotice = shallowRef(false);
const calendarFailure = shallowRef<EventsFailure | null>(null);
const calendarPending = shallowRef(false);
const downloadFailed = shallowRef(false);
const proposalSection = useTemplateRef<HTMLElement>('proposalForm');

// The filter state is the page's: the feed reads and writes it, and the page's bar reads the same refs.
const state = computed(() => props.filters);
const tracked = computed(() => state.value.isTracking.value);
const sortChoice = computed({
  get: () => state.value.sort.value,
  set: (value) => {
    state.value.sort.value = value;
  },
});
const customPreset = computed(() => state.value.preset.value === EventDatePreset.Custom);

const trackRequest = useAbortableRequest((signal, eventId: string, spec: TrackingSpec) =>
  props.client.putTracking(props.catalog, eventId, spec, signal),
);
/** Holds the failure of the last stage write batch. */
const trackFailure = shallowRef<EventsFailure | null>(null);

const flow = computed(() => props.workflow ?? state.value.workflow.value);
const stages = computed(() => flow.value?.stages ?? []);
const defaultStage = computed(() => (tracked.value ? flow.value?.defaultStage : undefined));

const summary = useAbortableRequest((signal) =>
  props.client.getTrackingSummary(
    props.catalog,
    { today: day.value, deadlineKinds: [DeadlineKind.Application] },
    signal,
  ),
);

/** Reads the counts again after a write: the filter state's facets, and the deadlines. */
function loadCounts() {
  if (!tracked.value) return;
  state.value.refresh();
  void summary.run();
}

async function fetchPage(cursor: string | null, signal: AbortSignal): EventsResult<FeedPage> {
  const page = { limit: props.pageSize, ...(cursor ? { cursor } : {}) };
  if (tracked.value) {
    const result = await props.client.listTracking(
      props.catalog,
      { ...state.value.trackingQuery.value, sort: state.value.sort.value, ...page },
      signal,
    );
    return result.ok
      ? ResultExtensions.ok({
          items: result.value.items.map((item) => ({ event: item.event, tracking: item.tracking ?? null })),
          nextCursor: result.value.nextCursor ?? null,
        })
      : result;
  }
  const result = await props.client.listEvents(props.catalog, { ...state.value.eventQuery.value, ...page }, signal);
  return result.ok
    ? ResultExtensions.ok({
        items: result.value.items.map((event) => ({ event, tracking: null })),
        nextCursor: result.value.nextCursor ?? null,
      })
    : result;
}

/** Holds the failure of the last page that settled, kept while the next try goes. */
const listFailure = shallowRef<EventsFailure | null>(null);

const adaptive = useAdaptiveList<FeedItem, string>({
  load: async (cursor, signal) => {
    const result = await fetchPage(cursor, signal);
    if (!signal.aborted) {
      settled.value = true;
      listFailure.value = result.ok ? null : result.failure;
    }
    if (!result.ok) {
      // Only the feed's own abort is silent: another cancelled answer is a failure to show.
      if (result.failure.reason === EventsFailureReason.Cancelled && signal.aborted)
        return { items: [], next: null, hasMore: false };
      throw result.failure;
    }
    return { items: result.value.items, next: result.value.nextCursor, hasMore: result.value.nextCursor !== null };
  },
});
const { sentinel } = adaptive;
// A stage write returns the current tracking, so a matching card can keep its place in the paged list.
const savedTracking = shallowReactive(new Map<string, TrackingModel>());
const items = computed(() =>
  adaptive.items.value.map((item) => {
    const tracking = savedTracking.get(item.event.id);
    return tracking ? { ...item, tracking } : item;
  }),
);
function reload() {
  savedTracking.clear();
  settled.value = false;
  listFailure.value = null;
  return adaptive.reset();
}

const byAddedMonth = computed(
  () => tracked.value && props.isGroupedByAddedMonth && sortChoice.value === TrackingSort.Added,
);
const byHarvestedMonth = computed(() => tracked.value && sortChoice.value === TrackingSort.Harvested);
const byMonth = computed(
  () => !tracked.value || sortChoice.value === TrackingSort.Starts || byAddedMonth.value || byHarvestedMonth.value,
);
const groups = computed(() => {
  if (!byMonth.value) return items.value.length ? [{ key: 'all', items: items.value }] : [];
  const entries = items.value.map((item) => ({
    facts: item.event.facts,
    publishedAtUtc: item.event.publishedAtUtc ?? null,
    sources: item.event.sources ?? [],
    item,
  }));
  const months = byHarvestedMonth.value
    ? groupEventsByHarvestedMonth(entries)
    : byAddedMonth.value
      ? groupEventsByAddedMonth(entries)
      : groupEventsByMonth(entries);
  return months.map(({ key, events }) => ({ key, items: events.map(({ item }) => item) }));
});

function groupHeading(key: string): string {
  if (key === undatedGroupKey) {
    if (byHarvestedMonth.value) return eventsText('harvestDateUnknown', props.locale);
    if (byAddedMonth.value) return eventsText('addedDateUnknown', props.locale);
  }
  return eventGroupHeading(key, props.locale);
}

function pickRange(range: { start: { toString(): string }; end: { toString(): string } } | null) {
  state.value.customRange.value = range ? { from: range.start.toString(), to: range.end.toString() } : null;
}

// --- Attention pills ---

const soonDeadlines = computed(
  () =>
    (summary.value.value?.upcomingDeadlines ?? []).filter((item) => {
      const isApplication = item.deadline.kind === DeadlineKind.Application;
      const left = isApplication ? deadlineDaysLeft(item.deadline, day.value) : null;
      return left !== null && left >= 0 && left <= DeadlinesWindow;
    }).length,
);
const pills = computed(() => [
  ...(tracked.value && soonDeadlines.value > 0
    ? [
        {
          key: DeadlinesPill,
          label: eventsText(soonDeadlines.value === 1 ? 'deadlinesSoonOne' : 'deadlinesSoon', props.locale, {
            count: soonDeadlines.value,
          }),
        },
      ]
    : []),
  ...props.attention.filter((item) => item.count > 0).map((item) => ({ key: item.key, label: item.label })),
]);
const expanded = computed(() => pills.value.find((item) => item.key === openPill.value)?.key ?? null);
const togglePill = (key: string) => {
  openPill.value = openPill.value === key ? null : key;
};
const closePill = () => {
  openPill.value = null;
};

// --- Wiring ---

watch([() => state.value.queryKey.value, () => props.catalog, () => props.client, tracked], () => void reload());
watch([() => props.catalog, () => props.client, tracked, day], () => {
  if (tracked.value) void summary.run();
});
onMounted(() => {
  if (tracked.value) void summary.run();
});

async function downloadCalendar() {
  if (calendarPending.value) return;
  calendarPending.value = true;
  const result = await downloadEventsCalendar({
    client: props.client,
    catalog: props.catalog,
    query: state.value.eventQuery.value,
  });
  calendarPending.value = false;
  calendarFailure.value = result.ok ? null : result.failure;
  downloadFailed.value = result.ok && !result.value;
}

/** Stage and priority filter the tracking itself. The remaining filters and sort use the unchanged event. */
function matchesTrackingFilters(tracking: TrackingModel, query: TrackingQuery): boolean {
  const included = [query.stage ?? '', ...(query.stages ?? [])].map((stage) => stage.trim()).filter(Boolean);
  return (
    (!included.length || included.includes(tracking.stage)) &&
    !(query.excludeStages ?? []).some((stage) => stage.trim() === tracking.stage) &&
    (query.priority === undefined || query.priority === tracking.priority)
  );
}

const isSavingStages = shallowRef(false);
let disposed = false;
onScopeDispose(() => (disposed = true));

function stageSpec(current: TrackingModel | null, stage: string): TrackingSpec {
  return current
    ? {
        stage,
        priority: current.priority,
        assignee: current.assignee ?? null,
        notes: current.notes ?? '',
        ...(current.fields !== undefined ? { fields: current.fields } : {}),
        references: current.references ?? [],
        expectedRevision: current.revision,
      }
    : { stage, expectedRevision: null };
}

/** Saves one stage per loaded event, then refreshes the affected feed once. Returns the events saved. */
async function setTrackingStages(
  changes: ReadonlyArray<{ eventId: string; stage: string }>,
): Promise<ReadonlyArray<string>> {
  if (!tracked.value || !props.canTrack || isSavingStages.value) return [];
  const { client, catalog } = props;
  const queryKey = state.value.queryKey.value;
  const loaded = new Map(items.value.map((item) => [item.event.id, item.tracking]));
  const savedIds: Array<string> = [];
  let failure: EventsFailure | null = null;
  let needsReload = false;
  trackNotice.value = false;
  isSavingStages.value = true;

  try {
    for (const { eventId, stage } of changes) {
      if (disposed || !props.canTrack) return savedIds;
      const current = loaded.get(eventId);
      if (current === undefined || current?.stage === stage) continue;
      const saved = await trackRequest.run(eventId, stageSpec(current, stage));
      if (disposed || props.client !== client || props.catalog !== catalog || !tracked.value) return savedIds;
      if (saved) {
        savedIds.push(eventId);
        loaded.set(eventId, saved);
        emit('tracked', saved);
        const stillMatches = matchesTrackingFilters(saved, state.value.trackingQuery.value);
        if (queryKey === state.value.queryKey.value && stillMatches) savedTracking.set(eventId, saved);
        else needsReload = true;
      } else {
        const currentFailure = trackRequest.failure.value;
        const reason = currentFailure?.reason;
        if (reason === EventsFailureReason.Conflict || reason === EventsFailureReason.NotFound) {
          trackNotice.value = true;
          needsReload = true;
        } else {
          failure ??= currentFailure;
        }
      }
    }
    trackFailure.value = failure;
    if (savedIds.length || needsReload) loadCounts();
    if (needsReload) await reload();
    return savedIds;
  } finally {
    isSavingStages.value = false;
  }
}

function track(eventId: string, stage: string): void {
  void setTrackingStages([{ eventId, stage }]);
}

defineExpose({ setTrackingStages, isSavingStages });

/** Opens the proposal form and brings it into view, since on a phone it lands below the fold. */
async function openProposal() {
  proposing.value = true;
  proposedTitle.value = null;
  await nextTick();
  const form = proposalSection.value;
  if (!form) return;
  const calm = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  form.scrollIntoView?.({ block: 'start', behavior: calm ? 'auto' : 'smooth' });
  // The tapped button has left the toolbar, so focus goes to the form's first field without a second scroll.
  form.querySelector<HTMLElement>('input, select, textarea')?.focus({ preventScroll: true });
}

function proposed(event: EventModel, written: TrackingModel | null = null) {
  proposing.value = false;
  proposedTitle.value = eventTitle(event.facts, props.locale);
  proposedPublished.value = event.review === EventReviewState.Published;
  trackingNotSaved.value = Boolean(props.proposal.initialTracking) && written === null;
  emit('proposed', event);
  if (proposedPublished.value) {
    loadCounts();
    void reload();
  }
}
</script>

<template>
  <section class="space-y-4" aria-labelledby="events-feed-title">
    <h2 id="events-feed-title" class="sr-only">{{ eventsText('eventsTitle', locale) }}</h2>

    <Teleport defer :to="actionsTo" :disabled="!actionsTo">
      <div class="flex flex-wrap items-center justify-end gap-2" data-test="events-actions">
        <EventsFeedActions
          v-model:sort="sortChoice"
          :locale="locale"
          :is-custom-range="showQueryControls && customPreset"
          :is-tracking="showQueryControls && tracked"
          :can-propose="canPropose && !proposing"
          :is-calendar-pending="calendarPending"
          @range="pickRange"
          @propose="openProposal"
          @download="downloadCalendar"
        >
          <template v-if="slots['calendar-action']" #calendar>
            <slot name="calendar-action" :is-pending="calendarPending" :download="downloadCalendar"></slot>
          </template>
        </EventsFeedActions>
      </div>
    </Teleport>

    <div v-if="pills.length" class="flex flex-wrap items-center gap-2" data-test="attention-pills">
      <button
        v-for="pill in pills"
        :key="pill.key"
        type="button"
        :class="[
          feedPillClass,
          expanded === pill.key ? 'border-brand bg-brand text-brand-foreground' : 'border-border bg-background',
        ]"
        :aria-expanded="expanded === pill.key"
        :data-pill="pill.key"
        @click="togglePill(pill.key)"
      >
        {{ pill.label }}
      </button>
    </div>
    <div v-if="expanded" data-test="attention-panel" :data-pill="expanded">
      <EventsDeadlines
        v-if="expanded === DeadlinesPill"
        :client="client"
        :catalog="catalog"
        :locale="locale"
        :today="day"
        :stages="stages"
        :deadline-kinds="[DeadlineKind.Application]"
        :event-href="eventHref"
        @open="(id) => emit('open', id)"
      />
      <slot v-else :key="expanded" name="attention" :close="closePill"></slot>
    </div>

    <p
      v-if="proposedTitle"
      class="rounded-md bg-info-soft px-3 py-2 text-sm text-info-soft-foreground"
      role="status"
      data-test="proposal-sent"
    >
      {{ eventsText(proposedPublished ? 'proposedPublished' : 'proposed', locale, { title: proposedTitle }) }}
      <template v-if="trackingNotSaved"> {{ eventsText('trackingNotSaved', locale) }}</template>
    </p>
    <section
      v-if="proposing"
      ref="proposalForm"
      class="scroll-mt-20 rounded-lg border border-border p-4"
      :aria-label="eventsText('proposeEvent', locale)"
    >
      <h3 class="mb-3 font-semibold">{{ eventsText('proposeEvent', locale) }}</h3>
      <EventProposalForm
        :client="client"
        :catalog="catalog"
        :locale="locale"
        :kinds="kinds"
        :regions="regions"
        :initial-tracking="proposal.initialTracking"
        :source-field="proposal.sourceField"
        :has-deadline="proposal.hasDeadline ?? false"
        :has-found-at="proposal.hasFoundAt ?? false"
        :is-private-catalog="proposal.isPrivateCatalog ?? false"
        @proposed="proposed"
        @cancel="proposing = false"
      />
    </section>

    <FailureNotice v-if="calendarFailure" :failure="calendarFailure" :locale="locale" />
    <p v-else-if="downloadFailed" class="text-sm text-destructive" role="alert">
      {{ eventsText('downloadFailed', locale) }}
    </p>
    <p v-if="trackNotice" class="text-sm text-warning" role="status" data-test="track-changed">
      {{ eventsText('trackChanged', locale) }}
    </p>
    <FailureNotice v-if="trackFailure" :failure="trackFailure" :locale="locale" />

    <div class="min-h-40 space-y-6" :aria-busy="adaptive.isLoading.value">
      <div
        v-if="!items.length && !listFailure && !adaptive.error.value && (adaptive.isLoading.value || !settled)"
        class="space-y-3"
      >
        <span role="status" class="sr-only">{{ eventsText('loadingEvents', locale) }}</span>
        <div class="space-y-3" aria-hidden="true">
          <SkeletonState v-for="index in 3" :key="index" class="h-24 w-full" />
        </div>
      </div>
      <template v-else>
        <section
          v-for="group in groups"
          :key="group.key"
          class="space-y-3"
          :aria-labelledby="byMonth ? `events-group-${group.key}` : undefined"
          :aria-label="byMonth ? undefined : eventsText('eventsTitle', locale)"
          data-test="event-group"
        >
          <h3
            v-if="byMonth"
            :id="`events-group-${group.key}`"
            class="text-sm font-semibold uppercase tracking-wide text-muted-foreground"
          >
            {{ groupHeading(group.key) }}
          </h3>
          <ul
            class="grid grid-cols-[repeat(auto-fill,minmax(min(100%,var(--event-card-min-width,17rem)),1fr))] gap-3"
            data-test="event-cards"
          >
            <li v-for="item in group.items" :key="item.event.id" class="min-w-0">
              <EventMediaCard
                :event="item.event"
                :locale="locale"
                :today="day"
                :is-current-year-omitted-in-range="isCurrentYearOmittedInRange"
                :kinds="kinds"
                :href="eventHref?.(item.event.id)"
                :tracking="item.tracking"
                :stages="stages"
                :default-stage="defaultStage"
                :show-default-stage-badge="showDefaultStageBadge"
                :show-ongoing-badge="showOngoingBadge"
                :quick-stages="quickStages"
                :can-track="tracked && canTrack"
                :is-track-pending="isSavingStages"
                :viewer-zone="viewerZone"
                :image-src="imageSrc"
                :date-tile-background="dateTileBackground"
                :panel-height="cardPanelHeight"
                @open="(id) => emit('open', id)"
                @track="track"
              >
                <template v-if="slots['card-media']" #media="scope">
                  <slot name="card-media" v-bind="scope"></slot>
                </template>
                <template v-if="slots['card-fallback']" #fallback="scope">
                  <slot name="card-fallback" v-bind="scope"></slot>
                </template>
                <template v-if="slots['card-pills']" #pills="scope">
                  <slot name="card-pills" v-bind="scope"></slot>
                </template>
                <template v-if="slots['card-actions']" #actions="scope">
                  <slot name="card-actions" v-bind="scope"></slot>
                </template>
                <template v-if="slots['card-title']" #title="scope">
                  <slot name="card-title" v-bind="scope"></slot>
                </template>
                <template v-if="slots['card-meta']" #meta="scope">
                  <slot name="card-meta" v-bind="scope"></slot>
                </template>
                <template v-if="slots['card-detail']" #detail="scope">
                  <slot name="card-detail" v-bind="scope"></slot>
                </template>
              </EventMediaCard>
            </li>
          </ul>
        </section>
        <FailureNotice
          v-if="listFailure"
          :failure="listFailure"
          :locale="locale"
          can-retry
          @retry="adaptive.loadMore()"
        />
        <p v-else-if="adaptive.error.value" class="text-sm text-destructive" role="alert">
          {{ eventsText('failureUnexpected', locale) }}
        </p>
        <p
          v-if="!groups.length && !listFailure && !adaptive.isLoading.value && !adaptive.error.value"
          class="py-8 text-center text-sm text-muted-foreground"
        >
          {{ state.isFiltered.value ? eventsText('noEventsMatch', locale) : eventsText('noUpcoming', locale) }}
        </p>
        <div v-if="items.length && adaptive.isLoading.value" class="space-y-3">
          <span role="status" class="sr-only">{{ eventsText('loadingEvents', locale) }}</span>
          <div aria-hidden="true"><SkeletonState class="h-24 w-full" /></div>
        </div>
      </template>
      <div ref="sentinel" class="h-px" aria-hidden="true" data-test="feed-sentinel"></div>
    </div>
  </section>
</template>
