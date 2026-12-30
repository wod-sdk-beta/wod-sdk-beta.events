<script lang="ts">
import type { CatalogKindModel } from '../../contracts';
import type { EventsClient } from '../../kit/client/CreateEventsClient';
import { EventsLocale } from '../../kit/text/EventsLocale';

/** Defines props for the reviewer's queue. */
export interface ReviewQueueProps {
  /** Lists the queue and takes the decisions. */
  readonly client: EventsClient;

  /** Names the catalog reviewed. */
  readonly catalog: string;

  /** Sets the language of the labels. */
  readonly locale?: EventsLocale;

  /** Lists the catalog's kinds, for the labels and the editor. */
  readonly kinds?: ReadonlyArray<CatalogKindModel>;

  /** Sets how many entries one page holds. */
  readonly pageSize?: number;
}
</script>

<script setup lang="ts">
import { Button, ButtonVariant, RefreshButton } from '@wod-sdk-beta/fe/presentation/actions';
import { SkeletonState } from '@wod-sdk-beta/fe/presentation/feedback';
import { onMounted, shallowRef, watch } from 'vue';
import type { ReviewItemModel, ReviewPage } from '../../contracts';
import { useSourceRequest } from '../../kit/hooks/UseSourceRequest';
import FailureNotice from '../../kit/presentation/FailureNotice.vue';
import { EventsFailureContext } from '../../kit/text/EventsLabels';
import { eventsText, type EventsMessageKey } from '../../kit/text/EventsMessages';
import { provideSdkLocale } from '../../kit/text/ProvideSdkLocale';
import ReviewItem from './ReviewItem.vue';

/** Renders the reviewer's queue: candidates and published events with pending source changes, oldest first. */
defineOptions({ name: 'ReviewQueue' });

const props = withDefaults(defineProps<ReviewQueueProps>(), {
  locale: EventsLocale.En,
  kinds: undefined,
  pageSize: 20,
});

provideSdkLocale(() => props.locale);

const items = shallowRef<ReadonlyArray<ReviewItemModel>>([]);
const nextCursor = shallowRef<string | null>(null);
const notice = shallowRef<EventsMessageKey | null>(null);
const list = useSourceRequest(
  (signal, cursor: string | null) =>
    props.client.listReview(props.catalog, { limit: props.pageSize, ...(cursor ? { cursor } : {}) }, signal),
  [() => props.catalog, () => props.client],
);

const failure = list.failure;

async function load(cursor: string | null = null) {
  const page: ReviewPage | null = await list.run(cursor);
  if (!page) return;
  items.value = cursor ? [...items.value, ...page.items] : page.items;
  nextCursor.value = page.nextCursor ?? null;
}

function resolved(message: EventsMessageKey) {
  notice.value = message;
  void load();
}

onMounted(() => load());
watch([() => props.catalog, () => props.client], () => {
  items.value = [];
  notice.value = null;
  void load();
});
</script>

<template>
  <section class="space-y-4" aria-labelledby="review-queue-title">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h2 id="review-queue-title" class="text-lg font-semibold">{{ eventsText('reviewQueue', locale) }}</h2>
      <RefreshButton
        :variant="ButtonVariant.Ghost"
        :is-refreshing="list.isPending.value"
        :label="eventsText('refresh', locale)"
        @click="load()"
      />
    </div>
    <p v-if="notice" class="rounded-md bg-success-soft px-3 py-2 text-sm text-success-soft-foreground" role="status">
      {{ eventsText(notice, locale) }}
    </p>
    <div class="space-y-4" :aria-busy="list.isPending.value">
      <div v-if="list.isPending.value && !items.length && !failure" class="space-y-3">
        <span role="status" class="sr-only">{{ eventsText('loading', locale) }}</span>
        <div class="space-y-3" aria-hidden="true">
          <SkeletonState v-for="index in 3" :key="index" class="h-32 w-full" />
        </div>
      </div>
      <FailureNotice
        v-else-if="failure"
        :failure="failure"
        :locale="locale"
        :context="EventsFailureContext.Review"
        can-retry
        @retry="load()"
      />
      <template v-else>
        <ReviewItem
          v-for="item in items"
          :key="`${item.event.id}-${item.event.revision}`"
          :client="client"
          :catalog="catalog"
          :item="item"
          :locale="locale"
          :kinds="kinds"
          @resolved="resolved"
          @stale="load()"
        />
        <p v-if="!items.length && !list.isPending.value" class="py-8 text-center text-sm text-muted-foreground">
          {{ eventsText('nothingToReview', locale) }}
        </p>
        <Button
          v-if="nextCursor"
          :variant="ButtonVariant.Outline"
          :is-loading="list.isPending.value"
          @click="load(nextCursor)"
        >
          {{ eventsText('loadMore', locale) }}
        </Button>
      </template>
    </div>
  </section>
</template>
