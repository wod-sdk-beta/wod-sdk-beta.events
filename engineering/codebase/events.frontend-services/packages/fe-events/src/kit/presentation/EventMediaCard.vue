<script lang="ts">
import type { CatalogKindModel, EventImage, EventModel, TrackingModel, WorkflowStageModel } from '../../contracts';
import { EventsLocale } from '../text/EventsLocale';

/** Defines props for the event card. */
export interface EventMediaCardProps {
  /** Holds the event the card shows. */
  readonly event: EventModel;

  /** Sets the language of the labels and the facts. */
  readonly locale?: EventsLocale;

  /** Sets the person's calendar day, `YYYY-MM-DD`; the browser's by default. */
  readonly today?: string;

  /** Shortens date ranges whose endpoints both fall in today's year. */
  readonly isCurrentYearOmittedInRange?: boolean;

  /** Lists the catalog's kinds, to label the event's kind. */
  readonly kinds?: ReadonlyArray<CatalogKindModel>;

  /** Links the event's own page; the title emits `open` on a plain click either way. */
  readonly href?: string;

  /** Holds the organization's tracking of the event. */
  readonly tracking?: TrackingModel | null;

  /** Lists the organization's workflow stages, to label the tracking's stage. */
  readonly stages?: ReadonlyArray<WorkflowStageModel>;

  /** Names the workflow's default stage: an event at it, tracked or not, offers the quick stages. */
  readonly defaultStage?: string;

  /** Shows a badge for a stored tracking record in the default stage. */
  readonly showDefaultStageBadge?: boolean;

  /** Moves the ongoing status from the dates line to an icon before the kind pill. */
  readonly showOngoingBadge?: boolean;

  /** Lists the stages the top-end menu offers on an event at the default stage. */
  readonly quickStages?: ReadonlyArray<string>;

  /** Whether the person may write tracking; the menu shows only then. */
  readonly canTrack?: boolean;

  /** Whether a quick stage's write is running. */
  readonly isTrackPending?: boolean;

  /** Names the viewer's IANA zone, so the start time's zone shows only when it differs; the browser's by default. */
  readonly viewerZone?: string;

  /** Gives the source to try first for `facts.images[index]`; null keeps the image's own `url`. */
  readonly imageSrc?: (event: EventModel, image: EventImage, index: number) => string | null;

  /** Gives a CSS background-image for the built-in date tile. */
  readonly dateTileBackground?: (event: EventModel) => string;

  /** Caps the height of the text panel, including its bottom padding. */
  readonly panelHeight?: string;
}
</script>

<script setup lang="ts">
import { Button, ButtonVariant } from '@wod-sdk-beta/fe/presentation/actions';
import { InertPill, InertPillVariant, CardLink, MediaCard } from '@wod-sdk-beta/fe/presentation/display';
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger, MenuItem } from '@wod-sdk-beta/fe/presentation/nav';
import { Tooltip } from '@wod-sdk-beta/fe/presentation/overlays';
import { PressExtensions, UrlExtensions } from '@wod-sdk-beta/fe/foundation/dom';
import { Placement } from '@wod-sdk-beta/fe/foundation/primitives';
import { Shape, Size, Tone } from '@wod-sdk-beta/fe/foundation/styles';
import { Icon } from '@wod-sdk-beta/fe/foundation/icons';
import { Activity, Ellipsis, Flag } from 'lucide-vue-next';
import { computed, shallowRef } from 'vue';
import { DeadlineKind, EventAttendance, EventStatus, TrackingPriority } from '../../contracts';
import {
  DeadlineTone,
  deadlineDaysLeft,
  deadlineTone,
  eventMonthName,
  eventWhenRange,
  formatEventDates,
  formatEventWhen,
  isEventPast,
  localIsoDate,
  nextDeadline,
  readEventWhen,
} from '../dates/EventDates';
import { eventTitle } from '../facts/EventFactsText';
import { listingRemoved, sourceLabel } from '../facts/EventSources';
import { EventsLabels } from '../text/EventsLabels';
import { eventsText } from '../text/EventsMessages';
import type {
  EventCardActionsSlot,
  EventCardDetailSlot,
  EventCardFallbackSlot,
  EventCardMediaSlot,
  EventCardMetaSlot,
  EventCardPillsSlot,
  EventCardTitleSlot,
} from './EventMediaCardSlots';

/** Renders one event as an image-first card, each zone of it replaceable through a slot. */
defineOptions({ name: 'EventMediaCard' });

const props = withDefaults(defineProps<EventMediaCardProps>(), {
  locale: EventsLocale.En,
  today: undefined,
  isCurrentYearOmittedInRange: false,
  kinds: undefined,
  href: undefined,
  tracking: null,
  stages: undefined,
  defaultStage: undefined,
  showDefaultStageBadge: true,
  showOngoingBadge: false,
  quickStages: () => [],
  canTrack: false,
  isTrackPending: false,
  viewerZone: undefined,
  imageSrc: undefined,
  dateTileBackground: undefined,
  panelHeight: undefined,
});

const emit = defineEmits<{
  open: [id: string];
  /** Asks to move the event to a stage: a pick from the menu on an event at the default stage. */
  track: [eventId: string, stage: string];
}>();

const slots = defineSlots<{
  /** Replaces the curated image behind the card. */
  media?(props: EventCardMediaSlot): unknown;
  /** Replaces the date tile shown when there is no media. */
  fallback?(props: EventCardFallbackSlot): unknown;
  /** Replaces the pills at the top start. */
  pills?(props: EventCardPillsSlot): unknown;
  /** Replaces the high-priority mark and the quick-stage menu at the top end. */
  actions?(props: EventCardActionsSlot): unknown;
  /** Replaces the content of the title heading. */
  title?(props: EventCardTitleSlot): unknown;
  /** Replaces the dates · city line. */
  meta?(props: EventCardMetaSlot): unknown;
  /** Replaces the deadline-or-sources line. */
  detail?(props: EventCardDetailSlot): unknown;
}>();

const day = computed(() => props.today ?? localIsoDate());
const title = computed(() => eventTitle(props.event.facts, props.locale));
const titleId = computed(() => `event-media-card-${props.event.id}`);
const lower = (text: string) => text.toLocaleLowerCase(props.locale);
const lowerFirst = (text: string) => (text ? text.charAt(0).toLocaleLowerCase(props.locale) + text.slice(1) : text);

/** Holds the sources that failed to load. */
const failedSources = shallowRef<ReadonlyArray<string>>([]);
const image = computed(() => {
  const curated = props.event.facts.images?.[0];
  if (!curated) return null;
  const source = [props.imageSrc?.(props.event, curated, 0), UrlExtensions.safeWeb(curated.url)].find(
    (candidate): candidate is string => Boolean(candidate) && !failedSources.value.includes(candidate as string),
  );
  if (!source) return null;
  const attribution = curated.attribution ?? '';
  return { url: source, alt: attribution ? eventsText('imageBy', props.locale, { attribution }) : title.value };
});

const kind = computed(() => EventsLabels.kind(props.event.facts.kind, props.kinds, props.locale));
const stage = computed(() => props.tracking?.stage ?? null);
const stageLabel = computed(() => {
  if (!stage.value || (!props.showDefaultStageBadge && stage.value === props.defaultStage)) return '';
  return EventsLabels.stage(stage.value, props.stages, props.locale);
});
const status = computed(() => props.event.facts.status ?? EventStatus.Scheduled);
const cancelled = computed(() => status.value === EventStatus.Cancelled);
const statusPill = computed(() =>
  status.value === EventStatus.Cancelled || status.value === EventStatus.Postponed
    ? EventsLabels.status(status.value, props.locale)
    : '',
);
const online = computed(
  () => props.event.facts.attendance === EventAttendance.Online || status.value === EventStatus.MovedOnline,
);
const removed = computed(() => listingRemoved(props.event));
const finished = computed(() => isEventPast(props.event, day.value));
const dimmed = computed(() => cancelled.value || removed.value || finished.value);

const atDefault = computed(
  () => Boolean(props.defaultStage) && (props.tracking?.stage ?? props.defaultStage) === props.defaultStage,
);
const quick = computed(() =>
  props.canTrack && atDefault.value ? props.quickStages.filter((item) => item !== props.defaultStage) : [],
);
const highPriority = computed(() => props.tracking?.priority === TrackingPriority.High);

/** Holds the date tile's text: the day or `?`, the month or "TBA", the year or "this year". */
const tile = computed(() => {
  const start = readEventWhen(props.event.facts.starts);
  if (start?.year === undefined) return { big: '?', month: '', small: '', isUnknown: true };
  const currentYear = Number(day.value.slice(0, 4));
  return {
    big: start.day !== undefined ? String(start.day) : '?',
    month:
      start.month !== undefined
        ? eventMonthName(start.month, props.locale)
        : eventsText('tileUnknownMonth', props.locale),
    small: start.year === currentYear ? eventsText('tileThisYear', props.locale) : String(start.year),
    isUnknown: false,
  };
});

const dates = computed(() =>
  formatEventDates(props.event, props.locale, {
    ...(props.viewerZone ? { viewerZone: props.viewerZone } : {}),
    ...(props.isCurrentYearOmittedInRange ? { omitYearForRangesIn: Number(day.value.slice(0, 4)) } : {}),
  }),
);
const city = computed(() => props.event.facts.place?.city?.trim() ?? '');
/** Whether a dated start, today or earlier, still covers today; a month or year estimate never does. */
const ongoing = computed(() => {
  if (finished.value) return false;
  const start = eventWhenRange(props.event.facts.starts);
  if (!start || start.first !== start.last || start.first > day.value) return false;
  return (eventWhenRange(props.event.facts.ends) ?? start).last >= day.value;
});
const ongoingBadge = computed(() => props.showOngoingBadge && ongoing.value && !statusPill.value);
const hasPills = computed(() =>
  Boolean(ongoingBadge.value || kind.value || stageLabel.value || statusPill.value || online.value || removed.value),
);

/** Whether `date` (`YYYY-MM-DD`) lies 12 or more calendar months after `from`. */
function yearsAway(date: string, from: string): boolean {
  const months =
    (Number(date.slice(0, 4)) - Number(from.slice(0, 4))) * 12 + Number(date.slice(5, 7)) - Number(from.slice(5, 7));
  return months > 12 || (months === 12 && Number(date.slice(8, 10)) >= Number(from.slice(8, 10)));
}

const deadline = computed(() => {
  const next = nextDeadline(props.event.facts.deadlines, day.value);
  if (!next) return null;
  const parts = readEventWhen(next.at);
  const range = eventWhenRange(next.at);
  const days = deadlineDaysLeft(next, day.value);
  const date =
    parts?.month !== undefined && parts.day !== undefined && range
      ? `${parts.day} ${eventMonthName(parts.month, props.locale)}${yearsAway(range.first, day.value) ? ` ${parts.year}` : ''}`
      : formatEventWhen(next.at, props.locale);
  const label =
    next.kind === DeadlineKind.Application
      ? lowerFirst(eventsText('applyBy', props.locale, { date }))
      : eventsText('deadlineKindBy', props.locale, {
          kind: lower(EventsLabels.deadline(next.kind, props.locale)),
          date,
        });
  return {
    label,
    left: days === null ? '' : eventsText(days === 0 ? 'todayShort' : 'daysShort', props.locale, { count: days }),
    tone: days === null ? DeadlineTone.Upcoming : deadlineTone(days),
  };
});
const sources = computed(() => [
  ...new Set(
    (props.event.sources ?? []).map((item) => sourceLabel(item)).filter((name): name is string => Boolean(name)),
  ),
]);

function follow(event: MouseEvent) {
  if (!PressExtensions.isPlainClick(event)) return;
  event.preventDefault();
  emit('open', props.event.id);
}
const open = () => emit('open', props.event.id);
const track = (next: string) => emit('track', props.event.id, next);
</script>

<template>
  <MediaCard :is-dimmed="dimmed" :panel-height="panelHeight" data-test="event-media-card" :data-event-id="event.id">
    <template v-if="image || slots.media" #media>
      <slot name="media" :event="event" :tracking="tracking" :image="image">
        <img
          v-if="image"
          :src="image.url"
          :alt="image.alt"
          class="size-full object-cover"
          loading="lazy"
          referrerpolicy="no-referrer"
          data-test="event-image"
          @error="failedSources = [...failedSources, image.url]"
        />
      </slot>
    </template>

    <template #fallback>
      <slot name="fallback" :event="event" :tracking="tracking" :tile="tile" :kind-key="event.facts.kind">
        <div
          class="grid size-full place-items-center bg-gradient-to-br from-primary/30 via-primary-soft to-muted text-primary-soft-foreground"
          :style="{ backgroundImage: dateTileBackground?.(event) }"
          data-test="event-date-tile"
        >
          <div
            v-if="tile.isUnknown"
            class="-mt-34 flex h-[6.875rem] max-w-full items-center justify-center px-4 text-center"
          >
            <span class="text-6xl leading-none font-semibold tabular-nums opacity-50" data-test="tile-unknown">?</span>
          </div>
          <div v-else class="-mt-34 flex h-[6.875rem] max-w-full flex-col items-center px-4 text-center">
            <span
              class="text-6xl leading-none font-semibold tabular-nums"
              :class="tile.big === '?' ? 'opacity-50' : ''"
              data-test="tile-day"
            >
              {{ tile.big }}
            </span>
            <span class="mt-1 break-words text-2xl leading-none font-semibold" data-test="tile-month">
              {{ tile.month }}
            </span>
            <span class="mt-1 text-lg leading-none font-medium whitespace-nowrap" data-test="tile-year">
              {{ tile.small }}
            </span>
          </div>
        </div>
      </slot>
    </template>

    <template v-if="hasPills || slots.pills" #topStart>
      <slot
        name="pills"
        :event="event"
        :tracking="tracking"
        :kind="kind"
        :stage="stageLabel"
        :status="statusPill"
        :is-ongoing="ongoingBadge"
        :is-online="online"
        :is-removed="removed"
      >
        <div class="flex max-w-[10.5rem] flex-wrap items-center gap-1.5" data-test="event-pills">
          <Tooltip v-if="ongoingBadge">
            <InertPill
              :variant="InertPillVariant.GlassSuccess"
              class="aspect-square shrink-0 justify-center px-0 text-emerald-200"
              role="img"
              :aria-label="eventsText('ongoing', locale)"
              data-test="event-ongoing-badge"
            >
              <Icon :icon="Activity" :size="16" />
            </InertPill>
            <template #content>{{ eventsText('ongoing', locale) }}</template>
          </Tooltip>
          <InertPill v-if="kind" :variant="InertPillVariant.Tint" is-shrinkable data-test="event-kind">
            {{ lower(kind) }}
          </InertPill>
          <InertPill v-if="stageLabel" :variant="InertPillVariant.Tint" is-shrinkable data-test="event-stage">
            {{ lower(stageLabel) }}
          </InertPill>
          <InertPill v-if="statusPill" :variant="InertPillVariant.Tint" is-shrinkable data-test="event-status">
            {{ lower(statusPill) }}
          </InertPill>
          <InertPill v-if="online" :variant="InertPillVariant.Tint" is-shrinkable data-test="event-online">
            {{ lower(EventsLabels.attendance(EventAttendance.Online, locale)) }}
          </InertPill>
          <InertPill v-if="removed" :variant="InertPillVariant.Tint" is-shrinkable data-test="event-removed">
            {{ lower(eventsText('sourceStateGone', locale)) }}
          </InertPill>
        </div>
      </slot>
    </template>

    <template v-if="highPriority || quick.length || slots.actions" #topEnd>
      <slot
        name="actions"
        :event="event"
        :tracking="tracking"
        :is-high-priority="highPriority"
        :quick-stages="quick"
        :is-pending="isTrackPending"
        :track="track"
      >
        <span
          v-if="highPriority"
          role="img"
          :aria-label="eventsText('highPriority', locale)"
          :title="eventsText('highPriority', locale)"
          class="inline-flex size-8 items-center justify-center rounded-full border border-white/20 bg-black/35 text-white backdrop-blur-md"
          data-test="event-priority"
        >
          <Icon :icon="Flag" :size="15" />
        </span>
        <DropdownMenu v-if="quick.length" :placement="Placement.BottomEnd">
          <DropdownMenuTrigger as-child>
            <Button
              :variant="ButtonVariant.GlassSurface"
              :tone="Tone.Neutral"
              :size="Size.Sm"
              :shape="Shape.Circle"
              class="max-sm:size-10"
              :aria-label="eventsText('stage', locale)"
              :is-disabled="isTrackPending"
              data-test="event-stage-menu"
            >
              <Icon :icon="Ellipsis" :size="18" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent :aria-label="eventsText('stage', locale)">
            <MenuItem
              v-for="item in quick"
              :key="item"
              class="max-sm:min-h-10"
              :data-stage="item"
              data-test="event-quick-stage"
              @select="emit('track', event.id, item)"
            >
              {{ EventsLabels.stage(item, stages, locale) }}
            </MenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </slot>
    </template>

    <h3
      :id="titleId"
      :title="title"
      class="line-clamp-2 break-words text-[15px] leading-snug font-semibold"
      data-test="event-title"
    >
      <slot name="title" :event="event" :tracking="tracking" :title="title" :href="href" :open="open" :follow="follow">
        <CardLink as-child>
          <a
            v-if="href"
            :href="href"
            class="underline-offset-4 hover:underline focus-visible:underline"
            @click="follow"
            v-text="title"
          ></a>
          <button
            v-else
            type="button"
            class="text-start underline-offset-4 hover:underline focus-visible:underline"
            @click="emit('open', event.id)"
          >
            {{ title }}
          </button>
        </CardLink>
      </slot>
    </h3>
    <slot
      name="meta"
      :event="event"
      :tracking="tracking"
      :dates="dates"
      :city="city"
      :is-finished="finished"
      :is-ongoing="ongoing"
    >
      <p class="flex min-w-0 items-center gap-1.5 whitespace-nowrap text-[13px] leading-5 text-white/75">
        <!-- The dates keep their width up to the whole line; the city takes what is left and is the one cut. -->
        <span class="max-w-full shrink-0 truncate" :title="dates" data-test="event-dates">{{ dates }}</span>
        <span
          v-if="finished || (ongoing && !showOngoingBadge)"
          class="shrink-0 before:me-1.5 before:content-['·']"
          :class="ongoing ? 'text-emerald-200' : 'opacity-60'"
          :data-test="finished ? 'event-finished' : 'event-ongoing'"
        >
          {{ eventsText(finished ? 'finished' : 'ongoing', locale) }}
        </span>
        <span v-if="city" class="min-w-0 truncate before:me-1.5 before:content-['·']" data-test="event-city">
          {{ city }}
        </span>
      </p>
    </slot>
    <slot name="detail" :event="event" :tracking="tracking" :deadline="deadline" :sources="sources">
      <p
        v-if="deadline"
        class="flex min-w-0 items-center gap-1.5 whitespace-nowrap text-[13px] leading-5"
        :class="deadline.tone === DeadlineTone.Urgent ? 'text-red-300' : 'text-white/75'"
        :data-tone="deadline.tone"
        data-test="event-deadline"
      >
        <span class="truncate">{{ deadline.label }}</span>
        <span v-if="deadline.left" class="shrink-0 before:me-1.5 before:content-['·']">{{ deadline.left }}</span>
      </p>
      <p v-else-if="sources.length" class="truncate text-[13px] leading-5 text-white/60" data-test="event-sources">
        {{ sources.map(lower).join(' · ') }}
      </p>
    </slot>
  </MediaCard>
</template>
