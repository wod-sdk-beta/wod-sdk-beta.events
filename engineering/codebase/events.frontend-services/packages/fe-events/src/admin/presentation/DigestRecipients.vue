<script setup lang="ts">
import { InertPill, InertPillVariant } from '@wod-sdk-beta/fe/presentation/display';
import type { DigestRecipientStatus, DigestRunRecipientModel } from '../../contracts';
import type { EventsLocale } from '../../kit/text/EventsLocale';
import { eventsText } from '../../kit/text/EventsMessages';
import { recipientStatusKeys } from '../digests/RecipientStatus';

/** Lists a run's recipients with what became of each message, in plain words ("Delivered", "No Telegram link", …). */
defineOptions({ name: 'DigestRecipients' });

withDefaults(defineProps<{ recipients: readonly DigestRunRecipientModel[]; locale?: EventsLocale }>(), {
  locale: 'en',
});

const variants: Readonly<Record<DigestRecipientStatus, InertPillVariant>> = {
  pending: InertPillVariant.Info,
  sent: InertPillVariant.Success,
  not_linked: InertPillVariant.Warning,
  muted: InertPillVariant.Neutral,
  failed: InertPillVariant.Danger,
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
