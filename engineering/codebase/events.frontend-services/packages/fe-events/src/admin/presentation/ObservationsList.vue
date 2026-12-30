<script lang="ts">
import { ObservationState } from '../../contracts';
import type { EventsClient } from '../../kit/client/CreateEventsClient';
import { EventsLocale } from '../../kit/text/EventsLocale';

/** Defines props for the list of a catalog's observations. */
export interface ObservationsListProps {
  /** Lists the observations. */
  readonly client: EventsClient;

  /** Names the catalog listed. */
  readonly catalog: string;

  /** Sets the language of the labels. */
  readonly locale?: EventsLocale;

  /** Sets the state shown first; all states when empty. */
  readonly initialState?: ObservationState | '';

  /** Narrows the list to one event's observations. */
  readonly eventId?: string;

  /** Sets how many observations one page holds. */
  readonly pageSize?: number;
}
</script>

<script setup lang="ts">
import { Button, ButtonVariant, RefreshButton } from '@wod-sdk-beta/fe/presentation/actions';
import { SkeletonState } from '@wod-sdk-beta/fe/presentation/feedback';
import { onMounted, shallowRef, watch } from 'vue';
import type { ObservationModel, ObservationPage } from '../../contracts';
import { useSourceRequest } from '../../kit/hooks/UseSourceRequest';
import FailureNotice from '../../kit/presentation/FailureNotice.vue';
import { EventsFailureContext, EventsLabels } from '../../kit/text/EventsLabels';
import { eventsText } from '../../kit/text/EventsMessages';
import { provideSdkLocale } from '../../kit/text/ProvideSdkLocale';
import ObservationEvidence from './ObservationEvidence.vue';

/** Renders a catalog's observations with their evidence, filtered by what intake did with them. */
defineOptions({ name: 'ObservationsList' });

const props = withDefaults(defineProps<ObservationsListProps>(), {
  locale: EventsLocale.En,
  initialState: '',
  eventId: undefined,
  pageSize: 50,
});

provideSdkLocale(() => props.locale);

/** Orders the filters: everything, then quarantined, then the rest of the contract's states. */
const filters: ReadonlyArray<ObservationState | ''> = [
  '',
  ObservationState.Quarantined,
  ObservationState.Pending,
  ObservationState.Recorded,
  ObservationState.Applied,
  ObservationState.Accepted,
  ObservationState.Dismissed,
  ObservationState.Superseded,
  ObservationState.Ignored,
];

const state = shallowRef<ObservationState | ''>(props.initialState);
const items = shallowRef<ReadonlyArray<ObservationModel>>([]);
const nextCursor = shallowRef<string | null>(null);
const list = useSourceRequest(
  (signal, cursor: string | null) =>
    props.client.listObservations(
      props.catalog,
      {
        limit: props.pageSize,
        ...(state.value ? { state: state.value } : {}),
        ...(props.eventId ? { eventId: props.eventId } : {}),
        ...(cursor ? { cursor } : {}),
      },
      signal,
    ),
  [state, () => props.catalog, () => props.eventId, () => props.client],
);

const failure = list.failure;

async function load(cursor: string | null = null) {
  const page: ObservationPage | null = await list.run(cursor);
  if (!page) return;
  items.value = cursor ? [...items.value, ...page.items] : page.items;
  nextCursor.value = page.nextCursor ?? null;
}

onMounted(() => load());
watch([state, () => props.catalog, () => props.eventId, () => props.client], () => {
  items.value = [];
  void load();
});
</script>

<template>
  <section class="space-y-4" aria-labelledby="observations-title">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h2 id="observations-title" class="text-lg font-semibold">{{ eventsText('observations', locale) }}</h2>
      <RefreshButton
        :variant="ButtonVariant.Ghost"
        :is-refreshing="list.isPending.value"
        :label="eventsText('refresh', locale)"
        @click="load()"
      />
    </div>
    <div class="flex flex-wrap gap-2" role="group" :aria-label="eventsText('state', locale)">
      <button
        v-for="filter in filters"
        :key="filter || 'all'"
        type="button"
        class="rounded-full border px-3 py-1 text-xs"
        :class="[
          state === filter ? 'border-primary bg-primary-soft text-primary-soft-foreground' : 'border-border',
          filter === ObservationState.Quarantined && state !== filter ? 'border-destructive/50 text-destructive' : '',
        ]"
        :aria-pressed="state === filter ? 'true' : 'false'"
        :data-filter="filter || 'all'"
        @click="state = filter"
      >
        {{ filter ? EventsLabels.observation(filter, locale) : eventsText('all', locale) }}
      </button>
    </div>
    <div class="space-y-3" :aria-busy="list.isPending.value">
      <div v-if="list.isPending.value && !items.length && !failure" class="space-y-3" aria-hidden="true">
        <SkeletonState v-for="index in 3" :key="index" class="h-24 w-full" />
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
        <ObservationEvidence v-for="item in items" :key="item.id" :observation="item" :locale="locale" />
        <p v-if="!items.length && !list.isPending.value" class="py-8 text-center text-sm text-muted-foreground">
          {{ eventsText('noObservations', locale) }}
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
