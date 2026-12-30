import { UrlExtensions } from '@wod-sdk-beta/fe/foundation/dom';
import { EventSourceState, type EventModel, type EventSourceModel } from '../../contracts';

/** Returns the earliest recorded harvest of any source attached to the event. */
export function eventHarvestedAt(event: Pick<EventModel, 'sources'>): Date | null {
  let earliest = Infinity;
  for (const source of event.sources ?? []) {
    if (!source.harvestedAtUtc) continue;
    const capturedAt = Date.parse(source.harvestedAtUtc);
    if (capturedAt < earliest) earliest = capturedAt;
  }
  return Number.isFinite(earliest) ? new Date(earliest) : null;
}

/** Says whether the event's listing left every source that reported one: each source `gone` or `unmatched`. */
export function listingRemoved(event: Pick<EventModel, 'sources'>): boolean {
  const sources = event.sources ?? [];
  return (
    sources.length > 0 &&
    sources.every((source) => source.state === EventSourceState.Gone || source.state === EventSourceState.Unmatched)
  );
}

/** Returns the source a card names ("via Afisha"): the first one with a name; null when none has one. */
export function attributedSource(event: Pick<EventModel, 'sources'>): EventSourceModel | null {
  return (event.sources ?? []).find((source) => source.name?.trim()) ?? null;
}

/** Names a source: its name, else its page's host; null when it has neither. */
export function sourceLabel(source: EventSourceModel): string | null {
  if (source.name?.trim()) return source.name.trim();
  const url = UrlExtensions.safeWeb(source.url);
  return url ? new URL(url).hostname : null;
}
