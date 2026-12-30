<script lang="ts">
import type { CatalogKindModel } from '../../contracts';
import type { EventRegion } from '../facts/EventRegions';
import { EventsLocale } from '../text/EventsLocale';

/** Defines props for the form of an event's main facts. */
export interface EventFactsFieldsProps {
  /** Sets the language of the labels. */
  readonly locale?: EventsLocale;

  /** Lists the catalog's kinds; without any the kind is free text. */
  readonly kinds?: ReadonlyArray<CatalogKindModel>;

  /** Shows the status field. */
  readonly hasStatus?: boolean;

  /** Shows the application deadline, a day. */
  readonly hasDeadline?: boolean;

  /** Shows "Where it was found", a link that stands in for the website when it has none. */
  readonly hasFoundAt?: boolean;

  /** Lists the consumer's regions: their countries head the picker, and the country's scope shows under it. */
  readonly regions?: ReadonlyArray<EventRegion>;

  /** Locks every field. */
  readonly isDisabled?: boolean;
}
</script>

<script setup lang="ts">
import {
  CountryPicker,
  DateInput,
  SelectPicker,
  SelectPickerContent,
  SelectPickerItem,
  SelectPickerTrigger,
  SelectPickerValue,
  TextInput,
  UrlInput,
} from '@wod-sdk-beta/fe/presentation/forms';
import { TemporalCodecs } from '@wod-sdk-beta/fe/foundation/datetime';
import { computed } from 'vue';
import { EventStatus } from '../../contracts';
import type { EventFactsDraft } from '../facts/EventFactsDraft';
import { countryName } from '../facts/EventFactsText';
import { regionOfCountry } from '../facts/EventRegions';
import { EventsLabels } from '../text/EventsLabels';
import { pickText } from '../text/EventsLocale';
import { eventsText } from '../text/EventsMessages';
import { provideSdkLocale } from '../text/ProvideSdkLocale';
import WhenField from './WhenField.vue';

/** Renders an event's main facts as fields over a draft: title, kind, dates, place, organizer and website. */
defineOptions({ name: 'EventFactsFields' });

const draft = defineModel<EventFactsDraft>({ required: true });

const props = withDefaults(defineProps<EventFactsFieldsProps>(), {
  locale: EventsLocale.En,
  kinds: undefined,
  hasStatus: false,
  hasDeadline: false,
  hasFoundAt: false,
  regions: undefined,
  isDisabled: false,
});

provideSdkLocale(() => props.locale);

const scope = computed(() => {
  if (!props.regions?.length) return null;
  const region = regionOfCountry(draft.value.country, props.regions);
  if (!region) return eventsText('scopeUntilCountry', props.locale);
  const label = pickText(region.label, props.locale) || region.key;
  return `${label}: ${countryName(draft.value.country.trim().toUpperCase(), props.locale) ?? draft.value.country}`;
});

/** The countries of the consumer's regions, uppercase and without repeats: the picker lists them first. */
const preferred = computed(() => [
  ...new Set((props.regions ?? []).flatMap((region) => region.countries ?? []).map((code) => code.toUpperCase())),
]);
const country = computed(() => draft.value.country.trim().toUpperCase() || null);
/** The draft's deadline as the day the date field edits. */
const deadline = computed(() => {
  const day = TemporalCodecs.plainDate.decode(draft.value.applicationDeadline);
  return day.ok ? day.value : null;
});

/** Replaces one field, so the parent's draft changes only through the model. */
function set<K extends keyof EventFactsDraft>(key: K, value: EventFactsDraft[K]) {
  draft.value = { ...draft.value, [key]: value };
}
</script>

<template>
  <div class="grid gap-4">
    <label class="flex flex-col gap-1 text-sm">
      <span class="text-sm font-medium">{{ eventsText('title', locale) }}</span>
      <TextInput
        :model-value="draft.title"
        name="title"
        :maxlength="200"
        autocomplete="off"
        :is-disabled="isDisabled"
        @update:model-value="set('title', $event)"
      />
    </label>
    <!-- Kind alone takes the full row, like the title; beside the status it shares the row. -->
    <div class="grid gap-4" :class="{ 'sm:grid-cols-2': hasStatus }">
      <div class="flex flex-col gap-1 text-sm">
        <span class="text-sm font-medium">{{ eventsText('kind', locale) }}</span>
        <SelectPicker
          v-if="kinds?.length"
          :model-value="draft.kind"
          name="kind"
          :is-disabled="isDisabled"
          @update:model-value="set('kind', $event ?? '')"
        >
          <SelectPickerTrigger :aria-label="eventsText('kind', locale)" data-test="facts-kind">
            <SelectPickerValue />
          </SelectPickerTrigger>
          <SelectPickerContent>
            <SelectPickerItem value="" label="—" />
            <SelectPickerItem
              v-for="item in kinds"
              :key="item.key"
              :value="item.key"
              :label="pickText(item.label, locale) || item.key"
            />
          </SelectPickerContent>
        </SelectPicker>
        <TextInput
          v-else
          :model-value="draft.kind"
          name="kind"
          autocomplete="off"
          :is-disabled="isDisabled"
          @update:model-value="set('kind', $event)"
        />
      </div>
      <div v-if="hasStatus" class="flex flex-col gap-1 text-sm">
        <span class="text-sm font-medium">{{ eventsText('status', locale) }}</span>
        <SelectPicker
          :model-value="draft.status"
          name="status"
          :is-disabled="isDisabled"
          @update:model-value="(key) => key && set('status', key)"
        >
          <SelectPickerTrigger :aria-label="eventsText('status', locale)" data-test="facts-status">
            <SelectPickerValue />
          </SelectPickerTrigger>
          <SelectPickerContent>
            <SelectPickerItem
              v-for="item in Object.values(EventStatus)"
              :key="item"
              :value="item"
              :label="EventsLabels.status(item, locale)"
            />
          </SelectPickerContent>
        </SelectPicker>
      </div>
    </div>
    <WhenField
      :model-value="draft.starts"
      name="starts"
      :label="eventsText('starts', locale)"
      :locale="locale"
      :is-disabled="isDisabled"
      @update:model-value="set('starts', $event)"
    />
    <WhenField
      :model-value="draft.ends"
      name="ends"
      :label="eventsText('ends', locale)"
      :locale="locale"
      :is-disabled="isDisabled"
      @update:model-value="set('ends', $event)"
    />
    <div class="grid gap-4 sm:grid-cols-3">
      <label class="flex flex-col gap-1 text-sm">
        <span class="text-sm font-medium">{{ eventsText('venue', locale) }}</span>
        <TextInput
          :model-value="draft.venue"
          name="venue"
          autocomplete="off"
          :is-disabled="isDisabled"
          @update:model-value="set('venue', $event)"
        />
      </label>
      <label class="flex flex-col gap-1 text-sm">
        <span class="text-sm font-medium">{{ eventsText('city', locale) }}</span>
        <TextInput
          :model-value="draft.city"
          name="city"
          autocomplete="off"
          :is-disabled="isDisabled"
          @update:model-value="set('city', $event)"
        />
      </label>
      <div class="flex flex-col gap-1 text-sm">
        <span class="text-sm font-medium">{{ eventsText('country', locale) }}</span>
        <CountryPicker
          :model-value="country"
          name="country"
          :locale="locale"
          :preferred="preferred.length ? preferred : undefined"
          :placeholder="eventsText('selectCountry', locale)"
          :search-placeholder="eventsText('searchCountries', locale)"
          :no-results-label="eventsText('noCountries', locale)"
          :aria-label="eventsText('country', locale)"
          :is-disabled="isDisabled"
          is-clearable
          @update:model-value="set('country', $event ?? '')"
        />
        <span v-if="scope" class="text-xs text-muted-foreground" data-test="facts-scope">{{ scope }}</span>
      </div>
    </div>
    <label v-if="hasDeadline" class="flex flex-col gap-1 text-sm sm:max-w-xs">
      <span class="text-sm font-medium">{{ eventsText('applicationDeadline', locale) }}</span>
      <DateInput
        :model-value="deadline"
        is-native
        name="applicationDeadline"
        :is-disabled="isDisabled"
        @update:model-value="set('applicationDeadline', $event?.toString() ?? '')"
      />
    </label>
    <div class="grid gap-4 sm:grid-cols-2">
      <label class="flex flex-col gap-1 text-sm">
        <span class="text-sm font-medium">{{ eventsText('organizer', locale) }}</span>
        <TextInput
          :model-value="draft.organizer"
          name="organizer"
          autocomplete="off"
          :is-disabled="isDisabled"
          @update:model-value="set('organizer', $event)"
        />
      </label>
      <label class="flex flex-col gap-1 text-sm">
        <span class="text-sm font-medium">{{ eventsText('website', locale) }}</span>
        <UrlInput
          :model-value="draft.website"
          name="website"
          autocomplete="off"
          :is-disabled="isDisabled"
          @update:model-value="set('website', $event)"
        />
      </label>
    </div>
    <label v-if="hasFoundAt" class="flex flex-col gap-1 text-sm">
      <span class="text-sm font-medium">{{ eventsText('foundAt', locale) }}</span>
      <UrlInput
        :model-value="draft.foundAt"
        name="foundAt"
        autocomplete="off"
        :is-disabled="isDisabled"
        @update:model-value="set('foundAt', $event)"
      />
    </label>
  </div>
</template>
