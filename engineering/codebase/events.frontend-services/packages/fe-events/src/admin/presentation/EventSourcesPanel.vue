<script lang="ts">
import type { EventModel } from '../../contracts';
import type { EventsClient } from '../../kit/client/CreateEventsClient';
import { EventsLocale } from '../../kit/text/EventsLocale';

/** Defines props for the panel of an event's sources. */
export interface EventSourcesPanelProps {
  /** Splits a source off. */
  readonly client: EventsClient;

  /** Names the catalog the event is in. */
  readonly catalog: string;

  /** Holds the event whose sources are listed. */
  readonly event: EventModel;

  /** Sets the language of the labels. */
  readonly locale?: EventsLocale;
}
</script>

<script setup lang="ts">
import { UrlExtensions } from '@wod-sdk-beta/fe/foundation/dom';
import { Button, ButtonVariant } from '@wod-sdk-beta/fe/presentation/actions';
import { InertPill, InertPillVariant } from '@wod-sdk-beta/fe/presentation/display';
import { Size, Tone } from '@wod-sdk-beta/fe/foundation/styles';
import { computed, shallowRef, watch } from 'vue';
import { EventReviewState, EventSourceKind, EventSourceState, type EventSourceModel } from '../../contracts';
import { EventsFailureReason } from '../../kit/client/EventsFailure';
import { formatTimestamp } from '../../kit/dates/EventDates';
import { sourceLabel } from '../../kit/facts/EventSources';
import { useSourceRequest } from '../../kit/hooks/UseSourceRequest';
import FailureNotice from '../../kit/presentation/FailureNotice.vue';
import { EventsFailureContext, EventsLabels } from '../../kit/text/EventsLabels';
import { eventsText } from '../../kit/text/EventsMessages';
import { provideSdkLocale } from '../../kit/text/ProvideSdkLocale';

/** Renders the sources behind an event that holds more than one, and splits one off for a reviewer. */
defineOptions({ name: 'EventSourcesPanel' });

const props = withDefaults(defineProps<EventSourcesPanelProps>(), { locale: EventsLocale.En });

const emit = defineEmits<{
  /** Fires after a split landed, with the new candidate; the host reloads. */
  split: [candidate: EventModel];
  /** Fires when the event changed elsewhere (409, 404) and the host should reload it. */
  stale: [];
}>();

provideSdkLocale(() => props.locale);

const confirming = shallowRef<string | null>(null);
/* Keyed by the event's id: the same event read again keeps what its split said. */
const sources = [() => props.catalog, () => props.event.id, () => props.client];
const splitting = useSourceRequest(
  (_signal, source: EventSourceModel) =>
    props.client.splitSource(props.catalog, props.event.id, {
      kind: source.kind,
      sourceId: source.id,
      expectedRevision: props.event.revision,
    }),
  sources,
);
const isPending = splitting.isPending;
/** Holds the failed split to show; a cancelled one says nothing. */
const failure = computed(() =>
  splitting.failure.value?.reason === EventsFailureReason.Cancelled ? null : splitting.failure.value,
);

const key = (source: EventSourceModel) => `${source.kind}/${source.id}`;
const rows = computed(() =>
  (props.event.sources ?? []).map((source) => ({
    source,
    key: key(source),
    label: sourceLabel(source) ?? eventsText('unnamedSource', props.locale),
    url: UrlExtensions.safeWeb(source.url),
  })),
);
const canSplit = computed(() => {
  const { review } = props.event;
  const isOpen = review === EventReviewState.Candidate || review === EventReviewState.Published;
  return isOpen && rows.value.length > 1;
});
const stateVariant = (state: EventSourceState) =>
  state === EventSourceState.Gone
    ? InertPillVariant.Danger
    : state === EventSourceState.Suspect || state === EventSourceState.Unmatched
      ? InertPillVariant.Warning
      : InertPillVariant.Neutral;

async function split(source: EventSourceModel) {
  if (confirming.value !== key(source)) {
    confirming.value = key(source);
    return;
  }
  const candidate = await splitting.run(source);
  // Left behind by another event: nothing on screen is this call's.
  if (!candidate && !splitting.failure.value) return;
  confirming.value = null;
  if (candidate) {
    emit('split', candidate);
    return;
  }
  const reason = splitting.failure.value?.reason;
  if (reason === EventsFailureReason.Conflict || reason === EventsFailureReason.NotFound) emit('stale');
}

// The confirmation is the reader's, not the request's: another event starts unconfirmed.
watch(sources, () => (confirming.value = null));
</script>

<template>
  <section
    v-if="rows.length > 1"
    class="space-y-2"
    aria-labelledby="event-sources-panel-title"
    data-test="event-sources"
  >
    <h4 id="event-sources-panel-title" class="text-sm font-medium">{{ eventsText('sources', locale) }}</h4>
    <FailureNotice v-if="failure" :failure="failure" :locale="locale" :context="EventsFailureContext.Review" />
    <ul class="space-y-2 text-sm">
      <li v-for="row in rows" :key="row.key" class="space-y-1" data-test="event-source-row">
        <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
          <a v-if="row.url" :href="row.url" target="_blank" rel="noopener noreferrer" class="font-medium underline">
            {{ row.label }}
          </a>
          <span v-else class="font-medium">{{ row.label }}</span>
          <InertPill v-if="row.source.state" :variant="stateVariant(row.source.state)">
            {{ EventsLabels.sourceState(row.source.state, locale) }}
          </InertPill>
          <InertPill v-if="row.source.matchedBy" :variant="InertPillVariant.Info" data-test="source-matched">
            {{ eventsText('matchedByRule', locale) }}
          </InertPill>
          <span class="text-xs text-muted-foreground">
            {{ eventsText('firstSeen', locale) }} {{ formatTimestamp(row.source.firstSeenAtUtc, locale) }}
          </span>
          <Button
            v-if="canSplit && row.source.kind !== EventSourceKind.Import"
            :size="Size.Sm"
            :variant="ButtonVariant.Ghost"
            :tone="Tone.Danger"
            :is-loading="isPending && confirming === row.key"
            :is-disabled="isPending"
            @click="split(row.source)"
          >
            {{ confirming === row.key ? eventsText('confirmSplitSource', locale) : eventsText('splitSource', locale) }}
          </Button>
        </div>
        <p v-if="confirming === row.key" class="text-xs text-muted-foreground">
          {{ eventsText('splitSourceNote', locale) }}
        </p>
      </li>
    </ul>
  </section>
</template>
