<script lang="ts">
import { DeadlineKind, type WorkflowStageModel } from '../../contracts';
import type { EventsClient } from '../client/CreateEventsClient';
import { EventsLocale } from '../text/EventsLocale';

/** Defines props for the list of the nearest deadlines. */
export interface EventsDeadlinesProps {
  /** Reads the organization's tracking summary. */
  readonly client: EventsClient;

  /** Names the catalog whose events the deadlines belong to. */
  readonly catalog: string;

  /** Sets the language of the labels. */
  readonly locale?: EventsLocale;

  /** Sets the person's calendar day, `YYYY-MM-DD`; the browser's by default. */
  readonly today?: string;

  /** Lists the organization's workflow stages, to label each deadline's stage. */
  readonly stages?: ReadonlyArray<WorkflowStageModel>;

  /** Lists the deadline kinds to show; every kind when absent. */
  readonly deadlineKinds?: ReadonlyArray<DeadlineKind>;

  /** Builds an event's page link; each title emits `open` on a plain click either way. */
  readonly eventHref?: (id: string) => string;
}
</script>

<script setup lang="ts">
import { PressExtensions } from '@wod-sdk-beta/fe/foundation/dom';
import { InertPill, InertPillVariant } from '@wod-sdk-beta/fe/presentation/display';
import { SkeletonState } from '@wod-sdk-beta/fe/presentation/feedback';
import { computed, onMounted, watch } from 'vue';
import type { UpcomingDeadlineModel } from '../../contracts';
import {
  DeadlineTone,
  daysLeftLabel,
  deadlineDaysLeft,
  deadlineTone,
  formatEventWhen,
  localIsoDate,
} from '../dates/EventDates';
import { useSourceRequest } from '../hooks/UseSourceRequest';
import { EventsLabels } from '../text/EventsLabels';
import { pickText } from '../text/EventsLocale';
import { eventsText } from '../text/EventsMessages';
import FailureNotice from './FailureNotice.vue';

/** Renders the nearest open deadlines of the catalog's events, soonest first. */
defineOptions({ name: 'EventsDeadlines' });

const props = withDefaults(defineProps<EventsDeadlinesProps>(), {
  locale: EventsLocale.En,
  today: undefined,
  stages: undefined,
  deadlineKinds: undefined,
  eventHref: undefined,
});

const emit = defineEmits<{ open: [eventId: string] }>();

const day = computed(() => props.today ?? localIsoDate());
const kindsKey = () => JSON.stringify(props.deadlineKinds ?? []);
const sources = [() => props.catalog, day, () => props.client, kindsKey];
const summary = useSourceRequest(
  (signal) =>
    props.client.getTrackingSummary(
      props.catalog,
      props.deadlineKinds?.length ? { today: day.value, deadlineKinds: props.deadlineKinds } : day.value,
      signal,
    ),
  sources,
);
const deadlines = computed(() => summary.value.value?.upcomingDeadlines ?? []);
const failure = summary.failure;
const daysLeft = (item: UpcomingDeadlineModel) => deadlineDaysLeft(item.deadline, day.value);
const when = (item: UpcomingDeadlineModel) =>
  item.deadline.kind === DeadlineKind.Application
    ? eventsText('applyBy', props.locale, { date: formatEventWhen(item.deadline.at, props.locale) })
    : `${EventsLabels.deadline(item.deadline.kind, props.locale)}: ${formatEventWhen(item.deadline.at, props.locale)}`;

function follow(event: MouseEvent, id: string) {
  if (!PressExtensions.isPlainClick(event)) return;
  event.preventDefault();
  emit('open', id);
}

onMounted(() => summary.run());
watch(sources, () => summary.run());
defineExpose({ reload: () => summary.run() });
</script>

<template>
  <section class="space-y-3 rounded-lg border border-border p-4" aria-labelledby="events-deadlines-title">
    <h2 id="events-deadlines-title" class="text-base font-semibold">{{ eventsText('nextDeadlines', locale) }}</h2>
    <div class="min-h-16" :aria-busy="summary.isPending.value">
      <div v-if="summary.isPending.value && !summary.value.value && !failure" class="space-y-2" aria-hidden="true">
        <SkeletonState v-for="index in 3" :key="index" class="h-5 w-full" />
      </div>
      <FailureNotice v-else-if="failure" :failure="failure" :locale="locale" can-retry @retry="summary.run()" />
      <p v-else-if="!deadlines.length" class="text-sm text-muted-foreground">{{ eventsText('noDeadlines', locale) }}</p>
      <ol v-else class="space-y-2">
        <li
          v-for="item in deadlines"
          :key="`${item.eventId}-${item.deadline.kind}-${item.deadline.at.value}`"
          class="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm"
          data-test="deadline"
        >
          <a
            v-if="eventHref"
            :href="eventHref(item.eventId)"
            class="font-medium underline-offset-4 hover:underline"
            @click="follow($event, item.eventId)"
            v-text="pickText(item.title, locale)"
          ></a>
          <button
            v-else
            type="button"
            class="font-medium underline-offset-4 hover:underline"
            @click="emit('open', item.eventId)"
          >
            {{ pickText(item.title, locale) }}
          </button>
          <span class="text-muted-foreground" data-test="deadline-when">{{ when(item) }}</span>
          <span
            v-if="daysLeft(item) !== null"
            :data-tone="deadlineTone(daysLeft(item) ?? 0)"
            :class="{ 'text-destructive': deadlineTone(daysLeft(item) ?? 0) === DeadlineTone.Urgent }"
          >
            {{ daysLeftLabel(daysLeft(item) ?? 0, locale) }}
          </span>
          <InertPill :variant="InertPillVariant.Primary">
            {{ EventsLabels.stage(item.stage, stages, locale) }}
          </InertPill>
        </li>
      </ol>
    </div>
  </section>
</template>
