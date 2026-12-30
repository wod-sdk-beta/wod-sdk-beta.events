<script lang="ts">
import type { EventsClient } from '../client/CreateEventsClient';
import { EventsLocale } from '../text/EventsLocale';

/** Defines props for the tracking form. */
export interface TrackingFormProps {
  /** Reads and writes the organization's tracking. */
  readonly client: EventsClient;

  /** Names the catalog the event is in. */
  readonly catalog: string;

  /** Names the event tracked. */
  readonly eventId: string;

  /** Sets the language of the labels. */
  readonly locale?: EventsLocale;

  /** Whether the person may write tracking (`events:track`); read-only otherwise. */
  readonly canEdit?: boolean;

  /** Lists the custom field keys the form leaves out, kept as stored. */
  readonly hiddenFields?: ReadonlyArray<string>;
}
</script>

<script setup lang="ts">
import { Button, ButtonVariant } from '@wod-sdk-beta/fe/presentation/actions';
import { SkeletonState } from '@wod-sdk-beta/fe/presentation/feedback';
import {
  CheckboxField,
  NumberInput,
  SelectPicker,
  SelectPickerContent,
  SelectPickerItem,
  SelectPickerTrigger,
  SelectPickerValue,
  TextAreaInput,
} from '@wod-sdk-beta/fe/presentation/forms';
import { ButtonType } from '@wod-sdk-beta/fe/foundation/dom';
import { Size, Tone } from '@wod-sdk-beta/fe/foundation/styles';
import { computed, onBeforeUnmount, onMounted, shallowRef, useId, useTemplateRef, watch } from 'vue';
import {
  EventsConstants,
  TrackingPriority,
  type TrackingModel,
  type TrackingSpec,
  type WorkflowModel,
} from '../../contracts';
import { EventsFailureReason } from '../client/EventsFailure';
import { formatTimestamp } from '../dates/EventDates';
import { FormExtensions } from '../forms/FormExtensions';
import { useSourceRequest } from '../hooks/UseSourceRequest';
import {
  TrackingFieldType,
  shownFieldValue,
  trackingFieldDefinitions,
  trackingFieldsPayload,
  trackingFieldValues,
  type TrackingFieldValue,
} from '../facts/TrackingFields';
import { EventsLabels } from '../text/EventsLabels';
import { eventsText } from '../text/EventsMessages';
import { provideSdkLocale } from '../text/ProvideSdkLocale';
import FailureNotice from './FailureNotice.vue';

/** Renders the organization's tracking of one event as a form, with the stage history. */
defineOptions({ name: 'TrackingForm' });

const props = withDefaults(defineProps<TrackingFormProps>(), {
  locale: EventsLocale.En,
  canEdit: true,
  hiddenFields: () => [],
});

const emit = defineEmits<{
  saved: [tracking: TrackingModel];
  removed: [];
  /** Fires when the draft starts or stops differing from what is stored, so a page can guard navigation. */
  dirty: [dirty: boolean];
}>();

provideSdkLocale(() => props.locale);

/** Counts the loads: a Reload keeps the source, yet ends what was written and listed before it. */
const loads = shallowRef(0);
const sources = [() => props.catalog, () => props.eventId, () => props.client];
const sinceLoad = [...sources, loads];

const workflow = useSourceRequest((signal) => props.client.getWorkflow(signal), sources);
const tracked = useSourceRequest((signal) => props.client.getTracking(props.catalog, props.eventId, signal), sources);
// A write takes no signal: a host unmounts the form as its event changes, and a sent write must still land.
const save = useSourceRequest(
  (_signal, spec: TrackingSpec) => props.client.putTracking(props.catalog, props.eventId, spec),
  sinceLoad,
);
const remove = useSourceRequest(
  (_signal, revision: number) => props.client.deleteTracking(props.catalog, props.eventId, revision),
  sinceLoad,
);

const tracking = shallowRef<TrackingModel | null>(null);
const history = useSourceRequest(
  (signal) => props.client.getTrackingHistory(props.catalog, props.eventId, signal),
  // A removed record takes its history with it.
  [...sinceLoad, () => tracking.value?.id],
);
const stage = shallowRef('');
const priority = shallowRef<TrackingPriority>(TrackingPriority.Normal);
const notes = shallowRef('');
const fieldValues = shallowRef<Record<string, TrackingFieldValue>>({});
const savedNotice = shallowRef(false);
const confirmingRemove = shallowRef(false);
/** Holds the stage history of the record shown: empty until its own read answers. */
const entries = computed(() => history.value.value ?? []);
const form = useTemplateRef<HTMLFormElement>('form');

const stored = shallowRef('');
/* Ties a custom number field's label to it: the field holds buttons, so a wrapping label would name them too. */
const fieldId = useId();
const saveFailure = save.failure;
const removeFailure = remove.failure;

const stages = computed(() => workflow.value.value?.stages ?? []);
const shown = (fields: Parameters<typeof trackingFieldDefinitions>[0], current: TrackingModel | null) =>
  trackingFieldDefinitions(fields, current?.fields, props.locale).filter(
    (definition) => !props.hiddenFields.includes(definition.key),
  );
const allDefinitions = computed(() => shown(workflow.value.value?.fields, tracking.value));
const definitions = computed(() => allDefinitions.value.filter((definition) => !definition.readOnly));
const readOnlyFields = computed(() =>
  allDefinitions.value
    .filter((definition) => definition.readOnly)
    .map((definition) => ({ ...definition, value: shownFieldValue(tracking.value?.fields, definition.key) }))
    .filter((definition) => definition.value !== null),
);
const loadFailure = computed(() => workflow.failure.value ?? tracked.failure.value);
const isRead = computed(() => Boolean(workflow.value.value && tracked.value.value));
/** Whether the form is on screen: both reads answered and neither has failed since. */
const isShown = computed(() => isRead.value && !loadFailure.value);
// A retry keeps the failure and its button until the answer, so no skeleton takes their place.
const isLoading = computed(() => !loadFailure.value && !isRead.value);
const isConflict = computed(() => saveFailure.value?.reason === EventsFailureReason.Conflict);
const snapshot = () => JSON.stringify([stage.value, priority.value, notes.value.trim(), fieldValues.value]);
const isDirty = computed(() => stored.value !== '' && snapshot() !== stored.value);

function fill(current: TrackingModel | null, flow: WorkflowModel | null) {
  tracking.value = current;
  stage.value = current?.stage ?? flow?.defaultStage ?? '';
  priority.value = current?.priority ?? TrackingPriority.Normal;
  notes.value = current?.notes ?? '';
  fieldValues.value = trackingFieldValues(
    shown(flow?.fields, current).filter((definition) => !definition.readOnly),
    current?.fields,
  );
  stored.value = snapshot();
}

async function load() {
  loads.value += 1;
  savedNotice.value = false;
  confirmingRemove.value = false;
  const [flow, current] = await Promise.all([workflow.run(), tracked.run()]);
  // Nothing to fill from a read that failed, or that a later load or another source left behind.
  if (!flow || !current) return;
  const record = current.tracking ?? null;
  fill(record, flow);
  if (record) await history.run();
}

function setField(key: string, value: TrackingFieldValue) {
  fieldValues.value = { ...fieldValues.value, [key]: value };
}

/** Reads a custom field as the number field edits it: empty when it holds no number. */
function numberValue(key: string): number | null {
  const value = fieldValues.value[key] ?? '';
  return value === '' || Number.isNaN(Number(value)) ? null : Number(value);
}

async function submit() {
  if (form.value && !FormExtensions.checkReadable(form.value)) return;
  savedNotice.value = false;
  const current = tracking.value;
  const result = await save.run({
    stage: stage.value || null,
    priority: priority.value,
    notes: notes.value.trim(),
    assignee: current?.assignee ?? null,
    fields: trackingFieldsPayload(fieldValues.value, current?.fields),
    references: current?.references ?? [],
    expectedRevision: current?.revision ?? null,
  });
  if (!result) return;
  fill(result, workflow.value.value);
  savedNotice.value = true;
  emit('saved', result);
  await history.run();
}

async function stopTracking() {
  if (!tracking.value) return;
  if (!confirmingRemove.value) {
    confirmingRemove.value = true;
    return;
  }
  const result = await remove.run(tracking.value.revision);
  // Left behind by a load or another source: the confirmation on screen is not this call's.
  if (!result && !removeFailure.value) return;
  confirmingRemove.value = false;
  if (!result) return;
  fill(null, workflow.value.value);
  emit('removed');
}

// The draft goes with the form, taken by another source or a failed read: the next read fills a fresh one.
watch(
  isShown,
  (shown) => {
    if (!shown) fill(null, null);
  },
  { flush: 'sync' },
);
watch(isDirty, (value) => emit('dirty', value));
// A form that unmounts takes its draft too, so a page that guards navigation hears it.
onBeforeUnmount(() => {
  if (isDirty.value) emit('dirty', false);
});

onMounted(load);
watch(sources, load);
</script>

<template>
  <section class="space-y-4 rounded-lg border border-border p-4" aria-labelledby="tracking-form-title">
    <h2 id="tracking-form-title" class="text-base font-semibold">{{ eventsText('tracking', locale) }}</h2>
    <div v-if="isLoading" class="space-y-2" aria-hidden="true">
      <SkeletonState v-for="index in 3" :key="index" class="h-9 w-full" />
    </div>
    <FailureNotice v-else-if="loadFailure" :failure="loadFailure" :locale="locale" can-retry @retry="load" />
    <form v-else ref="form" class="grid gap-4" novalidate @submit.prevent="submit">
      <p v-if="!tracking" class="text-sm text-muted-foreground">{{ eventsText('notTracked', locale) }}</p>
      <fieldset class="grid gap-4 sm:grid-cols-2" :disabled="!canEdit || save.isPending.value">
        <div class="flex flex-col gap-1 text-sm">
          <span class="font-medium">{{ eventsText('stage', locale) }}</span>
          <SelectPicker
            :model-value="stage || null"
            name="stage"
            :is-disabled="!canEdit || save.isPending.value"
            @update:model-value="(key) => (stage = key ?? '')"
          >
            <SelectPickerTrigger :aria-label="eventsText('stage', locale)" data-test="tracking-stage">
              <SelectPickerValue />
            </SelectPickerTrigger>
            <SelectPickerContent>
              <SelectPickerItem
                v-for="item in stages"
                :key="item.key"
                :value="item.key"
                :label="EventsLabels.stage(item.key, stages, locale)"
              />
            </SelectPickerContent>
          </SelectPicker>
        </div>
        <div class="flex flex-col gap-1 text-sm">
          <span class="font-medium">{{ eventsText('priority', locale) }}</span>
          <SelectPicker
            :model-value="priority"
            name="priority"
            :is-disabled="!canEdit || save.isPending.value"
            @update:model-value="(key) => key && (priority = key)"
          >
            <SelectPickerTrigger :aria-label="eventsText('priority', locale)" data-test="tracking-priority">
              <SelectPickerValue />
            </SelectPickerTrigger>
            <SelectPickerContent>
              <SelectPickerItem
                v-for="item in Object.values(TrackingPriority)"
                :key="item"
                :value="item"
                :label="EventsLabels.priority(item, locale)"
              />
            </SelectPickerContent>
          </SelectPicker>
        </div>
      </fieldset>
      <label class="flex flex-col gap-1 text-sm">
        <span class="font-medium">{{ eventsText('notes', locale) }}</span>
        <TextAreaInput
          v-model="notes"
          name="notes"
          :rows="4"
          :maxlength="EventsConstants.maxNotesLength"
          :is-disabled="!canEdit || save.isPending.value"
        />
      </label>
      <dl v-if="readOnlyFields.length" class="grid gap-2 text-sm" data-test="tracking-read-only">
        <div v-for="field in readOnlyFields" :key="field.key">
          <dt class="text-muted-foreground">{{ field.label }}</dt>
          <dd class="break-words">{{ field.value }}</dd>
        </div>
      </dl>
      <fieldset v-if="definitions.length" class="grid gap-3" :disabled="!canEdit || save.isPending.value">
        <legend class="mb-1 text-sm font-medium">{{ eventsText('fields', locale) }}</legend>
        <template v-for="definition in definitions" :key="definition.key">
          <CheckboxField
            v-if="definition.type === TrackingFieldType.Boolean"
            :name="`field-${definition.key}`"
            :model-value="fieldValues[definition.key] === true"
            :label="definition.label"
            wrapper-class="min-h-10 items-center"
            @update:model-value="setField(definition.key, $event)"
          />
          <div v-else-if="definition.type === TrackingFieldType.Number" class="flex flex-col gap-1 text-sm">
            <label :for="`${fieldId}-${definition.key}`" class="text-muted-foreground">{{ definition.label }}</label>
            <NumberInput
              :id="`${fieldId}-${definition.key}`"
              :name="`field-${definition.key}`"
              :model-value="numberValue(definition.key)"
              @update:model-value="setField(definition.key, $event)"
            />
          </div>
          <label v-else class="flex flex-col gap-1 text-sm">
            <span class="text-muted-foreground">{{ definition.label }}</span>
            <TextAreaInput
              :name="`field-${definition.key}`"
              :rows="definition.multiline ? 2 : 1"
              :model-value="String(fieldValues[definition.key] ?? '')"
              @update:model-value="setField(definition.key, $event)"
            />
          </label>
        </template>
      </fieldset>

      <div
        v-if="isConflict"
        class="flex flex-wrap items-center gap-3 rounded-md border border-warning/40 bg-warning-soft px-3 py-2 text-sm text-warning-soft-foreground"
        role="alert"
        data-test="tracking-conflict"
      >
        <span class="min-w-0 flex-1">{{ eventsText('recordChanged', locale) }}</span>
        <Button :size="Size.Sm" :variant="ButtonVariant.Ghost" :type="ButtonType.Button" @click="load">
          {{ eventsText('reloadLatest', locale) }}
        </Button>
      </div>
      <FailureNotice v-else-if="saveFailure" :failure="saveFailure" :locale="locale" can-retry @retry="submit" />
      <FailureNotice v-if="removeFailure" :failure="removeFailure" :locale="locale" can-retry @retry="load" />
      <p v-if="savedNotice" class="text-sm text-success" role="status">{{ eventsText('saved', locale) }}</p>

      <div v-if="canEdit" class="flex flex-wrap gap-2">
        <Button :type="ButtonType.Submit" :is-loading="save.isPending.value">
          {{ eventsText('saveTracking', locale) }}
        </Button>
        <Button
          v-if="tracking"
          :type="ButtonType.Button"
          :variant="ButtonVariant.Ghost"
          :tone="Tone.Danger"
          :is-loading="remove.isPending.value"
          @click="stopTracking"
        >
          {{ confirmingRemove ? eventsText('confirmStopTracking', locale) : eventsText('stopTracking', locale) }}
        </Button>
      </div>

      <section v-if="entries.length" class="space-y-2" aria-labelledby="tracking-history-title">
        <h3 id="tracking-history-title" class="text-sm font-medium">{{ eventsText('history', locale) }}</h3>
        <ol class="space-y-1 text-sm text-muted-foreground">
          <li v-for="entry in entries" :key="`${entry.atUtc}-${entry.toStage}`">
            <time :datetime="entry.atUtc">{{ formatTimestamp(entry.atUtc, locale) }}</time>
            ·
            {{ entry.fromStage ? `${EventsLabels.stage(entry.fromStage, stages, locale)} → ` : ''
            }}{{ EventsLabels.stage(entry.toStage, stages, locale) }}
          </li>
        </ol>
      </section>
    </form>
  </section>
</template>
