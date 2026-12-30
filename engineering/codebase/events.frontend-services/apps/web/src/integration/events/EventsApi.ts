import { createEventsClient, type EventsClient } from '@wod-sdk-beta/fe-events/kit';

/** Creates the console's Events client over the BFF session, echoing the antiforgery token on unsafe requests. */
export function createConsoleEventsClient(csrfToken: () => string | null, onSignInRequired: () => void): EventsClient {
  return createEventsClient({ csrfToken, onSignInRequired });
}
