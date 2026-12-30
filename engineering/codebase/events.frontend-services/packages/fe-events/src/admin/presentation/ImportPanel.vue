<script lang="ts">
import type { EventsClient } from '../../kit/client/CreateEventsClient';
import { EventsLocale } from '../../kit/text/EventsLocale';

/** Defines props for the import of a bundle file. */
export interface ImportPanelProps {
  /** Runs the import. */
  readonly client: EventsClient;

  /** Names the catalog imported into. */
  readonly catalog: string;

  /** Sets the language of the labels. */
  readonly locale?: EventsLocale;
}
</script>

<script setup lang="ts">
import { Button, ButtonVariant } from '@wod-sdk-beta/fe/presentation/actions';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from '@wod-sdk-beta/fe/presentation/display';
import { FilePicker } from '@wod-sdk-beta/fe/presentation/forms';
import { Size } from '@wod-sdk-beta/fe/foundation/styles';
import { computed, shallowRef, watch } from 'vue';
import {
  EventImportOutcome,
  EventsConstants,
  type EventImportBundle,
  type EventImportMapEntry,
  type EventImportReport,
} from '../../contracts';
import { useSourceRequest } from '../../kit/hooks/UseSourceRequest';
import FailureNotice from '../../kit/presentation/FailureNotice.vue';
import { EventsFailureContext } from '../../kit/text/EventsLabels';
import { eventsText, type EventsMessageKey } from '../../kit/text/EventsMessages';
import { provideSdkLocale } from '../../kit/text/ProvideSdkLocale';

/** Renders the import of a bundle file into a catalog: a dry run, its report, then the import. */
defineOptions({ name: 'ImportPanel' });

const props = withDefaults(defineProps<ImportPanelProps>(), { locale: EventsLocale.En });

provideSdkLocale(() => props.locale);

const bundle = shallowRef<EventImportBundle | null>(null);
/** The name of the picked file, shown beside the button. */
const fileName = shallowRef<string>();
const fileError = shallowRef<EventsMessageKey | null>(null);
/* Two reports, each kept through the other's run, so the one value of the request cannot hold them. */
const dryReport = shallowRef<EventImportReport | null>(null);
const finalReport = shallowRef<EventImportReport | null>(null);
/** What a report is of: another catalog, client or file drops both, and the answer of a run in flight. */
const sources = [() => props.catalog, () => props.client, bundle];
const importing = useSourceRequest(
  (_signal, file: EventImportBundle, dryRun: boolean) => props.client.importEvents(props.catalog, file, dryRun),
  sources,
);
const isPending = importing.isPending;
const failure = importing.failure;
const canImport = computed(() => dryReport.value !== null && finalReport.value === null);

const report = computed(() => finalReport.value ?? dryReport.value);
const rows = computed<ReadonlyArray<EventImportMapEntry>>(() =>
  [...(report.value?.map ?? [])].sort(
    (left, right) =>
      Number(right.outcome === EventImportOutcome.Failed) - Number(left.outcome === EventImportOutcome.Failed),
  ),
);
const counts = computed(() =>
  report.value
    ? ([
        [EventImportOutcome.Created, 'importCreated', report.value.created],
        [EventImportOutcome.Updated, 'importUpdated', report.value.updated],
        [EventImportOutcome.Unchanged, 'importUnchanged', report.value.unchanged],
        [EventImportOutcome.Failed, 'importFailed', report.value.failed],
      ] as const)
    : [],
);

watch(sources, () => {
  dryReport.value = null;
  finalReport.value = null;
});

async function onFiles(files: ReadonlyArray<File>) {
  bundle.value = null;
  fileError.value = null;
  const file = files[0];
  fileName.value = file?.name;
  if (!file) return;
  let parsed: unknown;
  try {
    parsed = JSON.parse(await file.text());
  } catch {
    fileError.value = 'importInvalidJson';
    return;
  }
  const candidate = parsed as Partial<EventImportBundle> | null;
  if (
    typeof candidate !== 'object' ||
    candidate === null ||
    candidate.format !== EventsConstants.importFormat ||
    !Array.isArray(candidate.rows)
  ) {
    fileError.value = 'importWrongFormat';
    return;
  }
  bundle.value = candidate as EventImportBundle;
}

async function run(dryRun: boolean) {
  if (!bundle.value) return;
  const result = await importing.run(bundle.value, dryRun);
  if (!result) {
    // A dry run that failed has no report: the one before it would read as this one's.
    if (dryRun && failure.value) dryReport.value = null;
    return;
  }
  if (dryRun) {
    dryReport.value = result;
    finalReport.value = null;
  } else {
    finalReport.value = result;
  }
}

function runImport() {
  if (!bundle.value || !canImport.value) return;
  const message = eventsText('importConfirm', props.locale, {
    count: bundle.value.rows.length,
    source: bundle.value.source,
    catalog: props.catalog,
  });
  if (window.confirm(message)) void run(false);
}
</script>

<template>
  <section class="space-y-4" aria-labelledby="import-title">
    <h2 id="import-title" class="text-lg font-semibold">{{ eventsText('imports', locale) }}</h2>
    <FilePicker
      accept="application/json"
      :label="eventsText('importFile', locale)"
      :preview="fileName"
      data-test="import-file"
      @files-change="onFiles"
    />
    <p v-if="fileError" class="text-sm text-destructive" role="alert" data-test="import-file-error">
      {{ eventsText(fileError, locale) }}
    </p>
    <dl v-if="bundle" class="flex flex-wrap gap-x-6 gap-y-1 text-sm" data-test="import-bundle">
      <div>
        <dt class="inline text-muted-foreground">{{ eventsText('importSource', locale) }}:</dt>
        <dd class="inline">{{ bundle.source }}</dd>
      </div>
      <div>
        <dt class="inline text-muted-foreground">{{ eventsText('importRows', locale) }}:</dt>
        <dd class="inline">{{ bundle.rows.length }}</dd>
      </div>
    </dl>
    <div class="flex gap-2">
      <Button
        :size="Size.Sm"
        :variant="ButtonVariant.Outline"
        :is-loading="isPending"
        :is-disabled="!bundle"
        data-test="import-dry-run"
        @click="run(true)"
      >
        {{ eventsText('dryRun', locale) }}
      </Button>
      <Button :size="Size.Sm" :is-disabled="!canImport || isPending" data-test="import-run" @click="runImport">
        {{ eventsText('importRun', locale) }}
      </Button>
    </div>
    <FailureNotice v-if="failure" :failure="failure" :locale="locale" :context="EventsFailureContext.Admin" />
    <template v-if="report">
      <h3 class="font-semibold">
        {{ eventsText(report.dryRun ? 'importDryReport' : 'importDoneReport', locale) }}
      </h3>
      <dl class="grid gap-3 sm:grid-cols-4">
        <div v-for="[key, label, value] in counts" :key="key" class="rounded-md border border-border p-3">
          <dt class="text-xs text-muted-foreground">{{ eventsText(label, locale) }}</dt>
          <dd class="text-2xl font-semibold" :data-test="`import-count-${key}`">{{ value }}</dd>
        </div>
      </dl>
      <Table data-test="import-map">
        <TableHead>
          <TableRow>
            <TableHeaderCell>{{ eventsText('legacyId', locale) }}</TableHeaderCell>
            <TableHeaderCell>{{ eventsText('outcome', locale) }}</TableHeaderCell>
            <TableHeaderCell>{{ eventsText('eventId', locale) }}</TableHeaderCell>
            <TableHeaderCell>{{ eventsText('rowError', locale) }}</TableHeaderCell>
          </TableRow>
        </TableHead>
        <TableBody>
          <TableRow
            v-for="row in rows"
            :key="row.legacyId"
            :class="{ 'text-destructive': row.outcome === EventImportOutcome.Failed }"
            data-test="import-row"
          >
            <TableCell>
              <span class="font-mono text-xs">{{ row.legacyId }}</span>
            </TableCell>
            <TableCell>{{ row.outcome }}</TableCell>
            <TableCell>
              <span class="font-mono text-xs">{{ row.eventId }}</span>
            </TableCell>
            <TableCell>{{ row.error ?? '' }}</TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </template>
  </section>
</template>
