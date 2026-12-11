<script setup lang="ts">
import { ResultExtensions } from '@wod-sdk-beta/fe/foundation/results';
import { useAdaptiveList } from '@wod-sdk-beta/fe/foundation/virtualization';
import { SkeletonState } from '@wod-sdk-beta/fe/presentation/feedback';
import { computed, nextTick, onMounted, onScopeDispose, shallowReactive, shallowRef, useTemplateRef, watch } from 'vue';
import {
  type CatalogKindModel,
  type EventImage,
  type EventModel,
  type TrackingModel,
  type TrackingQuery,
  type TrackingSpec,
  type WorkflowModel,
} from '../../contracts';
import { downloadEventsCalendar } from '../calendar/DownloadEventsCalendar';
import type { EventsClient, EventsResult } from '../client/CreateEventsClient';
import type { EventsFailure } from '../client/EventsFailure';
import {
  deadlineDaysLeft,
  eventGroupHeading,
  groupEventsByAddedMonth,
  groupEventsByHarvestedMonth,
  groupEventsByMonth,
  localIsoDate,
  undatedGroupKey,
} from '../dates/EventDates';
import { eventTitle } from '../facts/EventFactsText';
import type { EventProposalOptions } from '../facts/EventProposalOptions';
import type { EventRegion } from '../facts/EventRegions';
import type { EventsFilters } from '../hooks/UseEventsFilters';
import { useEventsRequest } from '../hooks/UseEventsRequest';
import type { EventsLocale } from '../text/EventsLocale';
import { eventsText } from '../text/EventsMessages';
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
  readonly items: readonly FeedItem[];
  readonly nextCursor: string | null;
}

/**
 * Lists a catalog's events as image-first `EventMediaCard`s in a responsive grid, with no filter bar of its own: the page
 * owns the filter state (`useEventsFilters`), builds the bar from it and passes it as `filters`. The feed lists from that
 * state, reads no facet counts and shows its own controls — the custom range picker (the `custom` preset only), the sort
 * (date start, recently added, nearest deadline; tracking only), the proposal button and an overflow menu with the
 * calendar download — in a right-aligned `events-actions` row above the attention pills, which `actionsTo` (a CSS
 * selector) moves into the page's own card. The list scrolls without a button: `useAdaptiveList` loads the next cursor
 * ahead of the reader. The `starts` sort has month dividers, undated events last. Opt in with `groupByAddedMonth`
 * for dividers in the `added` sort too. With `filters.tracking` (PG01) it lists the organization's tracking: each card carries its stage (an
 * untracked event the default stage), priority and quick stage actions, and attention pills between the actions row and
 * the grid — "{n} deadlines in 14 days", expanding to `EventsDeadlines`, plus the consumer's `attention` pills,
 * expanding to the `attention` slot — show only above zero. Without it the feed lists the catalog, with no stage,
 * priority or sort. A member's proposal publishes at once in a private catalog and the feed reloads to show it; in a
 * shared or public one it waits for review. A `card-{zone}` slot (`card-media`, `card-fallback`, `card-pills`,
 * `card-actions`, `card-title`, `card-meta`, `card-detail`) is forwarded to every card's slot of that zone with the
 * card's own slot props; a zone left empty keeps the card's content.
 */
defineOptions({ name: 'EventsFeed' });

const props = withDefaults(
  defineProps<{
    client: EventsClient;
    catalog: string;
    locale?: EventsLocale;
    /** The person's calendar day, `YYYY-MM-DD`; the browser's by default. */
    today?: string;
    /** Shortens date ranges whose endpoints both fall in today's year. */
    omitCurrentYearInRange?: boolean;
    /** Groups Date added results by catalog publication month, newest first. */
    groupByAddedMonth?: boolean;
    /** The catalog's kinds, for the cards' labels and the proposal form. */
    kinds?: readonly CatalogKindModel[];
    pageSize?: number;
    /** Whether the person may propose an event (a member of the catalog's readers). */
    canPropose?: boolean;
    /** Builds an event's page link; the cards emit `open` either way. */
    eventHref?: (id: string) => string;
    /** The organization's workflow, overriding the filter state's (the `filters.workflow` it read or was given). */
    workflow?: Pick<WorkflowModel, 'stages' | 'defaultStage'> | null;
    /** The consumer's regions, for the proposal form's scope field. */
    regions?: readonly EventRegion[];
    /** Stages offered as one-click actions on cards at the default stage (Ocharo: shortlisted, skipped). */
    quickStages?: readonly string[];
    /** Whether the person may write tracking (`events:track`), for the quick actions. */
    canTrack?: boolean;
    /** Whether cards show a badge for stored tracking in the workflow's default stage. */
    showDefaultStageBadge?: boolean;
    /** Moves the cards' ongoing status to an icon before the kind pill. */
    showOngoingBadge?: boolean;
    /** Shapes the proposal form. */
    proposal?: EventProposalOptions;
    /** The viewer's IANA zone, to name a start time's zone only when it differs; the browser's by default. */
    viewerZone?: string;
    /**
     * The consumer's attention pills, shown between the toolbar and the grid after the built-in deadlines pill and hidden
     * at a `count` of 0. A pill expands to the `attention` slot, which gets its `key` and a `close` function.
     */
    attention?: readonly { key: string; label: string; count: number }[];
    /** Forwarded to every card: the source to show for an event's image, such as its stored copy; null keeps the `url`. */
    imageSrc?: (event: EventModel, image: EventImage, index: number) => string | null;
    /** Forwarded to every card: a CSS background-image for the built-in date tile. */
    dateTileBackground?: (event: EventModel) => string;
    /** Forwarded to every card: the maximum height of its text panel. */
    cardPanelHeight?: string;
    /**
     * The filter state, which the page owns (`useEventsFilters`) and its own filter bar reads. The feed lists from it
     * (the query, the sort, whether it is the organization's tracking) and starts no facet requests of its own.
     */
    filters: EventsFilters;
    /** A CSS selector for the element the `events-actions` row moves into, so a page's card can host it. */
    actionsTo?: string;
    /** Whether the feed renders its own sort and custom date range controls. */
    showQueryControls?: boolean;
  }>(),
  {
    locale: 'en',
    today: undefined,
    omitCurrentYearInRange: false,
    groupByAddedMonth: false,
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
  },
);

const emit = defineEmits<{
  open: [id: string];
  /** Fires with the event a proposal created: published (a private catalog) or a candidate awaiting review. */
  proposed: [event: EventModel];
  /** Fires with the tracking a quick stage action wrote. */
  tracked: [tracking: TrackingModel];
}>();

const slots = defineSlots<{
  /** Renders a consumer-owned calendar control with the feed's export action and pending state. */
  'calendar-action'?(props: { pending: boolean; download: () => Promise<void> }): unknown;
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

const deadlinesPill = 'deadlines';
const deadlinesWindow = 14;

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
const tracked = computed(() => state.value.tracking.value);
const sortChoice = computed({
  get: () => state.value.sort.value,
  set: (value) => {
    state.value.sort.value = value;
  },
});
const customPreset = computed(() => state.value.preset.value === 'custom');

const trackRequest = useEventsRequest((signal, eventId: string, spec: TrackingSpec) =>
  props.client.putTracking(props.catalog, eventId, spec, signal),
);

const flow = computed(() => props.workflow ?? state.value.workflow.value);
const stages = computed(() => flow.value?.stages ?? []);
const defaultStage = computed(() => (tracked.value ? flow.value?.defaultStage : undefined));

const summary = useEventsRequest((signal) =>
  props.client.getTrackingSummary(props.catalog, { today: day.value, deadlineKinds: ['application'] }, signal),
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

const adaptive = useAdaptiveList<FeedItem, string>({
  load: async (cursor, signal) => {
    const result = await fetchPage(cursor, signal);
    if (!signal.aborted) settled.value = true;
    if (!result.ok) {
      if (result.failure.reason === 'cancelled') return { items: [], next: null, hasMore: false };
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
const listFailure = computed<EventsFailure | null>(() => {
  const error = adaptive.error.value;
  return error && typeof error === 'object' && 'reason' in error ? (error as EventsFailure) : null;
});

function reload() {
  savedTracking.clear();
  settled.value = false;
  return adaptive.reset();
}

const byAddedMonth = computed(() => tracked.value && props.groupByAddedMonth && sortChoice.value === 'added');
const byHarvestedMonth = computed(() => tracked.value && sortChoice.value === 'harvested');
const byMonth = computed(
  () => !tracked.value || sortChoice.value === 'starts' || byAddedMonth.value || byHarvestedMonth.value,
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
      const left = item.deadline.kind === 'application' ? deadlineDaysLeft(item.deadline, day.value) : null;
      return left !== null && left >= 0 && left <= deadlinesWindow;
    }).length,
);
const pills = computed(() => [
  ...(tracked.value && soonDeadlines.value > 0
    ? [
        {
          key: deadlinesPill,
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

const savingStages = shallowRef(false);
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
async function setTrackingStages(changes: readonly { eventId: string; stage: string }[]): Promise<readonly string[]> {
  if (!tracked.value || !props.canTrack || savingStages.value) return [];
  const { client, catalog } = props;
  const queryKey = state.value.queryKey.value;
  const loaded = new Map(items.value.map((item) => [item.event.id, item.tracking]));
  const savedIds: string[] = [];
  let failure: EventsFailure | null = null;
  let needsReload = false;
  trackNotice.value = false;
  trackRequest.failure.value = null;
  savingStages.value = true;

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
        const currentFailure = trackRequest.failure.value as EventsFailure | null;
        if (currentFailure?.reason === 'conflict' || currentFailure?.reason === 'notFound') {
          trackNotice.value = true;
          needsReload = true;
        } else {
          failure ??= currentFailure;
        }
      }
    }
    trackRequest.failure.value = failure;
    if (savedIds.length || needsReload) loadCounts();
    if (needsReload) await reload();
    return savedIds;
  } finally {
    savingStages.value = false;
  }
}

function track(eventId: string, stage: string): void {
  void setTrackingStages([{ eventId, stage }]);
}

defineExpose({ setTrackingStages, savingStages });

/** Opens the proposal form and brings it to the reader: on a phone it lands below the fold, where the tap looks dead. */
async function openProposal() {
  proposing.value = true;
  proposedTitle.value = null;
  await nextTick();
  const form = proposalSection.value;
  if (!form) return;
  const calm = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  form.scrollIntoView?.({ block: 'start', behavior: calm ? 'auto' : 'smooth' });
  // The button the reader tapped has left the toolbar, so focus goes to the form's first field, without a second scroll.
  form.querySelector<HTMLElement>('input, select, textarea')?.focus({ preventScroll: true });
}

function proposed(event: EventModel, written: TrackingModel | null = null) {
  proposing.value = false;
  proposedTitle.value = eventTitle(event.facts, props.locale);
  proposedPublished.value = event.review === 'published';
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
          :custom="showQueryControls && customPreset"
          :tracking="showQueryControls && tracked"
          :proposable="canPropose && !proposing"
          :calendar-pending="calendarPending"
          @range="pickRange"
          @propose="openProposal"
          @download="downloadCalendar"
        >
          <template v-if="slots['calendar-action']" #calendar>
            <slot name="calendar-action" :pending="calendarPending" :download="downloadCalendar" />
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
        v-if="expanded === deadlinesPill"
        :client="client"
        :catalog="catalog"
        :locale="locale"
        :today="day"
        :stages="stages"
        :deadline-kinds="['application']"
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
        :with-deadline="proposal.withDeadline ?? false"
        :with-found-at="proposal.withFoundAt ?? false"
        :private-catalog="proposal.privateCatalog ?? false"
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
    <FailureNotice v-if="trackRequest.failure.value" :failure="trackRequest.failure.value" :locale="locale" />

    <div class="min-h-40 space-y-6" :aria-busy="adaptive.isLoading.value">
      <div v-if="!items.length && !adaptive.error.value && (adaptive.isLoading.value || !settled)" class="space-y-3">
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
                :omit-current-year-in-range="omitCurrentYearInRange"
                :kinds="kinds"
                :href="eventHref?.(item.event.id)"
                :tracking="item.tracking"
                :stages="stages"
                :default-stage="defaultStage"
                :show-default-stage-badge="showDefaultStageBadge"
                :show-ongoing-badge="showOngoingBadge"
                :quick-stages="quickStages"
                :can-track="tracked && canTrack"
                :track-pending="savingStages"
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
        <FailureNotice v-if="listFailure" :failure="listFailure" :locale="locale" retry @retry="adaptive.loadMore()" />
        <p v-else-if="adaptive.error.value" class="text-sm text-destructive" role="alert">
          {{ eventsText('failureUnexpected', locale) }}
        </p>
        <p
          v-if="!groups.length && !adaptive.isLoading.value && !adaptive.error.value"
          class="py-8 text-center text-sm text-muted-foreground"
        >
          {{ state.filtered.value ? eventsText('noEventsMatch', locale) : eventsText('noUpcoming', locale) }}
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
