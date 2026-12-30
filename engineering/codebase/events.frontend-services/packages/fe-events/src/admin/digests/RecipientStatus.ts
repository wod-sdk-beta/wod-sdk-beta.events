import { DigestRecipientStatus } from '../../contracts';
import type { EventsMessageKey } from '../../kit/text/EventsMessages';

/** Holds the message that names each recipient status in plain words, never Identity's raw word. */
export const recipientStatusKeys: Readonly<Record<DigestRecipientStatus, EventsMessageKey>> = {
  [DigestRecipientStatus.Pending]: 'recipientPending',
  [DigestRecipientStatus.Sent]: 'recipientSent',
  [DigestRecipientStatus.NotLinked]: 'recipientNotLinked',
  [DigestRecipientStatus.Muted]: 'recipientMuted',
  [DigestRecipientStatus.Failed]: 'recipientFailed',
};

/** The statuses the run history counts, in the order it writes them. */
export const countedRecipientStatuses = [
  DigestRecipientStatus.Sent,
  DigestRecipientStatus.NotLinked,
  DigestRecipientStatus.Muted,
  DigestRecipientStatus.Failed,
] as const satisfies ReadonlyArray<DigestRecipientStatus>;
