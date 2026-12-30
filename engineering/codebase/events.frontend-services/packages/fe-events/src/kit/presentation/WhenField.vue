<script lang="ts">
import type { EventWhen } from '../../contracts';
import { EventsLocale } from '../text/EventsLocale';

/** Defines props for the field of one date. */
export interface WhenFieldProps {
  /** Holds the date as far as it is known. */
  readonly modelValue: EventWhen;

  /** Names the group to a reader. */
  readonly label: string;

  /** Prefixes the field names, so two dates in one form stay apart. */
  readonly name: string;

  /** Sets the language of the labels. */
  readonly locale?: EventsLocale;

  /** Locks every field. */
  readonly isDisabled?: boolean;
}
</script>

<script setup lang="ts">
import {
  SelectPicker,
  SelectPickerContent,
  SelectPickerItem,
  SelectPickerTrigger,
  SelectPickerValue,
  TextInput,
} from '@wod-sdk-beta/fe/presentation/forms';
import { computed } from 'vue';
import { DateCertainty, DatePrecision } from '../../contracts';
import { EventsLabels } from '../text/EventsLabels';
import { eventsText } from '../text/EventsMessages';

/** Renders one honest date: how much is known, the value in that shape, and how sure it is. */
defineOptions({ name: 'WhenField' });

const props = withDefaults(defineProps<WhenFieldProps>(), { locale: EventsLocale.En, isDisabled: false });

const emit = defineEmits<{ 'update:modelValue': [value: EventWhen] }>();

const shapes: Record<Exclude<DatePrecision, typeof DatePrecision.Unknown>, string> = {
  [DatePrecision.Year]: '2026',
  [DatePrecision.Month]: '2026-03',
  [DatePrecision.Day]: '2026-03-14',
  [DatePrecision.Minute]: '2026-03-14T19:00',
};
const placeholder = computed(() => {
  const precision = props.modelValue.precision;
  return precision === DatePrecision.Unknown ? eventsText('dateHintUnknown', props.locale) : shapes[precision];
});

function update(change: Partial<EventWhen>) {
  const next = { ...props.modelValue, ...change };
  emit('update:modelValue', next.precision === DatePrecision.Unknown ? { ...next, value: null } : next);
}
</script>

<template>
  <fieldset class="grid gap-2 sm:grid-cols-3" :disabled="isDisabled">
    <legend class="mb-1 text-sm font-medium">{{ label }}</legend>
    <div class="flex flex-col gap-1">
      <span class="text-sm font-medium">{{ eventsText('precision', locale) }}</span>
      <SelectPicker
        :model-value="modelValue.precision"
        :name="`${name}-precision`"
        :is-disabled="isDisabled"
        @update:model-value="(key) => key && update({ precision: key })"
      >
        <SelectPickerTrigger :aria-label="eventsText('precision', locale)" :data-test="`${name}-precision`">
          <SelectPickerValue />
        </SelectPickerTrigger>
        <SelectPickerContent>
          <SelectPickerItem
            v-for="item in Object.values(DatePrecision)"
            :key="item"
            :value="item"
            :label="EventsLabels.precision(item, locale)"
          />
        </SelectPickerContent>
      </SelectPicker>
    </div>
    <label class="flex flex-col gap-1">
      <span class="text-sm font-medium">{{ eventsText('date', locale) }}</span>
      <TextInput
        :model-value="modelValue.value ?? ''"
        :name="`${name}-value`"
        :placeholder="placeholder"
        :is-disabled="isDisabled || modelValue.precision === DatePrecision.Unknown"
        autocomplete="off"
        @update:model-value="update({ value: $event })"
      />
    </label>
    <div class="flex flex-col gap-1">
      <span class="text-sm font-medium">{{ eventsText('certainty', locale) }}</span>
      <SelectPicker
        :model-value="modelValue.certainty"
        :name="`${name}-certainty`"
        :is-disabled="isDisabled"
        @update:model-value="(key) => key && update({ certainty: key })"
      >
        <SelectPickerTrigger :aria-label="eventsText('certainty', locale)" :data-test="`${name}-certainty`">
          <SelectPickerValue />
        </SelectPickerTrigger>
        <SelectPickerContent>
          <SelectPickerItem
            v-for="item in Object.values(DateCertainty)"
            :key="item"
            :value="item"
            :label="EventsLabels.certainty(item, locale)"
          />
        </SelectPickerContent>
      </SelectPicker>
    </div>
  </fieldset>
</template>
