import type { LocalizedText, TrackingQuery } from '../../contracts';

/**
 * Names a set of countries a consumer groups events by (Ocharo: Local `UZ`, Regional, International): a region lists its
 * ISO-2 `countries`, or takes every country no other region lists (`otherCountries`). An event with no country belongs
 * to no region.
 */
export interface EventRegion {
  readonly key: string;
  readonly label: LocalizedText;
  readonly countries?: readonly string[];
  readonly otherCountries?: boolean;
}

const code = (value: string | null | undefined) => {
  const text = value?.trim().toUpperCase() ?? '';
  return /^[A-Z]{2}$/.test(text) ? text : null;
};

/** Returns the region a country belongs to: the first that lists it, else the first `otherCountries` one; null without a country. */
export function regionOfCountry(
  country: string | null | undefined,
  regions: readonly EventRegion[] | undefined,
): EventRegion | null {
  const known = code(country);
  if (!known || !regions?.length) return null;
  return (
    regions.find((region) => region.countries?.some((item) => item.toUpperCase() === known)) ??
    regions.find((region) => region.otherCountries) ??
    null
  );
}

/**
 * Builds the union of the selected regions for tracking. With the remainder selected, only the explicit countries
 * outside the selection are excluded. An unrestricted selection also shows events with no country.
 */
export function regionQuery(
  region: EventRegion | readonly EventRegion[] | null | undefined,
  regions: readonly EventRegion[],
): Pick<TrackingQuery, 'countries' | 'excludeCountries' | 'includeUnknownCountry'> {
  if (!region) return {};
  const selected = 'key' in region ? [region] : region;
  if (!selected.length) return {};
  const explicit = (items: readonly EventRegion[]) =>
    items.flatMap((item) =>
      item.otherCountries ? [] : (item.countries ?? []).map((country) => country.toUpperCase()),
    );
  const countries = new Set(explicit(selected));
  if (!selected.some((item) => item.otherCountries)) return { countries: [...countries] };

  const excludeCountries = [...new Set(explicit(regions))].filter((country) => !countries.has(country));
  return excludeCountries.length ? { excludeCountries, includeUnknownCountry: false } : {};
}
