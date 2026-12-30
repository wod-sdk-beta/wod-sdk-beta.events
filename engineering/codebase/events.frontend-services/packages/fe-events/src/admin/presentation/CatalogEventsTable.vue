<script lang="ts">
import type { CatalogKindModel } from '../../contracts';
import type { EventsClient } from '../../kit/client/CreateEventsClient';
import { EventsLocale } from '../../kit/text/EventsLocale';

/** Defines props for the table of a catalog's events. */
export interface CatalogEventsTableProps {
  /** Lists, archives and reopens the events. */
  readonly client: EventsClient;

  /** Names the catalog listed. */
  readonly catalog: string;

  /** Sets the language of the labels. */
  readonly locale?: EventsLocale;

  /** Lists the catalog's kinds, for the labels. */
  readonly kinds?: ReadonlyArray<CatalogKindModel>;

  /** Sets how many events one page holds. */
  readonly pageSize?: number;
}
</script>

<script setup lang="ts">
import { Button, ButtonVariant } from '@wod-sdk-beta/fe/presentation/actions';
import {
  InertPill,
  InertPillVariant,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from '@wod-sdk-beta/fe/presentation/display';
import { SkeletonState } from '@wod-sdk-beta/fe/presentation/feedback';
import {
  SearchInput,
  SelectPicker,
  SelectPickerContent,
  SelectPickerItem,
  SelectPickerTrigger,
  SelectPickerValue,
} from '@wod-sdk-beta/fe/presentation/forms';
import { Size, Tone } from '@wod-sdk-beta/fe/foundation/styles';
import { onMounted, onScopeDispose, shallowRef, useId, watch } from 'vue';
import { EventReviewState, type EventModel } from '../../contracts';
import { EventsFailureReason, type EventsFailure } from '../../kit/client/EventsFailure';
import { formatEventDates, formatTimestamp } from '../../kit/dates/EventDates';
import { eventTitle, formatEventPlace } from '../../kit/facts/EventFactsText';
import { useSourceRequest } from '../../kit/hooks/UseSourceRequest';
import FailureNotice from '../../kit/presentation/FailureNotice.vue';
import ReviewAttribution from './ReviewAttribution.vue';
import { EventsFailureContext, EventsLabels } from '../../kit/text/EventsLabels';
import { eventsText } from '../../kit/text/EventsMessages';
import { provideSdkLocale } from '../../kit/text/ProvideSdkLocale';

/** Renders every event of a catalog the caller owns, in every review state, with a two-step archive. */
defineOptions({ name: 'CatalogEventsTable' });

const props = withDefaults(defineProps<CatalogEventsTableProps>(), {
  locale: EventsLocale.En,
  kinds: undefined,
  pageSize: 50,
});

const emit = defineEmits<{ open: [id: string, event: EventModel]; archived: [event: EventModel] }>();

provideSdkLocale(() => props.locale);

const review = shallowRef<EventReviewState | ''>('');
const search = shallowRef('');
/* Ties the search's label to it: the field holds a clear button, so a wrapping label would name it too. */
const searchId = useId();
const text = shallowRef('');
const items = shallowRef<ReadonlyArray<EventModel>>([]);
const nextCursor = shallowRef<string | null>(null);
const confirming = shallowRef<string | null>(null);
const archiving = shallowRef<string | null>(null);
const reopening = shallowRef<string | null>(null);
/* Kept by hand: rows write side by side, and one request would drop every answer but the last. */
const archiveFailure = shallowRef<EventsFailure | null>(null);
let timer: ReturnType<typeof setTimeout> | undefined;

/** The catalog and the client the rows are of. */
const sources = [() => props.catalog, () => props.client];
const list = useSourceRequest(
  (signal, cursor: string | null) =>
    props.client.listEvents(
      props.catalog,
      {
        limit: props.pageSize,
        includeUndated: true,
        ...(review.value ? { review: review.value } : {}),
        ...(text.value ? { text: text.value } : {}),
        ...(cursor ? { cursor } : {}),
      },
      signal,
    ),
  [review, text, ...sources],
);
const failure = list.failure;

/** Reads a page of events; answers whether it was listed. */
async function load(cursor: string | null = null): Promise<boolean> {
  const page = await list.run(cursor);
  if (!page) return false;
  items.value = cursor ? [...items.value, ...page.items] : page.items;
  nextCursor.value = page.nextCursor ?? null;
  return true;
}

/** Lists again from the start for the person: once listed, an older write failure has nothing left to say. */
async function reload() {
  if (await load()) archiveFailure.value = null;
}

/** Answers later whether the table still lists the catalog, through the client, that it lists now. */
function holdSource(): () => boolean {
  const { catalog, client } = props;
  return () => props.catalog === catalog && props.client === client;
}

async function archive(event: EventModel) {
  if (confirming.value !== event.id) {
    confirming.value = event.id;
    return;
  }
  archiving.value = event.id;
  const isListed = holdSource();
  const result = await props.client.archiveEvent(props.catalog, event.id, event.revision);
  if (!isListed()) return;
  archiving.value = null;
  confirming.value = null;
  archiveFailure.value = result.ok ? null : result.failure;
  if (result.ok) {
    items.value = items.value.map((item) => (item.id === event.id ? result.value : item));
    emit('archived', result.value);
  } else if (result.failure.reason === EventsFailureReason.Conflict) void load();
}

async function reopen(event: EventModel) {
  if (!globalThis.confirm(eventsText('confirmReturnToReview', props.locale))) return;
  reopening.value = event.id;
  const isListed = holdSource();
  const result = await props.client.reopenEvent(props.catalog, event.id, event.revision);
  if (!isListed()) return;
  reopening.value = null;
  archiveFailure.value = result.ok ? null : result.failure;
  if (result.ok) {
    items.value = items.value.map((item) => (item.id === event.id ? result.value : item));
    void load();
  } else if (result.failure.reason === EventsFailureReason.Conflict) void load();
}

watch(search, (value) => {
  clearTimeout(timer);
  timer = setTimeout(() => {
    text.value = value.trim();
  }, 250);
});
watch([review, text, ...sources], () => {
  items.value = [];
  void reload();
});
// The row states and the write failure are kept by hand, so another catalog or client clears them here.
watch(sources, () => {
  archiveFailure.value = null;
  confirming.value = null;
  archiving.value = null;
  reopening.value = null;
});
onMounted(() => load());
onScopeDispose(() => clearTimeout(timer));

const reviewVariant = (state: EventReviewState) =>
  state === EventReviewState.Published
    ? InertPillVariant.Success
    : state === EventReviewState.Candidate
      ? InertPillVariant.Warning
      : state === EventReviewState.Rejected
        ? InertPillVariant.Danger
        : InertPillVariant.Neutral;
</script>

<template>
  <section class="space-y-4" aria-labelledby="catalog-events-title">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <h2 id="catalog-events-title" class="text-lg font-semibold">{{ eventsText('catalogEvents', locale) }}</h2>
      <div class="flex flex-wrap items-end gap-3">
        <div class="flex flex-col gap-1 text-sm">
          <label :for="searchId" class="text-muted-foreground">{{ eventsText('searchEvents', locale) }}</label>
          <SearchInput :id="searchId" v-model="search" name="search" autocomplete="off" />
        </div>
        <div class="flex flex-col gap-1 text-sm">
          <span class="text-muted-foreground">{{ eventsText('reviewState', locale) }}</span>
          <SelectPicker :model-value="review" name="review" @update:model-value="(key) => (review = key ?? '')">
            <SelectPickerTrigger
              width="11rem"
              :aria-label="eventsText('reviewState', locale)"
              data-test="events-review"
            >
              <SelectPickerValue />
            </SelectPickerTrigger>
            <SelectPickerContent>
              <SelectPickerItem value="" :label="eventsText('allStates', locale)" />
              <SelectPickerItem
                v-for="item in Object.values(EventReviewState)"
                :key="item"
                :value="item"
                :label="EventsLabels.review(item, locale)"
              />
            </SelectPickerContent>
          </SelectPicker>
        </div>
      </div>
    </div>
    <FailureNotice
      v-if="archiveFailure"
      :failure="archiveFailure"
      :locale="locale"
      :context="EventsFailureContext.Review"
    />
    <div :aria-busy="list.isPending.value">
      <div v-if="list.isPending.value && !items.length && !failure" class="space-y-2" aria-hidden="true">
        <SkeletonState v-for="index in 5" :key="index" class="h-10 w-full" />
      </div>
      <FailureNotice
        v-else-if="failure"
        :failure="failure"
        :locale="locale"
        :context="EventsFailureContext.Review"
        can-retry
        @retry="reload"
      />
      <p v-else-if="!items.length" class="py-8 text-center text-sm text-muted-foreground">
        {{ eventsText('noEvents', locale) }}
      </p>
      <div v-else>
        <Table>
          <TableHead>
            <TableRow>
              <TableHeaderCell>{{ eventsText('title', locale) }}</TableHeaderCell>
              <TableHeaderCell>{{ eventsText('dates', locale) }}</TableHeaderCell>
              <TableHeaderCell>{{ eventsText('place', locale) }}</TableHeaderCell>
              <TableHeaderCell>{{ eventsText('kind', locale) }}</TableHeaderCell>
              <TableHeaderCell>{{ eventsText('reviewState', locale) }}</TableHeaderCell>
              <TableHeaderCell>{{ eventsText('updated', locale) }}</TableHeaderCell>
              <TableHeaderCell />
            </TableRow>
          </TableHead>
          <TableBody>
            <TableRow v-for="item in items" :key="item.id" class="[&>td]:align-top" data-test="catalog-event-row">
              <TableCell>
                <button
                  type="button"
                  class="text-left font-medium underline-offset-4 hover:underline"
                  @click="emit('open', item.id, item)"
                >
                  {{ eventTitle(item.facts, locale) }}
                </button>
              </TableCell>
              <TableCell class="md:whitespace-nowrap">{{ formatEventDates(item, locale) }}</TableCell>
              <TableCell>{{ formatEventPlace(item.facts, locale, { showVenue: false }) }}</TableCell>
              <TableCell>{{ EventsLabels.kind(item.facts.kind, kinds, locale) }}</TableCell>
              <TableCell>
                <!-- One element, so a stacked card keeps the pills and the attribution in the value column. -->
                <div class="space-x-1">
                  <InertPill :variant="reviewVariant(item.review)">
                    {{ EventsLabels.review(item.review, locale) }}
                  </InertPill>
                  <InertPill v-if="item.pendingChanges" :variant="InertPillVariant.Info">
                    {{ eventsText('pendingChanges', locale, { count: item.pendingChanges }) }}
                  </InertPill>
                  <ReviewAttribution :event="item" :locale="locale" />
                </div>
              </TableCell>
              <TableCell class="text-xs text-muted-foreground md:whitespace-nowrap">
                {{ formatTimestamp(item.updatedAtUtc, locale) }}
              </TableCell>
              <TableCell class="text-end md:whitespace-nowrap">
                <Button
                  v-if="item.review === EventReviewState.Published"
                  :size="Size.Sm"
                  :variant="ButtonVariant.Ghost"
                  :is-loading="reopening === item.id"
                  @click="reopen(item)"
                >
                  {{ eventsText('returnToReview', locale) }}
                </Button>
                <Button
                  v-if="item.review !== EventReviewState.Archived"
                  :size="Size.Sm"
                  :variant="ButtonVariant.Ghost"
                  :tone="Tone.Danger"
                  :is-loading="archiving === item.id"
                  @click="archive(item)"
                >
                  {{ confirming === item.id ? eventsText('confirmArchive', locale) : eventsText('archive', locale) }}
                </Button>
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>
        <Button
          v-if="nextCursor"
          class="mt-3"
          :variant="ButtonVariant.Outline"
          :is-loading="list.isPending.value"
          @click="load(nextCursor)"
        >
          {{ eventsText('loadMore', locale) }}
        </Button>
      </div>
    </div>
  </section>
</template>
