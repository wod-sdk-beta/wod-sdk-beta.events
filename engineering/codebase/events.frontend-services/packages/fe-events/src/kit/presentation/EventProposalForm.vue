<script lang="ts">
import type { CatalogKindModel, TrackingSpec } from '../../contracts';
import type { EventsClient } from '../client/CreateEventsClient';
import type { EventRegion } from '../facts/EventRegions';
import { EventsLocale } from '../text/EventsLocale';

/** Defines props for the form that proposes an event. */
export interface EventProposalFormProps {
  /** Writes the proposal, and its tracking when one is asked for. */
  readonly client: EventsClient;

  /** Names the catalog the event goes to. */
  readonly catalog: string;

  /** Sets the language of the labels. */
  readonly locale?: EventsLocale;

  /** Lists the catalog's kinds. */
  readonly kinds?: ReadonlyArray<CatalogKindModel>;

  /** Holds the tracking written after the event is created; none by default. */
  readonly initialTracking?: TrackingSpec;

  /** Names the tracking field "Where it was found" is also stored in, with `initialTracking`. */
  readonly sourceField?: string;

  /** Shows the application deadline. */
  readonly hasDeadline?: boolean;

  /** Shows "Where it was found". */
  readonly hasFoundAt?: boolean;

  /** Lists the consumer's regions: the form shows the scope the country derives. */
  readonly regions?: ReadonlyArray<EventRegion>;

  /** Marks the catalog private, so the event publishes at once: the button reads "Add event". */
  readonly isPrivateCatalog?: boolean;
}
</script>

<script setup lang="ts">
import { useAbortableRequest } from '@wod-sdk-beta/fe/foundation/async';
import { Button, ButtonVariant } from '@wod-sdk-beta/fe/presentation/actions';
import { ButtonType } from '@wod-sdk-beta/fe/foundation/dom';
import { shallowRef, useTemplateRef } from 'vue';
import type { EventModel, JsonValue, TrackingModel } from '../../contracts';
import { eventFactsDraft, validateEventFactsDraft, type EventFactsDraft } from '../facts/EventFactsDraft';
import { FormExtensions } from '../forms/FormExtensions';
import { eventsText, type EventsMessageKey } from '../text/EventsMessages';
import { provideSdkLocale } from '../text/ProvideSdkLocale';
import EventFactsFields from './EventFactsFields.vue';
import FailureNotice from './FailureNotice.vue';

/** Renders the form a member proposes an event with. */
defineOptions({ name: 'EventProposalForm' });

const props = withDefaults(defineProps<EventProposalFormProps>(), {
  locale: EventsLocale.En,
  kinds: undefined,
  initialTracking: undefined,
  sourceField: undefined,
  hasDeadline: false,
  hasFoundAt: false,
  regions: undefined,
  isPrivateCatalog: false,
});

const emit = defineEmits<{
  /** Fires with the created event and its tracking, null when none was asked for or its write failed. */
  proposed: [event: EventModel, tracking: TrackingModel | null];
  cancel: [];
}>();

provideSdkLocale(() => props.locale);
const form = useTemplateRef<HTMLFormElement>('form');

const draft = shallowRef<EventFactsDraft>(eventFactsDraft(undefined, props.locale));
const problems = shallowRef<ReadonlyArray<EventsMessageKey>>([]);
const propose = useAbortableRequest((signal, spec: Parameters<EventsClient['proposeEvent']>[1]) =>
  props.client.proposeEvent(props.catalog, spec, signal),
);
const track = useAbortableRequest((signal, eventId: string, spec: TrackingSpec) =>
  props.client.putTracking(props.catalog, eventId, spec, signal),
);

function trackingSpec(foundAt: string): TrackingSpec | null {
  if (!props.initialTracking) return null;
  const base = props.initialTracking.fields;
  const fields: JsonValue | undefined =
    props.sourceField && foundAt
      ? { ...(base && typeof base === 'object' && !Array.isArray(base) ? base : {}), [props.sourceField]: foundAt }
      : base;
  return { ...props.initialTracking, ...(fields !== undefined ? { fields } : {}), expectedRevision: null };
}

async function submit() {
  if (form.value && !FormExtensions.checkReadable(form.value)) return;
  const checked = validateEventFactsDraft(draft.value);
  problems.value = checked.problems;
  if (!checked.facts) return;
  const foundAt = draft.value.foundAt.trim();
  const event = await propose.run({ facts: checked.facts });
  if (!event) return;
  const spec = trackingSpec(foundAt);
  const tracking = spec ? await track.run(event.id, spec) : null;
  draft.value = eventFactsDraft(undefined, props.locale);
  emit('proposed', event, tracking);
}
</script>

<template>
  <form ref="form" class="grid gap-4" novalidate @submit.prevent="submit">
    <EventFactsFields
      v-model="draft"
      :locale="locale"
      :kinds="kinds"
      :regions="regions"
      :has-deadline="hasDeadline"
      :has-found-at="hasFoundAt"
      :is-disabled="propose.isPending.value || track.isPending.value"
    />
    <ul v-if="problems.length" class="list-disc pl-5 text-sm text-destructive" role="alert">
      <li v-for="problem in problems" :key="problem">{{ eventsText(problem, locale) }}</li>
    </ul>
    <FailureNotice v-if="propose.failure.value" :failure="propose.failure.value" :locale="locale" />
    <div class="flex flex-wrap gap-2">
      <Button :type="ButtonType.Submit" :is-loading="propose.isPending.value || track.isPending.value">
        {{ eventsText(isPrivateCatalog ? 'addEvent' : 'sendForReview', locale) }}
      </Button>
      <Button
        :type="ButtonType.Button"
        :variant="ButtonVariant.Ghost"
        :is-disabled="propose.isPending.value"
        @click="emit('cancel')"
      >
        {{ eventsText('cancel', locale) }}
      </Button>
    </div>
  </form>
</template>
