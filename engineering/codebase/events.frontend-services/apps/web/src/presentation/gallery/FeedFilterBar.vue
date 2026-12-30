<script lang="ts">
import type { EventsFilters } from '@wod-sdk-beta/fe-events/kit';

/** Defines props for the gallery's filter bar. */
export interface FeedFilterBarProps {
  /** Holds the page's filter state, which the bar reads and writes. */
  readonly filters: EventsFilters;
}
</script>

<script setup lang="ts">
import {
  EventsFacetKind,
  EventsFacetPlacement,
  EventsLocale,
  eventsFilterLabels,
  type EventsChoiceFacet,
  type EventsFacet,
} from '@wod-sdk-beta/fe-events/kit';
import { computed } from 'vue';

/** Renders the development feed gallery's filter bar from the kit's headless filter state; left out of the build. */
defineOptions({ name: 'FeedFilterBar' });

const props = defineProps<FeedFilterBarProps>();
// The state's refs are the page's to write; the bar holds them, so it mutates no prop.
const { search, selection, isFiltered, facetDefinitions, matchCount, totalCount } = props.filters;

const labels = eventsFilterLabels(EventsLocale.En);
const chipClass = 'min-h-8 rounded-full border px-3 py-1 text-sm';
const pressed = 'border-brand bg-brand text-brand-foreground';
const idle = 'border-border bg-background';

const inline = computed(() =>
  facetDefinitions.value.filter((facet) => facet.placement === EventsFacetPlacement.Inline),
);
const behind = computed(() =>
  facetDefinitions.value.filter((facet) => facet.placement === EventsFacetPlacement.Popover),
);
const match = computed(() => {
  const matched = matchCount.value;
  if (matched === undefined) return '';
  const total = totalCount.value ?? matched;
  return labels.matchLabel.replace('{matched}', String(matched)).replace('{total}', String(total));
});

/** The values the selection holds for a choice facet, whether it is one string or a list. */
function picked(key: string): ReadonlyArray<string> {
  const value = selection.value[key];
  return typeof value === 'string' ? [value] : Array.isArray(value) ? (value as ReadonlyArray<string>) : [];
}

function write(key: string, value: string | ReadonlyArray<string> | true | undefined) {
  const next = { ...selection.value };
  if (value === undefined) delete next[key];
  else next[key] = value;
  selection.value = next;
}

function choose(facet: EventsChoiceFacet, value: string) {
  const has = picked(facet.key).includes(value);
  if (facet.kind === EventsFacetKind.Single) return write(facet.key, has ? undefined : value);
  const list = has ? picked(facet.key).filter((item) => item !== value) : [...picked(facet.key), value];
  write(facet.key, list.length ? list : undefined);
}

const isOn = (facet: EventsFacet, value?: string) =>
  facet.kind === EventsFacetKind.Toggle ? selection.value[facet.key] === true : picked(facet.key).includes(value ?? '');

function clearAll() {
  selection.value = {};
  search.value = '';
}
</script>

<template>
  <div class="space-y-3" data-test="feed-bar">
    <div class="flex flex-wrap items-center gap-2">
      <input
        type="search"
        class="min-h-10 min-w-48 grow rounded-full border border-border bg-background px-4 text-sm"
        :aria-label="labels.searchLabel"
        :placeholder="labels.searchPlaceholder"
        :value="search"
        @input="search = ($event.target as HTMLInputElement).value"
      />
      <span v-if="match" class="text-sm text-muted-foreground" data-test="feed-match">{{ match }}</span>
      <button
        v-if="isFiltered"
        type="button"
        class="min-h-10 rounded-full border border-border px-3 text-sm"
        data-test="feed-clear"
        @click="clearAll"
      >
        {{ labels.clearAllLabel }}
      </button>
    </div>

    <div v-for="facet in inline" :key="facet.key" class="flex flex-wrap items-center gap-2" :data-facet="facet.key">
      <span class="text-sm text-muted-foreground">{{ facet.label }}</span>
      <template v-if="facet.kind !== EventsFacetKind.Toggle">
        <button
          v-for="option in facet.options"
          :key="option.value"
          type="button"
          :class="[chipClass, isOn(facet, option.value) ? pressed : idle]"
          :aria-pressed="isOn(facet, option.value)"
          @click="choose(facet, option.value)"
        >
          {{ option.label }}<template v-if="option.count !== undefined"> {{ option.count }}</template>
        </button>
      </template>
    </div>

    <details class="rounded-lg border border-border p-3" data-test="feed-filters">
      <summary class="cursor-pointer text-sm font-medium">{{ labels.filtersLabel }}</summary>
      <div class="mt-3 space-y-3">
        <div v-for="facet in behind" :key="facet.key" class="flex flex-wrap items-center gap-2" :data-facet="facet.key">
          <template v-if="facet.kind === EventsFacetKind.Toggle">
            <button
              type="button"
              :class="[chipClass, isOn(facet) ? pressed : idle]"
              :aria-pressed="isOn(facet)"
              @click="write(facet.key, isOn(facet) ? undefined : true)"
            >
              {{ facet.label }}<template v-if="facet.count !== undefined"> {{ facet.count }}</template>
            </button>
          </template>
          <template v-else>
            <span class="text-sm text-muted-foreground">{{ facet.label }}</span>
            <button
              v-for="option in facet.options"
              :key="option.value"
              type="button"
              :class="[chipClass, isOn(facet, option.value) ? pressed : idle]"
              :aria-pressed="isOn(facet, option.value)"
              @click="choose(facet, option.value)"
            >
              {{ option.label }}<template v-if="option.count !== undefined"> {{ option.count }}</template>
            </button>
          </template>
        </div>
      </div>
    </details>
  </div>
</template>
