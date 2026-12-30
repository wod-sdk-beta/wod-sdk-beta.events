<script lang="ts">
import type { CatalogKindModel, ReviewItemModel } from '../../contracts';
import type { EventsClient } from '../../kit/client/CreateEventsClient';
import { EventsLocale } from '../../kit/text/EventsLocale';

/** Defines props for one entry of the review queue. */
export interface ReviewItemProps {
  /** Takes the reviewer's decisions. */
  readonly client: EventsClient;

  /** Names the catalog reviewed. */
  readonly catalog: string;

  /** Holds the event and its observations. */
  readonly item: ReviewItemModel;

  /** Sets the language of the labels. */
  readonly locale?: EventsLocale;

  /** Lists the catalog's kinds, for the labels and the editor. */
  readonly kinds?: ReadonlyArray<CatalogKindModel>;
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
import { RadioField, RadioGroup, SearchInput } from '@wod-sdk-beta/fe/presentation/forms';
import { ButtonType } from '@wod-sdk-beta/fe/foundation/dom';
import { Size, Tone } from '@wod-sdk-beta/fe/foundation/styles';
import { computed, shallowRef, useId, watch } from 'vue';
import { EventReviewState, type EventFacts, type EventModel, type ObservationModel } from '../../contracts';
import type { EventsResult } from '../../kit/client/CreateEventsClient';
import { EventsFailureReason } from '../../kit/client/EventsFailure';
import { formatEventDates } from '../../kit/dates/EventDates';
import { eventTitle, formatEventPlace } from '../../kit/facts/EventFactsText';
import { useSourceRequest } from '../../kit/hooks/UseSourceRequest';
import FailureNotice from '../../kit/presentation/FailureNotice.vue';
import { EventsFailureContext, EventsLabels } from '../../kit/text/EventsLabels';
import { eventsText, type EventsMessageKey } from '../../kit/text/EventsMessages';
import { provideSdkLocale } from '../../kit/text/ProvideSdkLocale';
import { factChanges } from '../review/FactsChanges';
import { ReviewMode, type ApplyMode } from '../review/ReviewMode';
import EventSourcesPanel from './EventSourcesPanel.vue';
import ReviewAttribution from './ReviewAttribution.vue';
import ObservationEvidence from './ObservationEvidence.vue';
import ReviewFactsEditor from './ReviewFactsEditor.vue';

/** Renders one queue entry with its evidence and the reviewer's decisions on it. */
defineOptions({ name: 'ReviewItem' });

const props = withDefaults(defineProps<ReviewItemProps>(), { locale: EventsLocale.En, kinds: undefined });

const emit = defineEmits<{
  /** Fires after a decision landed, with the message to show; the queue reloads. */
  resolved: [message: EventsMessageKey];
  /** Fires when the entry changed elsewhere (409) and the queue should reload. */
  stale: [];
}>();

provideSdkLocale(() => props.locale);

const mode = shallowRef<ReviewMode>(ReviewMode.Idle);
const applyMode = (observationId: string): ApplyMode => `apply:${observationId}`;
const mergeText = shallowRef('');
const mergeTarget = shallowRef<EventModel | null>(null);
/* Ties the search's label to it: the field holds a clear button, so a wrapping label would name it too. */
const mergeSearchId = useId();

const event = computed(() => props.item.event);
const observations = computed(() => props.item.observations ?? []);
const isCandidate = computed(() => event.value.review === EventReviewState.Candidate);
const pendingChanges = computed(() => observations.value.filter((observation) => observation.proposed));
const place = computed(() => formatEventPlace(event.value.facts, props.locale));

/* Keyed by the event's id: the same entry read again keeps what its actions said. */
const sources = [() => props.catalog, () => props.item.event.id, () => props.client];
const decision = useSourceRequest(
  (_signal, decide: () => EventsResult<EventModel | ObservationModel>) => decide(),
  sources,
);
const search = useSourceRequest(
  (signal) =>
    props.client.listEvents(
      props.catalog,
      { review: EventReviewState.Published, text: mergeText.value.trim() || undefined, limit: 10 },
      signal,
    ),
  sources,
);
const isPending = decision.isPending;
/** Holds the failed decision to show; a cancelled one says nothing. */
const decisionFailure = computed(() =>
  decision.failure.value?.reason === EventsFailureReason.Cancelled ? null : decision.failure.value,
);
const searchFailure = search.failure;
const mergeResults = computed(() => (search.value.value?.items ?? []).filter((item) => item.id !== event.value.id));

async function act(decide: () => EventsResult<EventModel | ObservationModel>, message: EventsMessageKey) {
  if (await decision.run(decide)) {
    mode.value = ReviewMode.Idle;
    emit('resolved', message);
    return;
  }
  // A run left behind by another entry leaves no failure here.
  const reason = decision.failure.value?.reason;
  if (reason === EventsFailureReason.Conflict || reason === EventsFailureReason.NotFound) emit('stale');
}

const accept = (facts?: EventFacts) =>
  act(
    () =>
      props.client.acceptEvent(props.catalog, event.value.id, {
        expectedRevision: event.value.revision,
        ...(facts ? { facts } : {}),
      }),
    'accepted',
  );

function reject() {
  if (mode.value !== ReviewMode.ConfirmReject) {
    mode.value = ReviewMode.ConfirmReject;
    return;
  }
  void act(() => props.client.rejectEvent(props.catalog, event.value.id, event.value.revision), 'rejected');
}

function pickMergeTarget(id: string | null) {
  mergeTarget.value = mergeResults.value.find((target) => target.id === id) ?? null;
}

function merge() {
  const target = mergeTarget.value;
  if (!target) return;
  void act(
    () =>
      props.client.mergeEvent(props.catalog, event.value.id, {
        intoId: target.id,
        expectedRevision: event.value.revision,
        intoExpectedRevision: target.revision,
      }),
    'merged',
  );
}

const apply = (observation: ObservationModel, facts?: EventFacts) =>
  act(
    () =>
      props.client.applyChange(props.catalog, observation.id, {
        expectedRevision: event.value.revision,
        ...(facts ? { facts } : {}),
      }),
    'applied',
  );
const dismiss = (observation: ObservationModel) =>
  act(() => props.client.dismissChange(props.catalog, observation.id), 'dismissed');

function openMerge() {
  mode.value = ReviewMode.Merge;
  mergeTarget.value = null;
  void search.run();
}

// A standalone entry may be handed another event: what was opened and picked for the older one goes with it.
watch(sources, () => {
  mode.value = ReviewMode.Idle;
  mergeText.value = '';
  mergeTarget.value = null;
});
</script>

<template>
  <article
    class="space-y-4 rounded-lg border border-border p-4"
    :aria-labelledby="`review-${event.id}`"
    data-test="review-item"
  >
    <header class="space-y-1">
      <div class="flex flex-wrap items-center gap-2">
        <InertPill :variant="isCandidate ? InertPillVariant.Warning : InertPillVariant.Info">
          {{
            isCandidate
              ? EventsLabels.review(EventReviewState.Candidate, locale)
              : eventsText('pendingChanges', locale, { count: pendingChanges.length })
          }}
        </InertPill>
        <InertPill v-if="event.facts.kind" :variant="InertPillVariant.Outline">
          {{ EventsLabels.kind(event.facts.kind, kinds, locale) }}
        </InertPill>
        <span class="text-xs text-muted-foreground">r{{ event.revision }}</span>
      </div>
      <h3 :id="`review-${event.id}`" class="break-words text-base font-semibold">
        {{ eventTitle(event.facts, locale) }}
      </h3>
      <p class="text-sm font-medium">{{ formatEventDates(event, locale) }}</p>
      <p v-if="place" class="text-sm text-muted-foreground">{{ place }}</p>
      <ReviewAttribution :event="event" :locale="locale" />
    </header>

    <FailureNotice
      v-if="decisionFailure"
      :failure="decisionFailure"
      :locale="locale"
      :context="EventsFailureContext.Review"
    />
    <FailureNotice
      v-if="searchFailure"
      :failure="searchFailure"
      :locale="locale"
      :context="EventsFailureContext.Review"
    />

    <EventSourcesPanel
      :client="client"
      :catalog="catalog"
      :event="event"
      :locale="locale"
      @split="emit('resolved', 'split')"
      @stale="emit('stale')"
    />

    <template v-if="isCandidate">
      <div class="flex flex-wrap gap-2">
        <Button
          :size="Size.Sm"
          :is-loading="isPending && mode === ReviewMode.Idle"
          :is-disabled="isPending"
          @click="accept()"
        >
          {{ eventsText('accept', locale) }}
        </Button>
        <Button
          :size="Size.Sm"
          :variant="ButtonVariant.Outline"
          :is-disabled="isPending"
          @click="mode = ReviewMode.AcceptEdit"
        >
          {{ eventsText('acceptWithEdits', locale) }}
        </Button>
        <Button :size="Size.Sm" :variant="ButtonVariant.Outline" :is-disabled="isPending" @click="openMerge">
          {{ eventsText('mergeInto', locale) }}
        </Button>
        <Button
          :size="Size.Sm"
          :variant="ButtonVariant.Ghost"
          :tone="Tone.Danger"
          :is-disabled="isPending"
          @click="reject"
        >
          {{ mode === ReviewMode.ConfirmReject ? eventsText('confirmReject', locale) : eventsText('reject', locale) }}
        </Button>
      </div>
      <ReviewFactsEditor
        v-if="mode === ReviewMode.AcceptEdit"
        :facts="event.facts"
        :submit-label="eventsText('accept', locale)"
        :locale="locale"
        :kinds="kinds"
        :is-pending="isPending"
        @submit="accept"
        @cancel="mode = ReviewMode.Idle"
      />
      <div
        v-if="mode === ReviewMode.Merge"
        class="flex flex-col gap-3 rounded-md border border-border p-3"
        data-test="merge-panel"
      >
        <form class="flex flex-wrap items-end gap-2" @submit.prevent="search.run()">
          <div class="flex flex-1 flex-col gap-1 text-sm">
            <label :for="mergeSearchId" class="text-muted-foreground">{{ eventsText('mergeSearch', locale) }}</label>
            <SearchInput :id="mergeSearchId" v-model="mergeText" name="merge-search" autocomplete="off" />
          </div>
          <Button :type="ButtonType.Submit" :size="Size.Sm" :variant="ButtonVariant.Outline">
            {{ eventsText('refresh', locale) }}
          </Button>
        </form>
        <RadioGroup
          name="merge-target"
          :model-value="mergeTarget?.id ?? null"
          :aria-label="eventsText('merge', locale)"
          @update:model-value="pickMergeTarget"
        >
          <RadioField v-for="target in mergeResults" :key="target.id" :value="target.id" wrapper-class="items-center">
            <template #label>
              <span>{{ eventTitle(target.facts, locale) }}</span>
              <span class="font-normal text-muted-foreground"> · {{ formatEventDates(target, locale) }}</span>
            </template>
          </RadioField>
        </RadioGroup>
        <div class="flex gap-2">
          <Button :size="Size.Sm" :is-disabled="!mergeTarget || isPending" :is-loading="isPending" @click="merge">
            {{ eventsText('merge', locale) }}
          </Button>
          <Button :size="Size.Sm" :variant="ButtonVariant.Ghost" @click="mode = ReviewMode.Idle">
            {{ eventsText('cancel', locale) }}
          </Button>
        </div>
      </div>
      <div v-if="observations.length" class="space-y-2">
        <h4 class="text-sm font-medium">{{ eventsText('evidence', locale) }}</h4>
        <ObservationEvidence
          v-for="observation in observations"
          :key="observation.id"
          :observation="observation"
          :locale="locale"
        />
      </div>
    </template>

    <template v-else>
      <section
        v-for="observation in observations"
        :key="observation.id"
        class="space-y-3 rounded-md bg-muted/40 p-3"
        data-test="pending-change"
      >
        <h4 class="text-sm font-medium">{{ eventsText('changedFields', locale) }}</h4>
        <Table v-if="observation.proposed && factChanges(event.facts, observation.proposed, locale).length">
          <TableHead>
            <TableRow>
              <TableHeaderCell />
              <TableHeaderCell>{{ eventsText('current', locale) }}</TableHeaderCell>
              <TableHeaderCell>
                {{ eventsText('proposedValue', locale) }} ({{ eventsText('sourceEvidence', locale) }})
              </TableHeaderCell>
            </TableRow>
          </TableHead>
          <TableBody>
            <TableRow
              v-for="change in factChanges(event.facts, observation.proposed, locale)"
              :key="change.key"
              class="[&>*]:align-top"
            >
              <TableHeaderCell scope="row" class="font-mono text-xs font-normal">
                {{ change.key }}
              </TableHeaderCell>
              <TableCell class="whitespace-pre-line break-words">{{ change.current }}</TableCell>
              <TableCell class="whitespace-pre-line break-words">{{ change.proposed }}</TableCell>
            </TableRow>
          </TableBody>
        </Table>
        <p v-else class="text-sm text-muted-foreground">{{ eventsText('noChangedFields', locale) }}</p>
        <div class="flex flex-wrap gap-2">
          <Button :size="Size.Sm" :is-disabled="isPending" @click="apply(observation)">
            {{ eventsText('apply', locale) }}
          </Button>
          <Button
            v-if="observation.proposed"
            :size="Size.Sm"
            :variant="ButtonVariant.Outline"
            :is-disabled="isPending"
            @click="mode = applyMode(observation.id)"
          >
            {{ eventsText('applyWithEdits', locale) }}
          </Button>
          <Button :size="Size.Sm" :variant="ButtonVariant.Ghost" :is-disabled="isPending" @click="dismiss(observation)">
            {{ eventsText('dismiss', locale) }}
          </Button>
        </div>
        <ReviewFactsEditor
          v-if="observation.proposed && mode === applyMode(observation.id)"
          :facts="observation.proposed"
          :submit-label="eventsText('apply', locale)"
          :locale="locale"
          :kinds="kinds"
          :is-pending="isPending"
          @submit="(facts) => apply(observation, facts)"
          @cancel="mode = ReviewMode.Idle"
        />
        <ObservationEvidence :observation="observation" :locale="locale" :show-proposed="false" />
      </section>
    </template>
  </article>
</template>
