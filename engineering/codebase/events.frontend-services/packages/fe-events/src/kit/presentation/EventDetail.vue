<script lang="ts">
import { HtmlElement } from '@wod-sdk-beta/fe/foundation/dom';
import type { CatalogKindModel, EventImage, EventModel } from '../../contracts';
import type { EventCalendarOptions } from '../calendar/EventCalendar';
import type { EventsClient } from '../client/CreateEventsClient';
import type { EventRegion } from '../facts/EventRegions';
import type { TrackingShownField } from '../facts/TrackingFields';
import { EventsLocale } from '../text/EventsLocale';

/** Defines props for the event detail. */
export interface EventDetailProps {
  /** Reads the event, and its tracking under `showTracking`. */
  readonly client: EventsClient;

  /** Names the catalog the event is in. */
  readonly catalog: string;

  /** Names the event. */
  readonly eventId: string;

  /** Sets the language of the labels and the facts. */
  readonly locale?: EventsLocale;

  /** Sets the heading level, for a standalone event page or an embedded detail. */
  readonly titleTag?: typeof HtmlElement.H1 | typeof HtmlElement.H2;

  /** Sets the person's calendar day, `YYYY-MM-DD`; the browser's by default. */
  readonly today?: string;

  /** Lists the catalog's kinds, for the labels. */
  readonly kinds?: ReadonlyArray<CatalogKindModel>;

  /** Shows the organization's tracking beside the event. */
  readonly showTracking?: boolean;

  /** Whether the tracking form may write (`events:track`). */
  readonly canTrack?: boolean;

  /** Lists the consumer's regions, to show the event's scope from its country. */
  readonly regions?: ReadonlyArray<EventRegion>;

  /** Lists the tracking fields shown read-only beside the facts, under `showTracking`. */
  readonly shownFields?: ReadonlyArray<TrackingShownField>;

  /** Lists the tracking field keys the tracking form leaves out. */
  readonly hiddenFields?: ReadonlyArray<string>;

  /** Shows the event's own calendar file. */
  readonly showCalendar?: boolean;

  /** Shapes the calendar file: its name, `PRODID` and `UID` suffix. */
  readonly calendarOptions?: EventCalendarOptions;

  /** Names the viewer's IANA zone, so the start time's zone shows only when it differs; the browser's by default. */
  readonly viewerZone?: string;

  /** Gives the source to show for `facts.images[index]`; null keeps the image's own `url`. */
  readonly imageSrc?: (event: EventModel, image: EventImage, index: number) => string | null;
}
</script>

<script setup lang="ts">
import { Button, ButtonVariant } from '@wod-sdk-beta/fe/presentation/actions';
import { InertPill, InertPillVariant } from '@wod-sdk-beta/fe/presentation/display';
import { SkeletonState } from '@wod-sdk-beta/fe/presentation/feedback';
import { computed, onMounted, shallowRef, watch } from 'vue';
import { ResultExtensions } from '@wod-sdk-beta/fe/foundation/results';
import { UrlExtensions } from '@wod-sdk-beta/fe/foundation/dom';
import { Size } from '@wod-sdk-beta/fe/foundation/styles';
import { EventReviewState, EventSourceState, EventStatus, type TrackingModel } from '../../contracts';
import { createEventCalendar, downloadEventCalendar } from '../calendar/EventCalendar';
import type { EventsResult } from '../client/CreateEventsClient';
import {
  daysLeftLabel,
  deadlineDaysLeft,
  deadlineTone,
  formatEventDates,
  formatEventWhen,
  formatTimestamp,
  localIsoDate,
} from '../dates/EventDates';
import {
  distinctEventImages,
  eventTitle,
  eventTitleLanguage,
  formatEventPlace,
  formatOfferPrice,
  languageName,
} from '../facts/EventFactsText';
import { regionOfCountry } from '../facts/EventRegions';
import { listingRemoved, sourceLabel } from '../facts/EventSources';
import { shownFieldValue } from '../facts/TrackingFields';
import { useSourceRequest } from '../hooks/UseSourceRequest';
import { EventsLabels } from '../text/EventsLabels';
import { pickText } from '../text/EventsLocale';
import { eventsText, type EventsMessageKey } from '../text/EventsMessages';
import { provideSdkLocale } from '../text/ProvideSdkLocale';
import FailureNotice from './FailureNotice.vue';
import TrackingForm from './TrackingForm.vue';

/** Renders one event with every reviewed fact, and the organization's tracking beside it when asked. */
defineOptions({ name: 'EventDetail' });

const props = withDefaults(defineProps<EventDetailProps>(), {
  locale: EventsLocale.En,
  titleTag: HtmlElement.H2,
  today: undefined,
  kinds: undefined,
  showTracking: false,
  canTrack: true,
  regions: undefined,
  shownFields: () => [],
  hiddenFields: () => [],
  showCalendar: true,
  calendarOptions: undefined,
  viewerZone: undefined,
  imageSrc: undefined,
});

const emit = defineEmits<{
  /** Fires when the tracking form's draft starts or stops differing from what is stored. */
  dirty: [dirty: boolean];
  /** Fires with the tracking the form saved. */
  trackingSaved: [tracking: TrackingModel];
  /** Identifies the open event to a consumer's page chrome. */
  'title-change': [title: string | null];
}>();
defineSlots<{ 'header-actions'?(props: { event: EventModel }): unknown }>();

provideSdkLocale(() => props.locale);

/** What one read answers: the event, and the organization's record of it when tracking is shown. */
interface EventRead {
  readonly event: EventModel;
  readonly tracking: TrackingModel | null;
}

const calendarFailed = shallowRef(false);
const readSources = [() => props.catalog, () => props.eventId, () => props.client, () => props.showTracking];
const request = useSourceRequest(async (signal): EventsResult<EventRead> => {
  if (!props.showTracking) {
    const result = await props.client.getEvent(props.catalog, props.eventId, signal);
    return result.ok ? ResultExtensions.ok({ event: result.value, tracking: null }) : result;
  }
  const result = await props.client.getTracking(props.catalog, props.eventId, signal);
  if (!result.ok) return result;
  return ResultExtensions.ok({ event: result.value.event, tracking: result.value.tracking ?? null });
}, readSources);
const failure = request.failure;
/** Holds the record shown: the one read, replaced by what the form saves after it. */
const tracking = shallowRef<TrackingModel | null>(null);
watch(request.value, (read) => (tracking.value = read?.tracking ?? null), { flush: 'sync' });
/** Holds the event shown; none beside a failure, so an older one never reads as the one that failed. */
const event = computed(() => (failure.value ? null : (request.value.value?.event ?? null)));
const facts = computed(() => event.value?.facts);
const heading = computed(() => (facts.value ? eventTitle(facts.value, props.locale) : null));
watch(heading, (title) => emit('title-change', title), { immediate: true });
const day = computed(() => props.today ?? localIsoDate());
/** Holds the image sources that failed to load, as `index source`. */
const failedImages = shallowRef<ReadonlyArray<string>>([]);
const images = computed(() => {
  const current = event.value;
  return distinctEventImages(facts.value?.images).flatMap(({ image, index }) => {
    const source = [current ? props.imageSrc?.(current, image, index) : null, UrlExtensions.safeWeb(image.url)].find(
      (candidate): candidate is string => Boolean(candidate) && !failedImages.value.includes(`${index} ${candidate}`),
    );
    return source ? [{ ...image, index, source }] : [];
  });
});
const links = computed(() => {
  const candidates: ReadonlyArray<{ readonly key: EventsMessageKey; readonly url: string | undefined }> = [
    { key: 'website', url: UrlExtensions.safeWeb(facts.value?.website) },
    { key: 'tickets', url: UrlExtensions.safeWeb(facts.value?.ticketUrl) },
    { key: 'joinOnline', url: UrlExtensions.safeWeb(facts.value?.onlineUrl) },
  ];
  return candidates.filter(
    (link): link is { readonly key: EventsMessageKey; readonly url: string } => link.url !== undefined,
  );
});
/** Holds the languages as names (`Russian`), each once. */
const languages = computed(() => [
  ...new Set(
    (facts.value?.languages ?? [])
      .map((tag) => languageName(tag, props.locale))
      .filter((name): name is string => name !== null),
  ),
]);
const summary = computed(() => pickText(facts.value?.summary, props.locale));
const place = computed(() => (facts.value ? formatEventPlace(facts.value, props.locale) : ''));
const address = computed(() => facts.value?.place?.address ?? '');
const dates = computed(() =>
  event.value
    ? formatEventDates(event.value, props.locale, props.viewerZone ? { viewerZone: props.viewerZone } : {})
    : '',
);
const titleLanguage = computed(() => (facts.value ? eventTitleLanguage(facts.value, props.locale) : null));
const scope = computed(() => {
  if (!props.regions?.length || !facts.value) return null;
  const region = regionOfCountry(facts.value.place?.country, props.regions);
  return region ? pickText(region.label, props.locale) || region.key : eventsText('scopeUnknown', props.locale);
});
const removed = computed(() => (event.value ? listingRemoved(event.value) : false));
const sources = computed(() =>
  (event.value?.sources ?? []).map((source) => ({
    source,
    label: sourceLabel(source) ?? eventsText('unnamedSource', props.locale),
    url: UrlExtensions.safeWeb(source.url),
  })),
);
const sourceUpdated = computed(() =>
  event.value && tracking.value && event.value.updatedAtUtc > tracking.value.updatedAtUtc
    ? event.value.updatedAtUtc
    : null,
);
const fields = computed(() =>
  props.showTracking
    ? props.shownFields
        .map((field) => ({
          key: field.key,
          label: pickText(field.label, props.locale) || field.key,
          value: shownFieldValue(tracking.value?.fields, field.key),
          empty: field.empty ? pickText(field.empty, props.locale) : '',
        }))
        .filter((field) => field.value !== null || field.empty)
    : [],
);
const calendarFile = computed(() =>
  props.showCalendar && event.value ? createEventCalendar(event.value, props.locale, props.calendarOptions) : null,
);
const stateVariant = (state: EventSourceState | null | undefined) =>
  state === EventSourceState.Gone
    ? InertPillVariant.Danger
    : state === EventSourceState.Suspect || state === EventSourceState.Unmatched
      ? InertPillVariant.Warning
      : InertPillVariant.Neutral;

function downloadCalendar() {
  calendarFailed.value = calendarFile.value ? !downloadEventCalendar(calendarFile.value) : true;
}

function saved(next: TrackingModel) {
  tracking.value = next;
  emit('trackingSaved', next);
}

onMounted(() => request.run());
watch(readSources, () => {
  failedImages.value = [];
  calendarFailed.value = false;
  void request.run();
});
</script>

<template>
  <div class="space-y-4">
    <div v-if="request.isPending.value && !event && !failure" class="space-y-3" aria-busy="true">
      <span role="status" class="sr-only">{{ eventsText('loadingEvent', locale) }}</span>
      <div class="space-y-3" aria-hidden="true">
        <SkeletonState class="h-8 w-3/5" />
        <SkeletonState class="h-4 w-2/5" />
        <SkeletonState class="h-32 w-full" />
      </div>
    </div>
    <template v-else-if="failure">
      <component :is="titleTag" class="text-xl font-semibold">{{ eventsText('eventUnavailable', locale) }}</component>
      <FailureNotice :failure="failure" :locale="locale" can-retry @retry="request.run()" />
    </template>
    <article v-else-if="event && facts" class="space-y-5" aria-labelledby="event-detail-title">
      <header class="space-y-2">
        <div class="flex flex-wrap gap-2">
          <InertPill v-if="event.review !== EventReviewState.Published" :variant="InertPillVariant.Warning">
            {{ EventsLabels.review(event.review, locale) }}
          </InertPill>
          <InertPill v-if="facts.kind" :variant="InertPillVariant.Outline">
            {{ EventsLabels.kind(facts.kind, kinds, locale) }}
          </InertPill>
          <InertPill
            v-if="facts.status && facts.status !== EventStatus.Scheduled"
            :variant="facts.status === EventStatus.Cancelled ? InertPillVariant.Danger : InertPillVariant.Info"
          >
            {{ EventsLabels.status(facts.status, locale) }}
          </InertPill>
          <InertPill v-if="scope" :variant="InertPillVariant.Neutral" data-test="event-scope">{{ scope }}</InertPill>
          <InertPill v-if="removed" :variant="InertPillVariant.Warning" data-test="event-removed">
            {{ eventsText('listingRemoved', locale) }}
          </InertPill>
        </div>
        <component :is="titleTag" id="event-detail-title" class="break-words text-2xl font-semibold">
          <span :class="{ 'line-through': facts.status === EventStatus.Cancelled }">{{ heading }}</span>
          <span
            v-if="titleLanguage"
            class="ml-2 rounded border border-border px-1 align-middle text-xs font-medium text-muted-foreground"
            :title="eventsText('titleLanguage', locale, { language: titleLanguage })"
            data-test="title-language"
            v-text="titleLanguage"
          ></span>
        </component>
        <p v-if="sourceUpdated" class="text-sm text-info" data-test="event-source-updated">
          {{ eventsText('updatedBySource', locale, { date: formatTimestamp(sourceUpdated, locale) }) }}
        </p>
        <p v-if="facts.organizer?.name" class="text-sm text-muted-foreground">
          <a
            v-if="UrlExtensions.safeWeb(facts.organizer.website)"
            :href="UrlExtensions.safeWeb(facts.organizer.website)"
            rel="noopener noreferrer"
            target="_blank"
            class="underline"
          >
            {{ facts.organizer.name }}
          </a>
          <template v-else>{{ facts.organizer.name }}</template>
        </p>
        <slot name="header-actions" :event="event"></slot>
      </header>

      <div v-if="images.length" class="flex gap-3 overflow-x-auto" data-test="event-images">
        <figure v-for="(image, index) in images" :key="`${image.index} ${image.source}`" class="shrink-0">
          <img
            :src="image.source"
            :alt="
              image.attribution
                ? eventsText('imageBy', locale, { attribution: image.attribution })
                : eventsText('eventPhoto', locale, { title: heading ?? '', index: index + 1 })
            "
            class="h-48 rounded-md object-cover"
            loading="lazy"
            referrerpolicy="no-referrer"
            data-test="event-image"
            @error="failedImages = [...failedImages, `${image.index} ${image.source}`]"
          />
          <figcaption v-if="image.attribution" class="mt-1 text-xs text-muted-foreground">
            {{ image.attribution }}
          </figcaption>
        </figure>
      </div>

      <p v-if="summary" class="whitespace-pre-line">{{ summary }}</p>

      <!-- Two columns capped in width, so WHEN and WHERE stay a reading distance apart on a wide screen. -->
      <dl class="grid max-w-3xl gap-x-10 gap-y-4 sm:grid-cols-2">
        <div>
          <dt class="text-xs font-medium uppercase text-muted-foreground">{{ eventsText('when', locale) }}</dt>
          <dd class="font-medium" data-test="event-dates">{{ dates }}</dd>
          <dd v-if="calendarFile">
            <!-- A link-shaped button with no border of its own, so its text starts where the labels above it do. -->
            <Button
              :size="Size.Sm"
              :variant="ButtonVariant.Link"
              class="min-h-11 border-0 lg:min-h-8"
              data-test="event-calendar"
              @click="downloadCalendar"
            >
              {{ eventsText('downloadCalendar', locale) }}
            </Button>
            <span v-if="calendarFailed" class="text-sm text-destructive" role="alert">
              {{ eventsText('downloadFailed', locale) }}
            </span>
          </dd>
        </div>
        <div v-if="place || address || facts.attendance">
          <dt class="text-xs font-medium uppercase text-muted-foreground">{{ eventsText('where', locale) }}</dt>
          <dd v-if="place">{{ place }}</dd>
          <dd v-if="address" class="text-sm text-muted-foreground">{{ address }}</dd>
          <dd v-if="facts.attendance" class="text-sm text-muted-foreground">
            {{ EventsLabels.attendance(facts.attendance, locale) }}
            <template v-if="facts.audience"> · {{ EventsLabels.audience(facts.audience, locale) }}</template>
          </dd>
        </div>
        <div v-if="languages.length">
          <dt class="text-xs font-medium uppercase text-muted-foreground">{{ eventsText('languages', locale) }}</dt>
          <dd data-test="event-languages">{{ languages.join(', ') }}</dd>
        </div>
        <div v-for="field in fields" :key="field.key" :data-test="`event-field-${field.key}`">
          <dt class="text-xs font-medium uppercase text-muted-foreground">{{ field.label }}</dt>
          <dd class="whitespace-pre-line" :class="{ 'text-muted-foreground': field.value === null }">
            {{ field.value ?? field.empty }}
          </dd>
        </div>
        <div v-if="facts.tags?.length">
          <dt class="text-xs font-medium uppercase text-muted-foreground">{{ eventsText('tags', locale) }}</dt>
          <dd class="flex flex-wrap gap-1">
            <InertPill v-for="tag in facts.tags" :key="tag" :variant="InertPillVariant.Neutral">{{ tag }}</InertPill>
          </dd>
        </div>
      </dl>

      <section v-if="facts.deadlines?.length" class="space-y-2" aria-labelledby="event-deadlines-title">
        <h3 id="event-deadlines-title" class="font-semibold">{{ eventsText('deadlines', locale) }}</h3>
        <ul class="space-y-1 text-sm">
          <li
            v-for="(deadline, index) in facts.deadlines"
            :key="index"
            class="flex flex-wrap items-center gap-x-2"
            data-test="event-deadline"
          >
            <span class="font-medium">{{ deadline.label || EventsLabels.deadline(deadline.kind, locale) }}:</span>
            <span>{{ formatEventWhen(deadline.at, locale) }}</span>
            <span
              v-if="deadlineDaysLeft(deadline, day) !== null"
              :data-tone="deadlineTone(deadlineDaysLeft(deadline, day) ?? 0)"
              class="text-muted-foreground"
            >
              · {{ daysLeftLabel(deadlineDaysLeft(deadline, day) ?? 0, locale) }}
            </span>
            <a
              v-if="UrlExtensions.safeWeb(deadline.url)"
              :href="UrlExtensions.safeWeb(deadline.url)"
              target="_blank"
              rel="noopener noreferrer"
              class="underline"
            >
              {{ eventsText('links', locale) }}
            </a>
          </li>
        </ul>
      </section>

      <section v-if="facts.offers?.length" class="space-y-2" aria-labelledby="event-offers-title">
        <h3 id="event-offers-title" class="font-semibold">{{ eventsText('offers', locale) }}</h3>
        <ul class="space-y-1 text-sm">
          <li v-for="(offer, index) in facts.offers" :key="index" class="flex flex-wrap gap-x-2">
            <span class="font-medium">{{ offer.name || EventsLabels.offer(offer.kind, locale) }}:</span>
            <span>{{ formatOfferPrice(offer, locale) }}</span>
            <span v-if="offer.terms" class="text-muted-foreground">· {{ offer.terms }}</span>
            <a
              v-if="UrlExtensions.safeWeb(offer.url)"
              :href="UrlExtensions.safeWeb(offer.url)"
              target="_blank"
              rel="noopener noreferrer"
              class="underline"
            >
              {{ eventsText('links', locale) }}
            </a>
          </li>
        </ul>
      </section>

      <section v-if="links.length" class="space-y-2" aria-labelledby="event-links-title">
        <h3 id="event-links-title" class="font-semibold">{{ eventsText('links', locale) }}</h3>
        <ul class="flex flex-wrap gap-3 text-sm">
          <li v-for="link in links" :key="link.key">
            <a :href="link.url" target="_blank" rel="noopener noreferrer" class="underline">{{
              eventsText(link.key, locale)
            }}</a>
          </li>
        </ul>
      </section>

      <section v-if="event.sources?.length" class="space-y-2" aria-labelledby="event-sources-title">
        <h3 id="event-sources-title" class="font-semibold">{{ eventsText('sources', locale) }}</h3>
        <ul class="space-y-1 text-sm">
          <li
            v-for="item in sources"
            :key="`${item.source.kind}-${item.source.id}`"
            class="flex flex-wrap items-center gap-x-2 gap-y-1"
            data-test="event-source"
          >
            <a
              v-if="item.url"
              :href="item.url"
              target="_blank"
              rel="noopener noreferrer"
              class="inline-flex items-center font-medium underline max-lg:min-h-11 max-lg:min-w-11"
            >
              {{ item.label }}
            </a>
            <span v-else class="font-medium">{{ item.label }}</span>
            <InertPill v-if="item.source.state" :variant="stateVariant(item.source.state)">
              {{ EventsLabels.sourceState(item.source.state, locale) }}
            </InertPill>
            <span class="text-xs text-muted-foreground">
              {{ eventsText('firstSeen', locale) }} {{ formatTimestamp(item.source.firstSeenAtUtc, locale) }} ·
              {{ eventsText('lastSeen', locale) }} {{ formatTimestamp(item.source.lastSeenAtUtc, locale) }}
            </span>
          </li>
        </ul>
      </section>
    </article>

    <TrackingForm
      v-if="showTracking && event"
      :client="client"
      :catalog="catalog"
      :event-id="eventId"
      :locale="locale"
      :can-edit="canTrack"
      :hidden-fields="hiddenFields"
      @saved="saved"
      @dirty="(value) => emit('dirty', value)"
    />
  </div>
</template>
