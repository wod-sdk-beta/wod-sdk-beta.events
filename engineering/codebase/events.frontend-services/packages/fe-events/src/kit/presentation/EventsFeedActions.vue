<script lang="ts">
import type { EventsLocale } from '../text/EventsLocale';

/** Defines props for the feed's own controls. */
export interface EventsFeedActionsProps {
  /** Sets the language of the labels. */
  readonly locale: EventsLocale;

  /** Whether the date preset is `custom`, which asks for a range. */
  readonly isCustomRange: boolean;

  /** Whether the feed lists the organization's tracking, which can be sorted. */
  readonly isTracking: boolean;

  /** Whether the person may propose an event, and no proposal form is open. */
  readonly canPropose: boolean;

  /** Whether the calendar download is running. */
  readonly isCalendarPending: boolean;
}
</script>

<script setup lang="ts">
import { Button, ButtonVariant } from '@wod-sdk-beta/fe/presentation/actions';
import {
  DateRangePicker,
  SelectPicker,
  SelectPickerContent,
  SelectPickerItem,
  SelectPickerTrigger,
  SelectPickerValue,
} from '@wod-sdk-beta/fe/presentation/forms';
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger, MenuItem } from '@wod-sdk-beta/fe/presentation/nav';
import { Icon } from '@wod-sdk-beta/fe/foundation/icons';
import { Placement } from '@wod-sdk-beta/fe/foundation/primitives';
import { Shape, Size } from '@wod-sdk-beta/fe/foundation/styles';
import { Ellipsis } from 'lucide-vue-next';
import { TrackingSort } from '../../contracts';
import { eventsText, type EventsMessageKey } from '../text/EventsMessages';
import { feedSortClass } from './EventsFeedStyles';

/** Renders the feed's own controls: the custom range, the sort, the proposal button and the calendar action. */
defineOptions({ name: 'EventsFeedActions' });
defineSlots<{ calendar?(): unknown }>();

defineProps<EventsFeedActionsProps>();

const sort = defineModel<TrackingSort>('sort', { required: true });

const emit = defineEmits<{
  range: [range: { start: { toString(): string }; end: { toString(): string } } | null];
  propose: [];
  download: [];
}>();

const sortOptions: ReadonlyArray<{ value: TrackingSort; key: EventsMessageKey }> = [
  { value: TrackingSort.Starts, key: 'sortStarts' },
  { value: TrackingSort.Added, key: 'sortAdded' },
  { value: TrackingSort.Harvested, key: 'sortHarvested' },
  { value: TrackingSort.Deadline, key: 'sortDeadline' },
];

/** Takes the picked sort; the picker offers no clear, so a null key is no pick. */
function pickSort(key: TrackingSort | null) {
  if (key) sort.value = key;
}
</script>

<template>
  <DateRangePicker
    v-if="isCustomRange"
    :placeholder="eventsText('customRange', locale)"
    data-test="custom-range"
    @update:model-value="(range) => emit('range', range)"
  />
  <div v-if="isTracking" class="max-sm:min-w-40 max-sm:grow sm:w-52">
    <SelectPicker :model-value="sort" name="sort" @update:model-value="pickSort">
      <SelectPickerTrigger :class="feedSortClass" :aria-label="eventsText('sort', locale)" data-test="feed-sort">
        <SelectPickerValue />
      </SelectPickerTrigger>
      <SelectPickerContent>
        <SelectPickerItem
          v-for="option in sortOptions"
          :key="option.value"
          :value="option.value"
          :label="eventsText(option.key, locale)"
        />
      </SelectPickerContent>
    </SelectPicker>
  </div>
  <Button
    v-if="canPropose"
    :size="Size.Md"
    :variant="ButtonVariant.Outline"
    class="max-sm:grow"
    @click="emit('propose')"
  >
    {{ eventsText('proposeEvent', locale) }}
  </Button>
  <slot name="calendar">
    <DropdownMenu :placement="Placement.BottomEnd">
      <DropdownMenuTrigger as-child>
        <Button
          :variant="ButtonVariant.Ghost"
          :size="Size.Md"
          :shape="Shape.Circle"
          :aria-label="eventsText('moreActions', locale)"
          :is-disabled="isCalendarPending"
          data-test="feed-overflow"
        >
          <Icon :icon="Ellipsis" :size="18" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent :aria-label="eventsText('moreActions', locale)">
        <MenuItem class="max-sm:min-h-10" data-test="download-calendar" @select="emit('download')">
          {{ eventsText('downloadCalendar', locale) }}
        </MenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  </slot>
</template>
