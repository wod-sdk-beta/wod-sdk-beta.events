import type { LocalizedText, TrackingQuery } from '../../contracts';

/** Names a set of countries a consumer groups events by; an event with no country belongs to no region. */
export interface EventRegion {
  readonly key: string;
  readonly label: LocalizedText;
  /** The region's ISO-2 countries. */
  readonly countries?: ReadonlyArray<string>;
  /** Whether the region takes every country no other region lists. */
  readonly hasOtherCountries?: boolean;
}

const code = (value: string | null | undefined) => {
  const text = value?.trim().toUpperCase() ?? '';
  return /^[A-Z]{2}$/.test(text) ? text : null;
};

/** Returns the first region listing the country, else the first that takes the rest; null without a country. */
export function regionOfCountry(
  country: string | null | undefined,
  regions: ReadonlyArray<EventRegion> | undefined,
): EventRegion | null {
  const known = code(country);
  if (!known || !regions?.length) return null;
  return (
    regions.find((region) => region.countries?.some((item) => item.toUpperCase() === known)) ??
    regions.find((region) => region.hasOtherCountries) ??
    null
  );
}

/** Builds the tracking query's country filter for the union of the selected regions. */
export function regionQuery(
  region: EventRegion | ReadonlyArray<EventRegion> | null | undefined,
  regions: ReadonlyArray<EventRegion>,
): Pick<TrackingQuery, 'countries' | 'excludeCountries' | 'includeUnknownCountry'> {
  if (!region) return {};
  const selected = 'key' in region ? [region] : region;
  if (!selected.length) return {};
  const explicit = (items: ReadonlyArray<EventRegion>) =>
    items.flatMap((item) =>
      item.hasOtherCountries ? [] : (item.countries ?? []).map((country) => country.toUpperCase()),
    );
  const countries = new Set(explicit(selected));
  if (!selected.some((item) => item.hasOtherCountries)) return { countries: [...countries] };

  const excludeCountries = [...new Set(explicit(regions))].filter((country) => !countries.has(country));
  return excludeCountries.length ? { excludeCountries, includeUnknownCountry: false } : {};
}
