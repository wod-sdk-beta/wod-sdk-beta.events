<script lang="ts">
import type { CatalogKindModel, EventFacts } from '../../contracts';
import { EventsLocale } from '../../kit/text/EventsLocale';

/** Defines props for the editor of reviewed facts. */
export interface ReviewFactsEditorProps {
  /** Holds the facts the edit starts from: the candidate's, or the pending change's proposal. */
  readonly facts: EventFacts;

  /** Names the submit button. */
  readonly submitLabel: string;

  /** Sets the language of the labels. */
  readonly locale?: EventsLocale;

  /** Lists the catalog's kinds. */
  readonly kinds?: ReadonlyArray<CatalogKindModel>;

  /** Whether the decision is being written. */
  readonly isPending?: boolean;
}
</script>

<script setup lang="ts">
import { Button, ButtonVariant } from '@wod-sdk-beta/fe/presentation/actions';
import { ButtonType } from '@wod-sdk-beta/fe/foundation/dom';
import { Size } from '@wod-sdk-beta/fe/foundation/styles';
import { shallowRef } from 'vue';
import { eventFactsDraft, validateEventFactsDraft, type EventFactsDraft } from '../../kit/facts/EventFactsDraft';
import EventFactsFields from '../../kit/presentation/EventFactsFields.vue';
import { eventsText, type EventsMessageKey } from '../../kit/text/EventsMessages';
import { provideSdkLocale } from '../../kit/text/ProvideSdkLocale';

/** Renders the facts a reviewer accepts or applies; facts it does not show pass through unchanged. */
defineOptions({ name: 'ReviewFactsEditor' });

const props = withDefaults(defineProps<ReviewFactsEditorProps>(), {
  locale: EventsLocale.En,
  kinds: undefined,
  isPending: false,
});

const emit = defineEmits<{ submit: [facts: EventFacts]; cancel: [] }>();

provideSdkLocale(() => props.locale);

const draft = shallowRef<EventFactsDraft>(eventFactsDraft(props.facts, props.locale));
const problems = shallowRef<ReadonlyArray<EventsMessageKey>>([]);

function submit() {
  const checked = validateEventFactsDraft(draft.value, props.facts);
  problems.value = checked.problems;
  if (checked.facts) emit('submit', checked.facts);
}
</script>

<template>
  <form class="grid gap-4 rounded-md border border-border p-3" novalidate @submit.prevent="submit">
    <EventFactsFields v-model="draft" :locale="locale" :kinds="kinds" has-status :is-disabled="isPending" />
    <ul v-if="problems.length" class="list-disc pl-5 text-sm text-destructive" role="alert">
      <li v-for="problem in problems" :key="problem">{{ eventsText(problem, locale) }}</li>
    </ul>
    <div class="flex flex-wrap gap-2">
      <Button :type="ButtonType.Submit" :size="Size.Sm" :is-loading="isPending">{{ submitLabel }}</Button>
      <Button
        :type="ButtonType.Button"
        :size="Size.Sm"
        :variant="ButtonVariant.Ghost"
        :is-disabled="isPending"
        @click="emit('cancel')"
      >
        {{ eventsText('cancel', locale) }}
      </Button>
    </div>
  </form>
</template>
