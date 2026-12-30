<script lang="ts">
import { DigestChannelConstants, type DigestSpec, type WorkflowModel } from '../../contracts';
import type { EventsClient } from '../../kit/client/CreateEventsClient';
import { EventsLocale } from '../../kit/text/EventsLocale';

/** Defines props for the editor of one digest. */
export interface DigestEditorProps {
  /** Reads, writes, previews and sends the digest. */
  readonly client: EventsClient;

  /** Names the catalog whose events the digest sends. */
  readonly catalog: string;

  /** Names the digest to edit; none creates one. */
  readonly digestId?: string | null;

  /** Sets the language of the labels. */
  readonly locale?: EventsLocale;

  /** Holds a new digest's fields, over Mondays 09:00 in Tashkent with new and upcoming events, in the locale. */
  readonly defaults?: Partial<DigestSpec>;

  /** Lists the channels to offer; the choice is hidden when there is one. */
  readonly channels?: ReadonlyArray<string>;

  /** Fixes each event's link to the product's own page; the field is hidden when set. */
  readonly linkTemplate?: string | null;

  /** Holds the organization's stages for the stage pickers; none reads its workflow through the client. */
  readonly workflow?: Pick<WorkflowModel, 'stages' | 'defaultStage'> | null;
}
</script>

<script setup lang="ts">
import { useConfirmation } from '@wod-sdk-beta/fe/foundation/hooks';
import { Button, ButtonVariant } from '@wod-sdk-beta/fe/presentation/actions';
import { InertPill, InertPillVariant } from '@wod-sdk-beta/fe/presentation/display';
import { SkeletonState } from '@wod-sdk-beta/fe/presentation/feedback';
import {
  CheckboxField,
  NumberInput,
  SelectPicker,
  SelectPickerContent,
  SelectPickerItem,
  SelectPickerTrigger,
  SelectPickerValue,
  TextAreaInput,
  TextInput,
} from '@wod-sdk-beta/fe/presentation/forms';
import {
  AlertModal,
  AlertModalAction,
  AlertModalCancel,
  AlertModalContent,
  ModalDescription,
  ModalFooter,
  ModalHeader,
  ModalTitle,
} from '@wod-sdk-beta/fe/presentation/overlays';
import { ButtonType } from '@wod-sdk-beta/fe/foundation/dom';
import { Tone } from '@wod-sdk-beta/fe/foundation/styles';
import { computed, onMounted, shallowRef, useId, useTemplateRef, watch } from 'vue';
import {
  DigestDay,
  DigestLanguage,
  EventStatus,
  type DigestModel,
  type DigestPreviewModel,
  type DigestRunModel,
  type WorkflowStageModel,
} from '../../contracts';
import { FormExtensions } from '../../kit/forms/FormExtensions';
import { useSourceRequest } from '../../kit/hooks/UseSourceRequest';
import FailureNotice from '../../kit/presentation/FailureNotice.vue';
import { EventsFailureContext, EventsLabels } from '../../kit/text/EventsLabels';
import { eventsText, type EventsMessageKey } from '../../kit/text/EventsMessages';
import { provideSdkLocale } from '../../kit/text/ProvideSdkLocale';
import {
  defaultDigestSpec,
  digestDraft,
  digestLanguageOf,
  digestSpec,
  formatInZone,
  type DigestDraft,
  type DigestDraftProblem,
} from '../digests/DigestDraft';
import { TelegramText } from '../digests/TelegramText';
import DigestRecipients from './DigestRecipients.vue';

/** Renders the editor of one digest: its schedule, events, recipients and channel, with preview and send now. */
defineOptions({ name: 'DigestEditor' });

const props = withDefaults(defineProps<DigestEditorProps>(), {
  digestId: null,
  locale: EventsLocale.En,
  defaults: () => ({}),
  channels: () => [DigestChannelConstants.telegram],
  linkTemplate: null,
  workflow: null,
});

const emit = defineEmits<{
  saved: [digest: DigestModel];
  deleted: [digest: DigestModel];
  sent: [run: DigestRunModel];
}>();

provideSdkLocale(() => props.locale);

/** What the editor reads and writes: a change of any drops what the requests of the one before answer. */
const sources = [() => props.catalog, () => props.digestId, () => props.client];
const load = useSourceRequest((signal, id: string) => props.client.getDigest(props.catalog, id, signal), sources);
const save = useSourceRequest(
  (signal, spec: DigestSpec, id: string | null) =>
    id
      ? props.client.updateDigest(props.catalog, id, spec, signal)
      : props.client.createDigest(props.catalog, spec, signal),
  sources,
);
const remove = useSourceRequest(
  (signal, id: string, revision: number) => props.client.deleteDigest(props.catalog, id, revision, signal),
  sources,
);
const preview = useSourceRequest(
  (signal, id: string) => props.client.previewDigest(props.catalog, id, signal),
  sources,
);
const send = useSourceRequest((signal, id: string) => props.client.sendDigest(props.catalog, id, signal), sources);
/** Reads the organization's workflow for the stage pickers; its failure stays silent. */
const workflowRead = useSourceRequest((signal) => props.client.getWorkflow(signal), [() => props.client]);

/** The row of a checkbox: a 40 px tap target, its text level with the box. */
const CheckRowClass = 'min-h-10 items-center';
/* Ties a number field's label to it: the field holds buttons, so a wrapping label would name them too. */
const fieldId = useId();
const form = useTemplateRef<HTMLFormElement>('form');

const digest = shallowRef<DigestModel | null>(null);
const draft = shallowRef<DigestDraft>(newDraft());
const problem = shallowRef<DigestDraftProblem | null>(null);
const savedNotice = shallowRef(false);
const confirmingDelete = shallowRef(false);
const lastRun = shallowRef<DigestRunModel | null>(null);
const shownPreview = shallowRef<DigestPreviewModel | null>(null);
/** Asks the send-now confirmation in the app's own dialog; the request carries the recipient count. */
const {
  request: sendRequest,
  confirm: confirmSend,
  accept: acceptSend,
  cancel: cancelSend,
} = useConfirmation<number>();
/** Keeps the count the dialog shows while it closes, after the request is cleared. */
const sendCount = shallowRef(0);

const failure = computed(
  () => save.failure.value ?? remove.failure.value ?? preview.failure.value ?? send.failure.value,
);
/** Whether the digest named is not read yet: saving the empty form would create a second one. */
const isUnread = computed(() => Boolean(props.digestId) && !digest.value);
const loadFailure = computed(() => load.failure.value);
// A retry keeps the failure and its button until the answer, so no skeleton takes their place.
const isLoading = computed(() => isUnread.value && !loadFailure.value);
const busy = computed(() => save.isPending.value || remove.isPending.value || send.isPending.value);
const nextRun = computed(() =>
  digest.value?.nextRunAtUtc
    ? formatInZone(digest.value.nextRunAtUtc, digest.value.schedule.timeZone, props.locale)
    : null,
);
const problemText = computed(() =>
  problem.value
    ? eventsText(problem.value.key, props.locale, 'line' in problem.value ? { line: problem.value.line } : {})
    : null,
);
const showChannels = computed(() => props.channels.length > 1);
const workflow = computed(() => props.workflow ?? workflowRead.value.value);
/** Offers the workflow's stages, then any key the digest names that the workflow no longer has. */
const stageOptions = computed<ReadonlyArray<WorkflowStageModel>>(() => {
  const known = workflow.value?.stages ?? [];
  const named = [...new Set([...draft.value.stages, ...draft.value.excludeStages])]
    .filter((key) => !known.some((stage) => stage.key === key))
    .map((key) => ({ key }));
  return [...known, ...named];
});
const defaultStageLabel = computed(() =>
  workflow.value?.defaultStage
    ? EventsLabels.stage(workflow.value.defaultStage, workflow.value.stages, props.locale)
    : null,
);

function newDraft(): DigestDraft {
  const spec: DigestSpec = {
    ...defaultDigestSpec,
    language: digestLanguageOf(props.locale),
    channel: props.channels[0] ?? DigestChannelConstants.telegram,
    ...props.defaults,
  };
  return digestDraft(props.linkTemplate ? { ...spec, linkTemplate: props.linkTemplate } : spec);
}

async function reload() {
  cancelSend();
  savedNotice.value = false;
  confirmingDelete.value = false;
  problem.value = null;
  lastRun.value = null;
  shownPreview.value = null;
  digest.value = null;
  draft.value = newDraft();
  if (!props.digestId) return;
  const current = await load.run(props.digestId);
  if (current) {
    digest.value = current;
    draft.value = digestDraft(current);
  }
}

function set<K extends keyof DigestDraft>(key: K, value: DigestDraft[K]) {
  draft.value = { ...draft.value, [key]: value };
  savedNotice.value = false;
}

function toggle<T>(list: ReadonlyArray<T>, item: T, on: boolean): Array<T> {
  return on ? [...list.filter((value) => value !== item), item] : list.filter((value) => value !== item);
}

/** Includes or leaves out a stage; a stage is never in both lists, as the service refuses that. */
function setStage(list: 'stages' | 'excludeStages', key: string, on: boolean) {
  const other = list === 'stages' ? 'excludeStages' : 'stages';
  draft.value = {
    ...draft.value,
    [list]: toggle(draft.value[list], key, on),
    [other]: on ? draft.value[other].filter((value) => value !== key) : draft.value[other],
  };
  savedNotice.value = false;
}

function loadWorkflow() {
  if (!props.workflow) void workflowRead.run();
}

async function submit() {
  if (isUnread.value || (form.value && !FormExtensions.checkReadable(form.value))) return;
  savedNotice.value = false;
  const written = digestSpec(
    props.linkTemplate ? { ...draft.value, linkTemplate: props.linkTemplate } : draft.value,
    digest.value?.revision ?? null,
  );
  if ('problem' in written) {
    problem.value = written.problem;
    return;
  }
  problem.value = null;
  const result = await save.run(written.spec, digest.value?.id ?? null);
  if (!result) return;
  digest.value = result;
  draft.value = digestDraft(result);
  savedNotice.value = true;
  emit('saved', result);
}

async function deleteDigest() {
  if (!digest.value) return;
  if (!confirmingDelete.value) {
    confirmingDelete.value = true;
    return;
  }
  const removed = await remove.run(digest.value.id, digest.value.revision);
  // Left behind by another digest: the confirmation on screen is not this call's.
  if (!removed && !remove.failure.value) return;
  confirmingDelete.value = false;
  if (removed) emit('deleted', removed);
}

async function showPreview() {
  if (!digest.value) return;
  const result = await preview.run(digest.value.id);
  // A failed preview takes the one before away; a run left behind touches nothing.
  if (result || preview.failure.value) shownPreview.value = result;
}

async function sendNow() {
  if (!digest.value) return;
  const count = shownPreview.value?.recipients.length ?? digest.value.recipients.length;
  sendCount.value = count;
  if (!(await confirmSend(count))) return;
  lastRun.value = null;
  const run = await send.run(digest.value.id);
  if (!run) return;
  lastRun.value = run;
  emit('sent', run);
}

const dayKey = (day: DigestDay) => `day${day[0]!.toUpperCase()}${day.slice(1)}` as EventsMessageKey;
const channelKey = (channel: string): EventsMessageKey | null =>
  channel === DigestChannelConstants.telegram
    ? 'channelTelegram'
    : channel === DigestChannelConstants.log
      ? 'channelLog'
      : null;
const languageName: Readonly<Record<DigestLanguage, string>> = {
  [DigestLanguage.UzLatn]: 'O‘zbekcha',
  [DigestLanguage.Ru]: 'Русский',
  [DigestLanguage.En]: 'English',
};
/* The draft keeps its numbers as text; the number field edits a number. */
const numberOf = (text: string) => (text === '' ? null : Number(text));
const textOf = (value: number | null) => (value === null ? '' : String(value));

onMounted(() => {
  void reload();
  loadWorkflow();
});
watch([() => props.catalog, () => props.digestId, () => props.client], reload);
watch([() => props.client, () => props.workflow], loadWorkflow);
</script>

<template>
  <section
    class="space-y-4 rounded-lg border border-border p-4"
    aria-labelledby="digest-editor-title"
    data-test="digest-editor"
  >
    <header class="flex flex-wrap items-baseline justify-between gap-2">
      <h2 id="digest-editor-title" class="text-base font-semibold">
        {{ digest ? digest.name : eventsText(digestId ? 'digests' : 'digestNew', locale) }}
      </h2>
      <p v-if="digest" class="text-sm text-muted-foreground" data-test="digest-next-run">
        <template v-if="nextRun">{{ eventsText('digestNextRun', locale) }}: {{ nextRun }}</template>
        <template v-else>{{ eventsText('digestOff', locale) }}</template>
      </p>
    </header>

    <div v-if="isLoading" class="space-y-2" aria-hidden="true">
      <SkeletonState v-for="index in 3" :key="index" class="h-9 w-full" />
    </div>
    <FailureNotice
      v-else-if="isUnread && loadFailure"
      :failure="loadFailure"
      :locale="locale"
      :context="EventsFailureContext.Admin"
      can-retry
      @retry="reload"
    />
    <form v-else ref="form" class="grid gap-4" novalidate @submit.prevent="submit">
      <!-- items-end keeps the checkbox row, as tall as a field, level with the fields beside it. -->
      <fieldset class="grid gap-4 sm:grid-cols-2 sm:items-end" :disabled="busy">
        <label class="flex flex-col gap-1 text-sm">
          <span class="font-medium">{{ eventsText('digestName', locale) }}</span>
          <TextInput
            name="name"
            maxlength="200"
            :model-value="draft.name"
            @update:model-value="(text) => set('name', text)"
          />
        </label>
        <div v-if="showChannels" class="flex flex-col gap-1 text-sm">
          <span class="font-medium">{{ eventsText('digestChannel', locale) }}</span>
          <SelectPicker
            :model-value="draft.channel"
            name="channel"
            :is-disabled="busy"
            @update:model-value="(key) => key && set('channel', key)"
          >
            <SelectPickerTrigger :aria-label="eventsText('digestChannel', locale)" data-test="digest-channel">
              <SelectPickerValue />
            </SelectPickerTrigger>
            <SelectPickerContent>
              <SelectPickerItem
                v-for="channel in channels"
                :key="channel"
                :value="channel"
                :label="channelKey(channel) ? eventsText(channelKey(channel)!, locale) : channel"
              />
            </SelectPickerContent>
          </SelectPicker>
        </div>
        <CheckboxField
          name="enabled"
          :model-value="draft.enabled"
          :label="eventsText('digestEnabled', locale)"
          :wrapper-class="CheckRowClass"
          @update:model-value="(on) => set('enabled', on)"
        />
      </fieldset>

      <fieldset class="grid gap-3" :disabled="busy">
        <legend class="mb-1 text-sm font-medium">{{ eventsText('digestSchedule', locale) }}</legend>
        <div
          class="flex flex-wrap items-center gap-x-4 text-sm"
          role="group"
          :aria-label="eventsText('digestDays', locale)"
        >
          <CheckboxField
            v-for="day in Object.values(DigestDay)"
            :key="day"
            :name="`day-${day}`"
            :model-value="draft.days.includes(day)"
            :label="eventsText(dayKey(day), locale)"
            :wrapper-class="CheckRowClass"
            @update:model-value="(on) => set('days', toggle(draft.days, day, on))"
          />
        </div>
        <div class="grid gap-3 sm:grid-cols-2">
          <label class="flex flex-col gap-1 text-sm">
            <span class="text-muted-foreground">{{ eventsText('digestTimes', locale) }}</span>
            <TextInput
              name="times"
              placeholder="09:00"
              :model-value="draft.times"
              @update:model-value="(text) => set('times', text)"
            />
          </label>
          <label class="flex flex-col gap-1 text-sm">
            <span class="text-muted-foreground">{{ eventsText('digestTimeZone', locale) }}</span>
            <TextInput
              name="timeZone"
              placeholder="Asia/Tashkent"
              :model-value="draft.timeZone"
              @update:model-value="(text) => set('timeZone', text)"
            />
          </label>
        </div>
      </fieldset>

      <fieldset class="grid gap-3" :disabled="busy">
        <legend class="mb-1 text-sm font-medium">{{ eventsText('digestSelection', locale) }}</legend>
        <p class="text-xs text-muted-foreground">{{ eventsText('digestSelectionHint', locale) }}</p>
        <div class="grid gap-3 sm:grid-cols-3 sm:items-end">
          <CheckboxField
            name="newSinceLastRun"
            :model-value="draft.newSinceLastRun"
            :label="eventsText('digestNewSinceLastRun', locale)"
            :wrapper-class="CheckRowClass"
            @update:model-value="(on) => set('newSinceLastRun', on)"
          />
          <div class="flex flex-col gap-1 text-sm">
            <label :for="`${fieldId}-starting`" class="text-muted-foreground">
              {{ eventsText('digestStartingWithin', locale) }}
            </label>
            <NumberInput
              :id="`${fieldId}-starting`"
              min="0"
              name="startingWithinDays"
              :model-value="numberOf(draft.startingWithinDays)"
              @update:model-value="(value) => set('startingWithinDays', textOf(value))"
            />
          </div>
          <div class="flex flex-col gap-1 text-sm">
            <label :for="`${fieldId}-deadline`" class="text-muted-foreground">
              {{ eventsText('digestDeadlineWithin', locale) }}
            </label>
            <NumberInput
              :id="`${fieldId}-deadline`"
              min="0"
              name="deadlineWithinDays"
              :model-value="numberOf(draft.deadlineWithinDays)"
              @update:model-value="(value) => set('deadlineWithinDays', textOf(value))"
            />
          </div>
        </div>
        <div
          class="flex flex-wrap items-center gap-x-4 text-sm"
          role="group"
          :aria-label="eventsText('digestStatuses', locale)"
        >
          <span class="text-muted-foreground">{{ eventsText('digestStatuses', locale) }}:</span>
          <CheckboxField
            v-for="status in Object.values(EventStatus)"
            :key="status"
            :name="`status-${status}`"
            :model-value="draft.statuses.includes(status)"
            :label="EventsLabels.status(status, locale)"
            :wrapper-class="CheckRowClass"
            @update:model-value="(on) => set('statuses', toggle<EventStatus>(draft.statuses, status, on))"
          />
        </div>
        <div class="grid gap-3 sm:grid-cols-2">
          <label class="flex flex-col gap-1 text-sm">
            <span class="text-muted-foreground">{{ eventsText('digestKinds', locale) }}</span>
            <TextInput name="kinds" :model-value="draft.kinds" @update:model-value="(text) => set('kinds', text)" />
          </label>
          <label class="flex flex-col gap-1 text-sm">
            <span class="text-muted-foreground">{{ eventsText('digestCities', locale) }}</span>
            <TextInput name="cities" :model-value="draft.cities" @update:model-value="(text) => set('cities', text)" />
          </label>
        </div>
        <CheckboxField
          name="trackedOnly"
          :model-value="draft.trackedOnly"
          :label="eventsText('digestTrackedOnly', locale)"
          :wrapper-class="CheckRowClass"
          @update:model-value="(on) => set('trackedOnly', on)"
        />
        <template v-if="stageOptions.length > 0">
          <div
            class="flex flex-wrap items-center gap-x-4 text-sm"
            role="group"
            :aria-label="eventsText('digestStages', locale)"
            data-test="digest-stages"
          >
            <span class="text-muted-foreground">{{ eventsText('digestStages', locale) }}:</span>
            <CheckboxField
              v-for="stage in stageOptions"
              :key="stage.key"
              :name="`stage-${stage.key}`"
              :model-value="draft.stages.includes(stage.key)"
              :label="EventsLabels.stage(stage.key, stageOptions, locale)"
              :wrapper-class="CheckRowClass"
              @update:model-value="(on) => setStage('stages', stage.key, on)"
            />
          </div>
          <div
            class="flex flex-wrap items-center gap-x-4 text-sm"
            role="group"
            :aria-label="eventsText('digestExcludeStages', locale)"
            data-test="digest-exclude-stages"
          >
            <span class="text-muted-foreground">{{ eventsText('digestExcludeStages', locale) }}:</span>
            <CheckboxField
              v-for="stage in stageOptions"
              :key="stage.key"
              :name="`exclude-stage-${stage.key}`"
              :model-value="draft.excludeStages.includes(stage.key)"
              :label="EventsLabels.stage(stage.key, stageOptions, locale)"
              :wrapper-class="CheckRowClass"
              @update:model-value="(on) => setStage('excludeStages', stage.key, on)"
            />
          </div>
          <p v-if="defaultStageLabel" class="text-xs text-muted-foreground" data-test="digest-stages-hint">
            {{ eventsText('digestStagesHint', locale, { stage: defaultStageLabel }) }}
          </p>
        </template>
      </fieldset>

      <fieldset class="grid gap-3 sm:grid-cols-2" :disabled="busy">
        <label class="flex flex-col gap-1 text-sm sm:col-span-2">
          <span class="font-medium">{{ eventsText('digestRecipients', locale) }}</span>
          <TextAreaInput
            name="recipients"
            class="min-h-10"
            :rows="4"
            :model-value="draft.recipients"
            @update:model-value="(text) => set('recipients', text)"
          />
          <span class="text-xs text-muted-foreground">{{ eventsText('digestRecipientsHint', locale) }}</span>
        </label>
        <div class="flex flex-col gap-1 text-sm">
          <span class="text-muted-foreground">{{ eventsText('digestLanguage', locale) }}</span>
          <SelectPicker
            :model-value="draft.language"
            name="language"
            :is-disabled="busy"
            @update:model-value="(key) => key && set('language', key)"
          >
            <SelectPickerTrigger :aria-label="eventsText('digestLanguage', locale)" data-test="digest-language">
              <SelectPickerValue />
            </SelectPickerTrigger>
            <SelectPickerContent>
              <SelectPickerItem
                v-for="language in Object.values(DigestLanguage)"
                :key="language"
                :value="language"
                :label="languageName[language] ?? language"
              />
            </SelectPickerContent>
          </SelectPicker>
        </div>
        <div class="flex flex-col gap-1 text-sm">
          <label :for="`${fieldId}-cap`" class="text-muted-foreground">{{ eventsText('digestItemCap', locale) }}</label>
          <NumberInput
            :id="`${fieldId}-cap`"
            min="1"
            max="50"
            name="itemCap"
            :model-value="numberOf(draft.itemCap)"
            @update:model-value="(value) => set('itemCap', textOf(value))"
          />
        </div>
        <label v-if="!linkTemplate" class="flex flex-col gap-1 text-sm sm:col-span-2">
          <span class="text-muted-foreground">{{ eventsText('digestLinkTemplate', locale) }}</span>
          <TextInput
            name="linkTemplate"
            placeholder="https://app.example.com/events/{id}"
            :model-value="draft.linkTemplate"
            @update:model-value="(text) => set('linkTemplate', text)"
          />
        </label>
      </fieldset>

      <p v-if="problemText" class="text-sm text-destructive" role="alert" data-test="digest-problem">
        {{ problemText }}
      </p>
      <FailureNotice v-if="failure" :failure="failure" :locale="locale" :context="EventsFailureContext.Admin" />
      <p v-if="savedNotice" class="text-sm text-success" role="status">{{ eventsText('saved', locale) }}</p>

      <!-- A phone gets a grid: Save and Delete across the whole width, Preview and Send now side by side. -->
      <div class="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        <Button
          :type="ButtonType.Submit"
          class="col-span-2 sm:col-auto"
          :is-loading="save.isPending.value"
          data-test="digest-save"
        >
          {{ eventsText('digestSave', locale) }}
        </Button>
        <template v-if="digest">
          <Button
            :type="ButtonType.Button"
            :variant="ButtonVariant.Outline"
            :is-loading="preview.isPending.value"
            data-test="digest-preview"
            @click="showPreview"
          >
            {{ eventsText('digestPreview', locale) }}
          </Button>
          <Button
            :type="ButtonType.Button"
            :variant="ButtonVariant.Outline"
            :is-loading="send.isPending.value"
            data-test="digest-send"
            @click="sendNow"
          >
            {{ eventsText('digestSendNow', locale) }}
          </Button>
          <Button
            :type="ButtonType.Button"
            :variant="ButtonVariant.Ghost"
            :tone="Tone.Danger"
            class="col-span-2 sm:col-auto sm:ms-auto"
            :is-loading="remove.isPending.value"
            data-test="digest-delete"
            @click="deleteDigest"
          >
            {{ confirmingDelete ? eventsText('digestConfirmDelete', locale) : eventsText('digestDelete', locale) }}
          </Button>
        </template>
      </div>
    </form>

    <AlertModal :open="sendRequest !== null" @update:open="(open: boolean) => !open && cancelSend()">
      <AlertModalContent data-test="digest-send-confirm">
        <ModalHeader>
          <ModalTitle>{{ eventsText('digestSendNow', locale) }}</ModalTitle>
          <ModalDescription>{{ eventsText('digestConfirmSend', locale, { count: sendCount }) }}</ModalDescription>
        </ModalHeader>
        <ModalFooter>
          <AlertModalCancel data-test="digest-send-cancel">{{ eventsText('cancel', locale) }}</AlertModalCancel>
          <AlertModalAction data-test="digest-send-accept" @select="acceptSend">
            {{ eventsText('digestSendNow', locale) }}
          </AlertModalAction>
        </ModalFooter>
      </AlertModalContent>
    </AlertModal>

    <section
      v-if="shownPreview"
      class="space-y-3"
      aria-labelledby="digest-preview-title"
      data-test="digest-preview-result"
    >
      <h3 id="digest-preview-title" class="text-sm font-medium">
        {{ eventsText('digestPreview', locale) }} ·
        {{
          eventsText('digestMatched', locale, { selected: shownPreview.items.length, matched: shownPreview.matched })
        }}
      </h3>
      <p v-if="shownPreview.items.length === 0" class="text-sm text-muted-foreground">
        {{ eventsText('digestPreviewEmpty', locale) }}
      </p>
      <div v-for="text in shownPreview.texts" v-else :key="text.language" class="space-y-1">
        <p class="text-xs text-muted-foreground">
          <InertPill :variant="InertPillVariant.Neutral">{{ languageName[text.language] ?? text.language }}</InertPill>
          · {{ text.recipients }}
        </p>
        <TelegramText :text="text.text" />
      </div>
      <ul v-if="shownPreview.notes?.length" class="list-disc pl-5 text-sm text-muted-foreground">
        <li v-for="note in shownPreview.notes" :key="note">{{ note }}</li>
      </ul>
    </section>

    <section v-if="lastRun" class="space-y-2" data-test="digest-sent">
      <h3 class="text-sm font-medium">
        {{ eventsText('digestSendNow', locale) }} ·
        {{ eventsText('digestMatched', locale, { selected: lastRun.selected, matched: lastRun.matched }) }}
      </h3>
      <DigestRecipients :recipients="lastRun.recipients ?? []" :locale="locale" />
    </section>
  </section>
</template>
