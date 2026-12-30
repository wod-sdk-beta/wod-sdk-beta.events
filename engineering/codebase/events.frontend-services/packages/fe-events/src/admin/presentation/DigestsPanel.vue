<script lang="ts">
import { DigestChannelConstants, type DigestSpec, type WorkflowModel } from '../../contracts';
import type { EventsClient } from '../../kit/client/CreateEventsClient';
import { EventsLocale } from '../../kit/text/EventsLocale';

/** Defines props for the panel of a catalog's digests. */
export interface DigestsPanelProps {
  /** Lists the digests and serves the editor and the history. */
  readonly client: EventsClient;

  /** Names the catalog whose events the digests send. */
  readonly catalog: string;

  /** Sets the language of the labels. */
  readonly locale?: EventsLocale;

  /** Holds a new digest's fields, such as the product's default schedule and recipients. */
  readonly defaults?: Partial<DigestSpec>;

  /** Lists the channels to offer. */
  readonly channels?: ReadonlyArray<string>;

  /** Fixes each event's link to the product's own page. */
  readonly linkTemplate?: string | null;

  /** Holds the organization's stages for the editor's stage pickers; none reads its workflow through the client. */
  readonly workflow?: Pick<WorkflowModel, 'stages' | 'defaultStage'> | null;
}
</script>

<script setup lang="ts">
import { Button, RefreshButton } from '@wod-sdk-beta/fe/presentation/actions';
import { InertPill, InertPillVariant } from '@wod-sdk-beta/fe/presentation/display';
import { SkeletonState } from '@wod-sdk-beta/fe/presentation/feedback';
import { Size } from '@wod-sdk-beta/fe/foundation/styles';
import { computed, onMounted, shallowRef, useTemplateRef, watch } from 'vue';
import type { DigestModel } from '../../contracts';
import { useSourceRequest } from '../../kit/hooks/UseSourceRequest';
import FailureNotice from '../../kit/presentation/FailureNotice.vue';
import { EventsFailureContext } from '../../kit/text/EventsLabels';
import { eventsText } from '../../kit/text/EventsMessages';
import { provideSdkLocale } from '../../kit/text/ProvideSdkLocale';
import { formatInZone } from '../digests/DigestDraft';
import DigestEditor from './DigestEditor.vue';
import DigestRunHistory from './DigestRunHistory.vue';

/** Renders the organization's digests of one catalog: the list, the editor of the chosen one and its runs. */
defineOptions({ name: 'DigestsPanel' });

const props = withDefaults(defineProps<DigestsPanelProps>(), {
  locale: EventsLocale.En,
  defaults: () => ({}),
  channels: () => [DigestChannelConstants.telegram],
  linkTemplate: null,
  workflow: null,
});

provideSdkLocale(() => props.locale);

const list = useSourceRequest(
  (signal) => props.client.listDigests(props.catalog, signal),
  [() => props.catalog, () => props.client],
);
const selected = shallowRef<string | null>(null);
const creating = shallowRef(false);
const history = useTemplateRef<InstanceType<typeof DigestRunHistory>>('history');
/** Whether the list of digests shows: with more than one, or while a new one is written beside another. */
const showList = computed(() => {
  const count = list.value.value?.length ?? 0;
  return count > 1 || (creating.value && count > 0);
});

const failure = list.failure;

async function load() {
  const digests = await list.run();
  if (!digests) return;
  if (selected.value && !digests.some((digest) => digest.id === selected.value)) selected.value = null;
  if (!selected.value && !creating.value && digests.length > 0) selected.value = digests[0]!.id;
  if (digests.length === 0) creating.value = true;
}

function startNew() {
  selected.value = null;
  creating.value = true;
}

function choose(digest: DigestModel) {
  creating.value = false;
  selected.value = digest.id;
}

async function onSaved(digest: DigestModel) {
  creating.value = false;
  selected.value = digest.id;
  await list.run();
}

async function onDeleted() {
  selected.value = null;
  creating.value = false;
  await load();
}

async function onSent() {
  history.value?.reload();
  await list.run();
}

onMounted(load);
watch([() => props.catalog, () => props.client], () => {
  selected.value = null;
  creating.value = false;
  void load();
});
</script>

<template>
  <section class="space-y-4" aria-labelledby="digests-title" data-test="digests-panel">
    <header class="flex flex-wrap items-center justify-between gap-2">
      <h2 id="digests-title" class="text-lg font-semibold">{{ eventsText('digests', locale) }}</h2>
      <div class="flex gap-2">
        <RefreshButton :size="Size.Md" :is-refreshing="list.isPending.value" @click="load" />
        <Button :size="Size.Md" data-test="digest-new" @click="startNew">{{ eventsText('digestNew', locale) }}</Button>
      </div>
    </header>

    <div v-if="list.isPending.value && !list.value.value && !failure" class="space-y-2" aria-hidden="true">
      <SkeletonState v-for="index in 2" :key="index" class="h-12 w-full" />
    </div>
    <FailureNotice
      v-else-if="failure"
      :failure="failure"
      :locale="locale"
      :context="EventsFailureContext.Admin"
      can-retry
      @retry="load"
    />
    <template v-else>
      <p v-if="!list.value.value?.length" class="text-sm text-muted-foreground">
        {{ eventsText('digestNone', locale) }}
      </p>
      <ul v-else-if="showList" class="divide-y divide-border rounded-md border border-border" data-test="digest-list">
        <li v-for="digest in list.value.value" :key="digest.id">
          <button
            type="button"
            class="flex min-h-10 w-full flex-wrap items-center gap-2 px-3 py-2 text-left text-sm"
            :class="{ 'bg-muted/40 font-semibold': digest.id === selected }"
            data-test="digest-item"
            @click="choose(digest)"
          >
            <span>{{ digest.name }}</span>
            <InertPill v-if="!digest.enabled" :variant="InertPillVariant.Neutral">
              {{ eventsText('digestOff', locale) }}
            </InertPill>
            <!-- The open digest's next run is in the editor right below; the other rows keep theirs. -->
            <span
              v-if="digest.enabled && digest.nextRunAtUtc && digest.id !== selected"
              class="ml-auto text-muted-foreground"
            >
              {{ eventsText('digestNextRun', locale) }}:
              {{ formatInZone(digest.nextRunAtUtc, digest.schedule.timeZone, locale) }}
            </span>
          </button>
        </li>
      </ul>
    </template>

    <DigestEditor
      v-if="selected || creating"
      :key="selected ?? 'new'"
      :client="client"
      :catalog="catalog"
      :digest-id="selected"
      :locale="locale"
      :defaults="defaults"
      :channels="channels"
      :link-template="linkTemplate"
      :workflow="workflow"
      @saved="onSaved"
      @deleted="onDeleted"
      @sent="onSent"
    />
    <DigestRunHistory
      v-if="selected"
      ref="history"
      :key="`runs-${selected}`"
      :client="client"
      :catalog="catalog"
      :digest-id="selected"
      :locale="locale"
    />
  </section>
</template>
