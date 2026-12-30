<script lang="ts">
import type { EventsFailure } from '../client/EventsFailure';
import { EventsFailureContext } from '../text/EventsLabels';
import { EventsLocale } from '../text/EventsLocale';

/** Defines props for the notice of a failed call. */
export interface FailureNoticeProps {
  /** Holds the failure to word. */
  readonly failure: EventsFailure;

  /** Sets the language of the message. */
  readonly locale?: EventsLocale;

  /** Says what the screen needs, so a 403 names the missing permission. */
  readonly context?: EventsFailureContext;

  /** Offers a retry button. */
  readonly canRetry?: boolean;
}
</script>

<script setup lang="ts">
import { Button, ButtonVariant } from '@wod-sdk-beta/fe/presentation/actions';
import { Size } from '@wod-sdk-beta/fe/foundation/styles';
import { computed } from 'vue';
import { eventsFailureMessage } from '../text/EventsLabels';
import { eventsText } from '../text/EventsMessages';

/** Renders a failed Events call in words, with a retry when the screen offers one. */
defineOptions({ name: 'FailureNotice' });

const props = withDefaults(defineProps<FailureNoticeProps>(), {
  locale: EventsLocale.En,
  context: EventsFailureContext.Read,
  canRetry: false,
});

const emit = defineEmits<{ retry: [] }>();

const message = computed(() => eventsFailureMessage(props.failure, props.locale, props.context));
</script>

<template>
  <div
    class="flex flex-wrap items-center gap-3 rounded-md border border-destructive/40 bg-destructive-soft px-3 py-2 text-sm text-destructive-soft-foreground"
    role="alert"
    :data-reason="failure.reason"
  >
    <span class="min-w-0 flex-1">{{ message }}</span>
    <Button v-if="canRetry" :size="Size.Sm" :variant="ButtonVariant.Ghost" @click="emit('retry')">
      {{ eventsText('reload', locale) }}
    </Button>
  </div>
</template>
