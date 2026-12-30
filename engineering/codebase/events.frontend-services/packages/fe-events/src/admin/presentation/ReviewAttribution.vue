<script lang="ts">
import type { EventModel } from '../../contracts';
import { EventsLocale } from '../../kit/text/EventsLocale';

/** Defines props for the line saying who reviewed an event. */
export interface ReviewAttributionProps {
  /** Holds the event reviewed. */
  readonly event: EventModel;

  /** Sets the language of the line. */
  readonly locale?: EventsLocale;
}

/** Refers to the reviewer prefix of an automatic acceptance. */
const ClassifierReviewer = 'classifier';
</script>

<script setup lang="ts">
import { computed } from 'vue';
import { EventReviewState } from '../../contracts';
import { eventsText } from '../../kit/text/EventsMessages';

/** Renders who reviewed an event and why: an auto-acceptance, a person's review or a held candidate's reason. */
defineOptions({ name: 'ReviewAttribution' });

const props = withDefaults(defineProps<ReviewAttributionProps>(), { locale: EventsLocale.En });

const line = computed(() => {
  const { reviewedBy, reviewReason, review } = props.event;
  const reason = reviewReason?.trim() ?? '';
  if (review === EventReviewState.Candidate) return reason ? eventsText('heldReason', props.locale, { reason }) : '';
  if (!reviewedBy) return '';
  const separator = reviewedBy.indexOf(':');
  const kind = separator < 0 ? '' : reviewedBy.slice(0, separator);
  const name = separator < 0 ? reviewedBy : reviewedBy.slice(separator + 1);
  const who =
    kind === ClassifierReviewer
      ? eventsText('autoAcceptedBy', props.locale, { name })
      : eventsText('reviewedBy', props.locale, { name });
  return reason ? `${who} — ${reason}` : who;
});
</script>

<template>
  <p v-if="line" class="text-xs text-muted-foreground" data-test="review-attribution">{{ line }}</p>
</template>
