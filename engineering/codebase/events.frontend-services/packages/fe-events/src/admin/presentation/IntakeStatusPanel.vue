<script lang="ts">
import type { EventsClient } from '../../kit/client/CreateEventsClient';
import { EventsLocale } from '../../kit/text/EventsLocale';

/** Defines props for the panel of the SCFD pull. */
export interface IntakeStatusPanelProps {
  /** Reads the status and polls on demand. */
  readonly client: EventsClient;

  /** Sets the language of the labels. */
  readonly locale?: EventsLocale;
}
</script>

<script setup lang="ts">
import { Button, ButtonVariant, RefreshButton } from '@wod-sdk-beta/fe/presentation/actions';
import { InertPill, InertPillVariant } from '@wod-sdk-beta/fe/presentation/display';
import { SkeletonState } from '@wod-sdk-beta/fe/presentation/feedback';
import { Size } from '@wod-sdk-beta/fe/foundation/styles';
import { onMounted, shallowRef, watch } from 'vue';
import type { IntakeStatusModel } from '../../contracts';
import { formatTimestamp } from '../../kit/dates/EventDates';
import { useSourceRequest } from '../../kit/hooks/UseSourceRequest';
import FailureNotice from '../../kit/presentation/FailureNotice.vue';
import { EventsFailureContext } from '../../kit/text/EventsLabels';
import { eventsText } from '../../kit/text/EventsMessages';
import { provideSdkLocale } from '../../kit/text/ProvideSdkLocale';

/** Renders the SCFD pull: each source's cursor, polls, counts and last error, and what waits for a reviewer. */
defineOptions({ name: 'IntakeStatusPanel' });

const props = withDefaults(defineProps<IntakeStatusPanelProps>(), { locale: EventsLocale.En });

provideSdkLocale(() => props.locale);

const status = useSourceRequest((signal) => props.client.getIntakeStatus(signal), [() => props.client]);
const poll = useSourceRequest((signal) => props.client.pollIntake(signal), [() => props.client]);
/** Holds the status answered last, by a load or a poll: neither request's value can stand for both. */
const current = shallowRef<IntakeStatusModel | null>(null);
const failure = status.failure;
const pollFailure = poll.failure;

async function load() {
  const result = await status.run();
  if (result) current.value = result;
}

async function pollNow() {
  const result = await poll.run();
  if (result) current.value = result;
}

onMounted(load);
watch(
  () => props.client,
  () => {
    current.value = null;
    void load();
  },
);
</script>

<template>
  <section class="space-y-4" aria-labelledby="intake-title">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h2 id="intake-title" class="text-lg font-semibold">{{ eventsText('intake', locale) }}</h2>
      <div class="flex gap-2">
        <RefreshButton
          :variant="ButtonVariant.Ghost"
          :is-refreshing="status.isPending.value"
          :label="eventsText('refresh', locale)"
          @click="load"
        />
        <Button
          :size="Size.Sm"
          :variant="ButtonVariant.Outline"
          :is-loading="poll.isPending.value"
          :is-disabled="!current"
          @click="pollNow"
        >
          {{ eventsText('pollNow', locale) }}
        </Button>
      </div>
    </div>
    <FailureNotice v-if="pollFailure" :failure="pollFailure" :locale="locale" :context="EventsFailureContext.Admin" />
    <div v-if="status.isPending.value && !current && !failure" class="space-y-2" aria-hidden="true">
      <SkeletonState class="h-16 w-full" />
      <SkeletonState class="h-32 w-full" />
    </div>
    <FailureNotice
      v-else-if="failure && !current"
      :failure="failure"
      :locale="locale"
      :context="EventsFailureContext.Admin"
      can-retry
      @retry="load"
    />
    <template v-else-if="current">
      <dl class="grid gap-3 sm:grid-cols-3">
        <div class="rounded-md border border-border p-3">
          <dt class="text-xs text-muted-foreground">{{ eventsText('candidates', locale) }}</dt>
          <dd class="text-2xl font-semibold" data-test="intake-candidates">{{ current.candidates }}</dd>
        </div>
        <div class="rounded-md border border-border p-3">
          <dt class="text-xs text-muted-foreground">{{ eventsText('pendingChangesTotal', locale) }}</dt>
          <dd class="text-2xl font-semibold">{{ current.pendingChanges }}</dd>
        </div>
        <div class="rounded-md border border-border p-3">
          <dt class="text-xs text-muted-foreground">{{ eventsText('oldestUnresolved', locale) }}</dt>
          <dd class="text-sm font-medium">{{ formatTimestamp(current.oldestUnresolvedAtUtc, locale) }}</dd>
        </div>
      </dl>
      <p v-if="!current.sources.length" class="text-sm text-muted-foreground">{{ eventsText('noSources', locale) }}</p>
      <article
        v-for="source in current.sources"
        :key="source.name"
        class="space-y-2 rounded-md border border-border p-3 text-sm"
        :class="{ 'border-destructive/50': source.lastError }"
        data-test="intake-source"
      >
        <div class="flex flex-wrap items-center gap-2">
          <h3 class="font-semibold">{{ source.name }}</h3>
          <InertPill :variant="source.enabled ? InertPillVariant.Success : InertPillVariant.Neutral">
            {{ source.enabled ? eventsText('enabled', locale) : eventsText('disabled', locale) }}
          </InertPill>
          <span class="text-xs text-muted-foreground"
            >{{ source.catalog }} · {{ eventsText('subscription', locale) }} {{ source.subscriptionId }}</span
          >
        </div>
        <dl class="grid gap-x-4 gap-y-1 text-xs sm:grid-cols-3">
          <div>
            <dt class="inline text-muted-foreground">{{ eventsText('lastPolled', locale) }}:</dt>
            <dd class="inline">{{ formatTimestamp(source.lastPolledAtUtc, locale) }}</dd>
          </div>
          <div>
            <dt class="inline text-muted-foreground">{{ eventsText('lastReceived', locale) }}:</dt>
            <dd class="inline">{{ formatTimestamp(source.lastReceivedAtUtc, locale) }}</dd>
          </div>
          <div>
            <dt class="inline text-muted-foreground">{{ eventsText('newestObserved', locale) }}:</dt>
            <dd class="inline">{{ formatTimestamp(source.newestObservedAtUtc, locale) }}</dd>
          </div>
          <div>
            <dt class="inline text-muted-foreground">{{ eventsText('received', locale) }}:</dt>
            <dd class="inline">{{ source.received ?? 0 }}</dd>
          </div>
          <div>
            <dt class="inline text-muted-foreground">{{ eventsText('quarantined', locale) }}:</dt>
            <dd class="inline">{{ source.quarantined ?? 0 }}</dd>
          </div>
          <div>
            <dt class="inline text-muted-foreground">{{ eventsText('failures', locale) }}:</dt>
            <dd class="inline">{{ source.consecutiveFailures ?? 0 }}</dd>
          </div>
        </dl>
        <p v-if="source.cursor" class="break-all font-mono text-xs text-muted-foreground">cursor {{ source.cursor }}</p>
        <p v-if="source.lastError" class="text-xs text-destructive" role="alert">
          {{ eventsText('lastError', locale) }}: {{ source.lastError }}
        </p>
      </article>
    </template>
  </section>
</template>
