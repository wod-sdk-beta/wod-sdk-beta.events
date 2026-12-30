<script lang="ts">
import type { DigestRunRecipientModel } from '../../contracts';
import { EventsLocale } from '../../kit/text/EventsLocale';

/** Defines props for a run's recipients. */
export interface DigestRecipientsProps {
  /** Lists the recipients and what became of each message. */
  readonly recipients: ReadonlyArray<DigestRunRecipientModel>;

  /** Sets the language of the labels. */
  readonly locale?: EventsLocale;
}
</script>

<script setup lang="ts">
import { InertPill, InertPillVariant } from '@wod-sdk-beta/fe/presentation/display';
import { DigestRecipientStatus } from '../../contracts';
import { eventsText } from '../../kit/text/EventsMessages';
import { recipientStatusKeys } from '../digests/RecipientStatus';

/** Renders a run's recipients with what became of each message, in plain words. */
defineOptions({ name: 'DigestRecipients' });

withDefaults(defineProps<DigestRecipientsProps>(), { locale: EventsLocale.En });

const variants: Readonly<Record<DigestRecipientStatus, InertPillVariant>> = {
  [DigestRecipientStatus.Pending]: InertPillVariant.Info,
  [DigestRecipientStatus.Sent]: InertPillVariant.Success,
  [DigestRecipientStatus.NotLinked]: InertPillVariant.Warning,
  [DigestRecipientStatus.Muted]: InertPillVariant.Neutral,
  [DigestRecipientStatus.Failed]: InertPillVariant.Danger,
};
</script>

<template>
  <ul class="space-y-1 text-sm" data-test="digest-recipients">
    <li
      v-for="recipient in recipients"
      :key="recipient.subject"
      class="flex flex-wrap items-center gap-2"
      data-test="digest-recipient"
      :data-status="recipient.status"
    >
      <span class="font-mono text-xs">{{ recipient.subject }}</span>
      <InertPill :variant="variants[recipient.status] ?? InertPillVariant.Neutral">
        {{
          recipientStatusKeys[recipient.status]
            ? eventsText(recipientStatusKeys[recipient.status], locale)
            : recipient.status
        }}
      </InertPill>
      <span v-if="recipient.error" class="text-xs text-destructive">{{ recipient.error }}</span>
    </li>
  </ul>
</template>
