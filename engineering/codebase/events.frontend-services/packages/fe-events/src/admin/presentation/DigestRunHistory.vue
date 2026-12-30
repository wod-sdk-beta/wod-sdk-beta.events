<script lang="ts">
import type { EventsClient } from '../../kit/client/CreateEventsClient';
import { EventsLocale } from '../../kit/text/EventsLocale';

/** Defines props for a digest's run history. */
export interface DigestRunHistoryProps {
  /** Lists the runs. */
  readonly client: EventsClient;

  /** Names the catalog the digest belongs to. */
  readonly catalog: string;

  /** Names the digest. */
  readonly digestId: string;

  /** Sets the language of the labels. */
  readonly locale?: EventsLocale;
}
</script>

<script setup lang="ts">
import { Button, ButtonVariant, RefreshButton } from '@wod-sdk-beta/fe/presentation/actions';
import {
  InertPill,
  InertPillVariant,
  CollapsibleGroup,
  CollapsibleGroupContent,
  CollapsibleGroupTrigger,
} from '@wod-sdk-beta/fe/presentation/display';
import { SkeletonState } from '@wod-sdk-beta/fe/presentation/feedback';
import { Size } from '@wod-sdk-beta/fe/foundation/styles';
import { onMounted, shallowRef, watch } from 'vue';
import { DigestRunStatus, DigestRunTrigger, type DigestRecipientStatus, type DigestRunModel } from '../../contracts';
import { formatTimestamp } from '../../kit/dates/EventDates';
import { useSourceRequest } from '../../kit/hooks/UseSourceRequest';
import FailureNotice from '../../kit/presentation/FailureNotice.vue';
import { EventsFailureContext } from '../../kit/text/EventsLabels';
import { eventsText, type EventsMessageKey } from '../../kit/text/EventsMessages';
import { provideSdkLocale } from '../../kit/text/ProvideSdkLocale';
import { countedRecipientStatuses, recipientStatusKeys } from '../digests/RecipientStatus';
import { TelegramText } from '../digests/TelegramText';
import DigestRecipients from './DigestRecipients.vue';

/** Renders a digest's runs, newest first; a run opens to its recipients, messages and notes. */
defineOptions({ name: 'DigestRunHistory' });

const props = withDefaults(defineProps<DigestRunHistoryProps>(), { locale: EventsLocale.En });

provideSdkLocale(() => props.locale);

const request = useSourceRequest(
  (signal, cursor: string | undefined) =>
    props.client.listDigestRuns(props.catalog, props.digestId, cursor ? { cursor } : {}, signal),
  [() => props.catalog, () => props.digestId, () => props.client],
);
const runs = shallowRef<ReadonlyArray<DigestRunModel>>([]);
const next = shallowRef<string | null>(null);
const open = shallowRef<string | null>(null);

const failure = request.failure;

async function load(more = false) {
  const page = await request.run(more ? (next.value ?? undefined) : undefined);
  if (!page) return;
  runs.value = more ? [...runs.value, ...page.items] : page.items;
  next.value = page.nextCursor ?? null;
}

const statusKeys: Readonly<Record<DigestRunStatus, EventsMessageKey>> = {
  [DigestRunStatus.Running]: 'runRunning',
  [DigestRunStatus.Completed]: 'runCompleted',
  [DigestRunStatus.Partial]: 'runPartial',
  [DigestRunStatus.Failed]: 'runFailed',
  [DigestRunStatus.Empty]: 'runEmpty',
  [DigestRunStatus.Missed]: 'runMissed',
};
const statusVariants: Readonly<Record<DigestRunStatus, InertPillVariant>> = {
  [DigestRunStatus.Running]: InertPillVariant.Info,
  [DigestRunStatus.Completed]: InertPillVariant.Success,
  [DigestRunStatus.Partial]: InertPillVariant.Warning,
  [DigestRunStatus.Failed]: InertPillVariant.Danger,
  [DigestRunStatus.Empty]: InertPillVariant.Neutral,
  [DigestRunStatus.Missed]: InertPillVariant.Warning,
};
const count = (run: DigestRunModel, status: DigestRecipientStatus) =>
  (run.recipients ?? []).filter((item) => item.status === status).length;
/** Writes a run's recipient tally in plain words: "Delivered 1 · No Telegram link 0 · Muted 0 · Failed 0". */
const tally = (run: DigestRunModel) =>
  countedRecipientStatuses
    .map((status) => `${eventsText(recipientStatusKeys[status], props.locale)} ${count(run, status)}`)
    .join(' · ');

defineExpose({ reload: () => load() });
onMounted(() => load());
watch([() => props.catalog, () => props.digestId, () => props.client], () => {
  runs.value = [];
  next.value = null;
  void load();
});
</script>

<template>
  <section class="space-y-3" aria-labelledby="digest-runs-title" data-test="digest-runs">
    <header class="flex items-center justify-between gap-2">
      <h3 id="digest-runs-title" class="text-sm font-semibold">{{ eventsText('digestRuns', locale) }}</h3>
      <RefreshButton :size="Size.Md" :is-refreshing="request.isPending.value" @click="load()" />
    </header>
    <div v-if="request.isPending.value && runs.length === 0 && !failure" class="space-y-2" aria-hidden="true">
      <SkeletonState v-for="index in 2" :key="index" class="h-10 w-full" />
    </div>
    <FailureNotice
      v-else-if="failure"
      :failure="failure"
      :locale="locale"
      :context="EventsFailureContext.Admin"
      can-retry
      @retry="load()"
    />
    <p v-else-if="runs.length === 0" class="text-sm text-muted-foreground">{{ eventsText('digestNoRuns', locale) }}</p>
    <ol v-else class="space-y-2">
      <li
        v-for="run in runs"
        :key="run.id"
        class="rounded-md border border-border p-3"
        data-test="digest-run"
        :data-status="run.status"
      >
        <CollapsibleGroup :open="open === run.id" @update:open="open = $event ? run.id : null">
          <CollapsibleGroupTrigger class="flex min-h-10 w-full flex-wrap items-center gap-2 text-left text-sm">
            <time :datetime="run.startedAtUtc" class="font-medium">{{
              formatTimestamp(run.startedAtUtc, locale)
            }}</time>
            <span class="text-muted-foreground">{{
              eventsText(run.trigger === DigestRunTrigger.Manual ? 'triggerManual' : 'triggerSchedule', locale)
            }}</span>
            <InertPill :variant="statusVariants[run.status] ?? InertPillVariant.Neutral">
              {{ statusKeys[run.status] ? eventsText(statusKeys[run.status], locale) : run.status }}
            </InertPill>
            <span class="text-muted-foreground">
              {{ eventsText('digestMatched', locale, { selected: run.selected, matched: run.matched }) }}
            </span>
            <span class="ml-auto text-xs text-muted-foreground" data-test="digest-run-counts">{{ tally(run) }}</span>
          </CollapsibleGroupTrigger>
          <CollapsibleGroupContent>
            <div class="space-y-3 pt-3">
              <DigestRecipients :recipients="run.recipients ?? []" :locale="locale" />
              <TelegramText v-for="text in run.texts ?? []" :key="text.language" :text="text.text" />
              <ul v-if="run.notes?.length" class="list-disc pl-5 text-sm text-muted-foreground">
                <li v-for="note in run.notes" :key="note">{{ note }}</li>
              </ul>
            </div>
          </CollapsibleGroupContent>
        </CollapsibleGroup>
      </li>
    </ol>
    <Button
      v-if="next"
      :size="Size.Md"
      :variant="ButtonVariant.Outline"
      :is-loading="request.isPending.value"
      @click="load(true)"
    >
      {{ eventsText('digestLoadMore', locale) }}
    </Button>
  </section>
</template>
