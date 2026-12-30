import { useAbortableRequest } from '@wod-sdk-beta/fe/foundation/async';
import { RegionCodes, regionFlag, regionName } from '@wod-sdk-beta/fe/foundation/i18n';
import {
  computed,
  getCurrentInstance,
  onMounted,
  onScopeDispose,
  shallowRef,
  toValue,
  watch,
  type ComputedRef,
  type MaybeRefOrGetter,
  type Ref,
} from 'vue';
import {
  EventReviewState,
  EventsConstants,
  TrackingPriority,
  TrackingSort,
  type CatalogKindModel,
  type EventQuery,
  type TrackingFacetCount,
  type TrackingQuery,
  type WorkflowModel,
} from '../../contracts';
import type { EventsClient } from '../client/CreateEventsClient';
import { localIsoDate } from '../dates/EventDates';
import { addEventDays, eventDateRange, EventDatePreset } from '../facts/EventDatePresets';
import { regionQuery, type EventRegion } from '../facts/EventRegions';
import {
  EventsFacetKey,
  EventsFacetKind,
  EventsFacetPlacement,
  type EventsFacet,
  type EventsFacetOption,
  type EventsFilterSelection,
} from '../facts/EventsFacets';
import { EventsLabels } from '../text/EventsLabels';
import { EventsLocale, pickText } from '../text/EventsLocale';
import { eventsText, type EventsMessageKey } from '../text/EventsMessages';

/** Holds what a page passes: each option is a value, a ref or a getter, and the state follows the ones that change. */
export interface EventsFiltersOptions {
  readonly client: MaybeRefOrGetter<EventsClient>;
  readonly catalog: MaybeRefOrGetter<string>;
  readonly locale?: MaybeRefOrGetter<EventsLocale | undefined>;
  /** The person's calendar day, `YYYY-MM-DD`; the browser's by default. */
  readonly today?: MaybeRefOrGetter<string | undefined>;
  /** The catalog's kinds, for the filter and the labels. */
  readonly kinds?: MaybeRefOrGetter<ReadonlyArray<CatalogKindModel> | undefined>;
  /** The switch from the catalog's events to the organization's tracking: stages, priority and server counts. */
  readonly isTracking?: MaybeRefOrGetter<boolean | undefined>;
  /** The organization's workflow; read with `client.getWorkflow()` when absent and `isTracking` is on. */
  readonly workflow?: MaybeRefOrGetter<Pick<WorkflowModel, 'stages' | 'defaultStage'> | null | undefined>;
  /** Stages left out unless their own filter or the "Show …" toggle asks. */
  readonly hiddenStages?: MaybeRefOrGetter<ReadonlyArray<string> | undefined>;
  /** The consumer's regions: scope chips over country sets (with counts, summed from the countries facet). */
  readonly regions?: MaybeRefOrGetter<ReadonlyArray<EventRegion> | undefined>;
  /** Lets the reader select several regions. An empty selection shows all regions. */
  readonly canSelectMultipleRegions?: MaybeRefOrGetter<boolean | undefined>;
}

/** Holds the range a reader picked for the `custom` date preset, as `YYYY-MM-DD` days. */
export interface EventsCustomRange {
  readonly from: string;
  readonly to: string;
}

/** Holds the URL query params a state travels in; a list is a repeated key. */
export type EventsRouteQuery = Readonly<Record<string, string | ReadonlyArray<string | null> | null | undefined>>;

/** Holds the feed's filter state, so a page can build its own filter bar and an `EventsFeed` can list from it. */
export interface EventsFilters {
  /** The search box's text; bind it with `v-model:search`. The query takes it after a short pause. */
  readonly search: Ref<string>;
  /** The picks by facet key; bind it with `v-model`. A write keeps no default (the "All" scope, the upcoming dates). */
  readonly selection: Ref<EventsFilterSelection>;
  /** How the tracking list is ordered; bind it with `v-model` on a select. */
  readonly sort: Ref<TrackingSort>;
  /** The range the `custom` preset lists; a preset other than `custom` clears it. */
  readonly customRange: Ref<EventsCustomRange | null>;
  /** The date preset the `when` facet holds, `upcoming` by default. */
  readonly preset: ComputedRef<EventDatePreset>;
  /** Whether the state is the organization's tracking. */
  readonly isTracking: ComputedRef<boolean>;
  /** The workflow: the option's, else the one read from the client; null until it arrives. */
  readonly workflow: ComputedRef<Pick<WorkflowModel, 'stages' | 'defaultStage'> | null>;
  /** The facets a page's own bar renders, in display order, with the server's counts under `isTracking`. */
  readonly facetDefinitions: ComputedRef<ReadonlyArray<EventsFacet>>;
  /** How many events the current query lists (tracking only). */
  readonly matchCount: ComputedRef<number | undefined>;
  /** How many events the default view lists (tracking only), once `matchCount` is known. */
  readonly totalCount: ComputedRef<number | undefined>;
  /** The catalog query the feed lists with, without `isTracking`. */
  readonly eventQuery: ComputedRef<EventQuery>;
  /** The tracking query the feed lists with under `isTracking`, before its sort, cursor and limit. */
  readonly trackingQuery: ComputedRef<TrackingQuery>;
  /** Changes whenever what the feed lists changes: the query, and under `isTracking` the sort. */
  readonly queryKey: ComputedRef<string>;
  /** Whether the reader chose anything: a search or a pick. */
  readonly isFiltered: ComputedRef<boolean>;
  /** Stores what the bar reports, leaving the defaults out: the "All" scope and the upcoming dates are no choice. */
  select(selection: EventsFilterSelection): void;
  /** Reads the facet counts again (tracking only), after a write that changes them. */
  refresh(): void;
  /** Builds the tracking query for a window of `YYYY-MM-DD` days: every picked filter but the date preset. */
  toWindowQuery(from: string, to: string): TrackingQuery;
  /** Writes the state as URL query params, leaving out what holds no choice. */
  toRouteQuery(): Record<string, string | Array<string>>;
  /** Reads the state from URL query params; a page given the same query reads the same filters. */
  fromRouteQuery(query: EventsRouteQuery): void;
}

const AllScopes = 'all';
const DeadlineFacetDays = 30;
const DebounceMs = 250;
/** Holds the facet keys `toRouteQuery` carries. */
const RouteFacetKeys = [
  EventsFacetKey.Stage,
  EventsFacetKey.Kind,
  EventsFacetKey.City,
  EventsFacetKey.Source,
  EventsFacetKey.Scope,
  EventsFacetKey.When,
] as const;

const PresetKeys: Record<EventDatePreset, EventsMessageKey> = {
  [EventDatePreset.Upcoming]: 'datePresetUpcoming',
  [EventDatePreset.Today]: 'datePresetToday',
  [EventDatePreset.ThisMonth]: 'datePresetThisMonth',
  [EventDatePreset.Next3Months]: 'datePresetNext3Months',
  [EventDatePreset.ThisYear]: 'datePresetThisYear',
  [EventDatePreset.Past]: 'datePresetPast',
  [EventDatePreset.Custom]: 'datePresetCustom',
};

const upper = (value: string) => value.toUpperCase();
const countOf = (list: ReadonlyArray<TrackingFacetCount> | undefined, value: string) =>
  list?.find((item) => item.value === value)?.count;

/** Writes a selection with its keys sorted, so two selections of the same picks compare equal. */
function canonical(selection: EventsFilterSelection): string {
  return JSON.stringify(Object.entries(selection).sort(([a], [b]) => a.localeCompare(b)));
}

/** Owns the headless filter state the events feed lists with: the picks, the facets, the counts and the query. */
export function useEventsFilters(options: EventsFiltersOptions): EventsFilters {
  const client = () => toValue(options.client);
  const catalog = () => toValue(options.catalog);
  const locale = computed(() => toValue(options.locale) ?? EventsLocale.En);
  const day = computed(() => toValue(options.today) ?? localIsoDate());
  const kinds = computed(() => toValue(options.kinds));
  const isTracking = computed(() => toValue(options.isTracking) ?? false);
  const regions = computed(() => toValue(options.regions));
  const canSelectMultipleRegions = computed(() => toValue(options.canSelectMultipleRegions) ?? false);
  const hidden = computed(() => (toValue(options.hiddenStages) ?? []).filter((key) => key !== ''));

  const search = shallowRef('');
  const text = shallowRef('');
  const selected = shallowRef<EventsFilterSelection>({});
  const sort = shallowRef<TrackingSort>(TrackingSort.Starts);
  const customRange = shallowRef<EventsCustomRange | null>(null);
  let timer: ReturnType<typeof setTimeout> | undefined;

  const workflowRequest = useAbortableRequest((signal) => client().getWorkflow(signal));
  const workflow = computed(() => toValue(options.workflow) ?? workflowRequest.value.value ?? null);
  const stages = computed(() => workflow.value?.stages ?? []);
  const hiddenLabels = computed(() =>
    hidden.value.map((key) => EventsLabels.stage(key, stages.value, locale.value)).join(', '),
  );

  /** The values a choice facet holds, whatever its kind; a toggle holds none. */
  function pick(key: EventsFacetKey): ReadonlyArray<string> {
    const value = selected.value[key];
    if (value === undefined || value === null || value === '' || typeof value === 'boolean') return [];
    return typeof value === 'string' ? [value] : value;
  }
  const one = (key: EventsFacetKey) => pick(key)[0] ?? '';
  /** Whether a toggle facet is on: its selection value is `true`, its key absent while off. */
  const on = (key: EventsFacetKey) => selected.value[key] === true;

  const regionFilters = computed(() =>
    regionQuery(
      regions.value?.filter((region) => pick(EventsFacetKey.Scope).includes(region.key)),
      regions.value ?? [],
    ),
  );
  const preset = computed<EventDatePreset>(() => {
    const value = one(EventsFacetKey.When);
    return (Object.values(EventDatePreset) as ReadonlyArray<string>).includes(value)
      ? (value as EventDatePreset)
      : EventDatePreset.Upcoming;
  });
  const dateRange = computed(() => eventDateRange(preset.value, day.value, customRange.value));
  const dates = computed(() => ({
    ...(dateRange.value.from ? { from: dateRange.value.from } : {}),
    ...(dateRange.value.to ? { to: dateRange.value.to } : {}),
    ...(dateRange.value.includeUndated ? { includeUndated: true } : {}),
  }));

  /** The catalog query: the filters the catalog list and the calendar file take. */
  const eventQuery = computed<EventQuery>(() => {
    const scopedCountries = regionFilters.value.countries;
    const country = regions.value?.length
      ? scopedCountries?.length === 1
        ? scopedCountries[0]!
        : ''
      : pick(EventsFacetKey.Country).length === 1
        ? pick(EventsFacetKey.Country)[0]!
        : '';
    return {
      review: EventReviewState.Published,
      ...dates.value,
      ...(text.value ? { text: text.value } : {}),
      ...(pick(EventsFacetKey.Kind).length === 1 ? { kind: pick(EventsFacetKey.Kind)[0]! } : {}),
      ...(country ? { country } : {}),
    };
  });
  /** Every picked tracking filter but the dates. */
  const pickedFilters = computed<TrackingQuery>(() => {
    const picked = pick(EventsFacetKey.Stage);
    const kindPicks = pick(EventsFacetKey.Kind);
    const countryPicks = pick(EventsFacetKey.Country);
    const cityPicks = pick(EventsFacetKey.City);
    const sourcePicks = pick(EventsFacetKey.Source);
    return {
      ...(text.value ? { text: text.value } : {}),
      ...(kindPicks.length ? { kinds: kindPicks } : {}),
      ...(regions.value?.length ? regionFilters.value : countryPicks.length ? { countries: countryPicks } : {}),
      ...(cityPicks.length ? { cities: cityPicks } : {}),
      ...(sourcePicks.length ? { sources: sourcePicks } : {}),
      ...(picked.length
        ? { stages: picked }
        : hidden.value.length && !on(EventsFacetKey.Hidden)
          ? { excludeStages: hidden.value }
          : {}),
      ...(on(EventsFacetKey.Priority) ? { priority: TrackingPriority.High } : {}),
      ...(on(EventsFacetKey.Deadline) ? { deadlineBefore: addEventDays(day.value, DeadlineFacetDays) } : {}),
    };
  });
  /** The tracking query; the facets read takes it as it is, and the list adds the sort, the cursor and the limit. */
  const trackingQuery = computed<TrackingQuery>(() => ({ ...dates.value, ...pickedFilters.value }));
  /** The base query: nothing the reader chose, the default upcoming view with the hidden stages still left out. */
  const baseQuery = computed<TrackingQuery>(() => ({
    includeUndated: true,
    from: day.value,
    ...(hidden.value.length ? { excludeStages: hidden.value } : {}),
  }));
  const facetsKey = computed(() => (isTracking.value ? JSON.stringify(trackingQuery.value) : ''));
  const queryKey = computed(() =>
    JSON.stringify(isTracking.value ? [trackingQuery.value, sort.value] : eventQuery.value),
  );
  const isFiltered = computed(() => Boolean(text.value || Object.keys(selected.value).length));

  const facets = useAbortableRequest((signal) => client().getTrackingFacets(catalog(), trackingQuery.value, signal));
  const baseFacets = useAbortableRequest((signal) => client().getTrackingFacets(catalog(), baseQuery.value, signal));

  function refresh() {
    if (!isTracking.value) return;
    void facets.run();
    void baseFacets.run();
  }

  // --- Facets ---

  const capitalized = (value: string) =>
    value ? value.charAt(0).toLocaleUpperCase(locale.value) + value.slice(1) : value;

  /** Builds a facet's options from the server's counts, keeping a chosen value that the counts no longer list. */
  function countedOptions(
    key: EventsFacetKey,
    list: ReadonlyArray<TrackingFacetCount>,
    label: (item: TrackingFacetCount) => string,
  ): Array<EventsFacetOption> {
    const options: Array<EventsFacetOption> = list.map((item) => ({
      value: item.value,
      label: label(item),
      count: item.count,
      ...(item.channels?.length ? { sourceChannels: item.channels } : {}),
    }));
    for (const value of pick(key)) {
      if (
        !options.some(
          (option) => option.value === value || option.sourceChannels?.some((channel) => channel.value === value),
        )
      ) {
        options.push({ value, label: label({ value, count: 0 }), count: 0 });
      }
    }
    return options;
  }

  /** Sums the countries facet over a region's country set; a `hasOtherCountries` region takes the unlisted ones. */
  function regionCount(region: EventRegion, list: ReadonlyArray<TrackingFacetCount>): number {
    const listed = new Set(
      (regions.value ?? []).flatMap((item) => (item.hasOtherCountries ? [] : (item.countries ?? []))).map(upper),
    );
    const own = new Set((region.countries ?? []).map(upper));
    return list.reduce((sum, item) => {
      const code = upper(item.value);
      return (region.hasOtherCountries ? !listed.has(code) : own.has(code)) ? sum + item.count : sum;
    }, 0);
  }

  const countryLabel = (code: string) => `${regionFlag(code)} ${regionName(code, locale.value)}`.trim();
  const allCountries = computed(() =>
    RegionCodes.map((code) => ({ value: code, label: countryLabel(code) })).sort((a, b) =>
      a.label.localeCompare(b.label, locale.value),
    ),
  );

  const facetDefinitions = computed<ReadonlyArray<EventsFacet>>(() => {
    const counts = isTracking.value ? facets.value.value : null;
    const lang = locale.value;
    const msg = (key: EventsMessageKey, params?: Record<string, string | number>) => eventsText(key, lang, params);
    const definitions: Array<EventsFacet> = [];

    if (regions.value?.length) {
      definitions.push({
        key: EventsFacetKey.Scope,
        label: msg('scope'),
        kind: canSelectMultipleRegions.value ? EventsFacetKind.Multi : EventsFacetKind.Single,
        placement: EventsFacetPlacement.Inline,
        options: [
          ...(canSelectMultipleRegions.value ? [] : [{ value: AllScopes, label: msg('all') }]),
          ...regions.value.map((region) => ({
            value: region.key,
            label: pickText(region.label, lang) || region.key,
            ...(counts ? { count: regionCount(region, counts.countries) } : {}),
          })),
        ],
      });
    }

    const kindOptions = counts
      ? countedOptions(EventsFacetKey.Kind, counts.kinds, (item) => EventsLabels.kind(item.value, kinds.value, lang))
      : (kinds.value ?? []).map((item) => ({ value: item.key, label: pickText(item.label, lang) || item.key }));
    if (kindOptions.length) {
      definitions.push({
        key: EventsFacetKey.Kind,
        label: msg('kind'),
        kind: isTracking.value ? EventsFacetKind.Multi : EventsFacetKind.Single,
        placement: EventsFacetPlacement.Inline,
        options: kindOptions,
      });
    }

    if (isTracking.value) {
      const toStageLabel = (item: TrackingFacetCount) => EventsLabels.stage(item.value, stages.value, lang);
      const stageOptions = counts
        ? countedOptions(EventsFacetKey.Stage, counts.stages, toStageLabel)
        : stages.value.map((item) => ({
            value: item.key,
            label: EventsLabels.stage(item.key, stages.value, lang),
          }));
      if (stageOptions.length) {
        definitions.push({
          key: EventsFacetKey.Stage,
          label: msg('stage'),
          kind: EventsFacetKind.Multi,
          placement: EventsFacetPlacement.Popover,
          options: stageOptions,
        });
      }
      if (hidden.value.length && !pick(EventsFacetKey.Stage).length) {
        definitions.push({
          key: EventsFacetKey.Hidden,
          label: msg('showHidden', { labels: hiddenLabels.value }),
          kind: EventsFacetKind.Toggle,
          placement: EventsFacetPlacement.Popover,
        });
      }
      if (counts?.cities.length || pick(EventsFacetKey.City).length) {
        definitions.push({
          key: EventsFacetKey.City,
          label: msg('city'),
          kind: EventsFacetKind.Multi,
          placement: EventsFacetPlacement.Popover,
          options: countedOptions(EventsFacetKey.City, counts?.cities ?? [], (item) => capitalized(item.value)),
        });
      }
      if (counts?.sources.length || pick(EventsFacetKey.Source).length) {
        definitions.push({
          key: EventsFacetKey.Source,
          label: msg('sourceFacet'),
          kind: EventsFacetKind.Multi,
          placement: EventsFacetPlacement.Popover,
          options: countedOptions(EventsFacetKey.Source, counts?.sources ?? [], (item) =>
            item.value === EventsConstants.curatedSource ? msg('sourceCurated') : (item.label ?? item.value),
          ),
        });
      }
      if (!regions.value?.length && (counts?.countries.length || pick(EventsFacetKey.Country).length)) {
        definitions.push({
          key: EventsFacetKey.Country,
          label: msg('country'),
          kind: EventsFacetKind.Multi,
          placement: EventsFacetPlacement.Popover,
          options: countedOptions(EventsFacetKey.Country, counts?.countries ?? [], (item) => countryLabel(item.value)),
        });
      }
      definitions.push({
        key: EventsFacetKey.Priority,
        label: msg('highPriority'),
        kind: EventsFacetKind.Toggle,
        placement: EventsFacetPlacement.Popover,
        ...(counts ? { count: countOf(counts.priorities, TrackingPriority.High) ?? 0 } : {}),
      });
      definitions.push({
        key: EventsFacetKey.Deadline,
        label: msg('deadlineSoon'),
        kind: EventsFacetKind.Toggle,
        placement: EventsFacetPlacement.Popover,
        ...(counts ? { count: counts.openDeadline.count } : {}),
      });
    } else if (!regions.value?.length) {
      definitions.push({
        key: EventsFacetKey.Country,
        label: msg('country'),
        kind: EventsFacetKind.Single,
        placement: EventsFacetPlacement.Popover,
        options: allCountries.value,
      });
    }

    definitions.push({
      key: EventsFacetKey.When,
      label: msg('dateFacet'),
      kind: EventsFacetKind.Single,
      placement: EventsFacetPlacement.Popover,
      options: Object.values(EventDatePreset).map((value) => ({ value, label: msg(PresetKeys[value]) })),
    });
    return definitions;
  });

  const matchCount = computed(() => (isTracking.value ? facets.value.value?.total : undefined));
  const totalCount = computed(() =>
    isTracking.value && matchCount.value !== undefined ? baseFacets.value.value?.total : undefined,
  );

  function scopeSelection(values: ReadonlyArray<string>): string | ReadonlyArray<string> | undefined {
    const known = (key: string) => key !== AllScopes && regions.value?.some((region) => region.key === key);
    if (!canSelectMultipleRegions.value) return values[0] && known(values[0]) ? values[0] : undefined;
    const valid = [...new Set(values)].filter(known);
    return valid.length ? valid : undefined;
  }

  function select(next: EventsFilterSelection) {
    const { [EventsFacetKey.Scope]: scope, [EventsFacetKey.When]: when, ...rest } = next;
    const scopeKeys = typeof scope === 'string' ? [scope] : Array.isArray(scope) ? scope : [];
    const chosenScope = scopeSelection(scopeKeys);
    selected.value = {
      ...rest,
      ...(chosenScope !== undefined ? { [EventsFacetKey.Scope]: chosenScope } : {}),
      ...(typeof when === 'string' && when !== EventDatePreset.Upcoming ? { [EventsFacetKey.When]: when } : {}),
    };
  }
  const selection = computed<EventsFilterSelection>({ get: () => selected.value, set: select });

  // --- Pages ---

  function toWindowQuery(from: string, to: string): TrackingQuery {
    return { ...pickedFilters.value, from, to };
  }

  function toRouteQuery(): Record<string, string | Array<string>> {
    const query: Record<string, string | Array<string>> = {};
    const list = (param: string, key: EventsFacetKey) => {
      if (pick(key).length) query[param] = [...pick(key)];
    };
    if (search.value.trim()) query.q = search.value.trim();
    list('stages', EventsFacetKey.Stage);
    list('kinds', EventsFacetKey.Kind);
    list('cities', EventsFacetKey.City);
    list('sources', EventsFacetKey.Source);
    if (canSelectMultipleRegions.value && pick(EventsFacetKey.Scope).length > 1) list('regions', EventsFacetKey.Scope);
    else if (one(EventsFacetKey.Scope)) query.regions = one(EventsFacetKey.Scope);
    if (one(EventsFacetKey.When)) query.when = one(EventsFacetKey.When);
    if (sort.value !== TrackingSort.Starts) query.sort = sort.value;
    return query;
  }

  function fromRouteQuery(query: EventsRouteQuery) {
    const values = (param: string): Array<string> => {
      const raw = query[param];
      return (typeof raw === 'string' ? [raw] : (raw ?? [])).filter(
        (value): value is string => typeof value === 'string' && value !== '',
      );
    };
    const next: Record<string, string | ReadonlyArray<string>> = {};
    // The picks the params do not carry (toggles, a country list) stay as they are.
    for (const [key, value] of Object.entries(selected.value)) {
      if (!(RouteFacetKeys as ReadonlyArray<string>).includes(key) && value !== undefined && value !== null) {
        next[key] = value as string | ReadonlyArray<string>;
      }
    }
    const kindValues = values('kinds');
    if (kindValues.length) next[EventsFacetKey.Kind] = isTracking.value ? kindValues : kindValues[0]!;
    if (isTracking.value) {
      for (const [param, key] of [
        ['stages', EventsFacetKey.Stage],
        ['cities', EventsFacetKey.City],
        ['sources', EventsFacetKey.Source],
      ] as const) {
        const list = values(param);
        if (list.length) next[key] = list;
      }
    }
    const scope = scopeSelection(values('regions'));
    if (scope !== undefined) next[EventsFacetKey.Scope] = scope;
    const when = values('when')[0];
    const presets = Object.values(EventDatePreset) as ReadonlyArray<string>;
    if (when && when !== EventDatePreset.Upcoming && presets.includes(when)) next[EventsFacetKey.When] = when;

    if (canonical(next as EventsFilterSelection) !== canonical(selected.value))
      selected.value = next as EventsFilterSelection;
    const order = values('sort')[0];
    sort.value =
      isTracking.value && (Object.values(TrackingSort) as ReadonlyArray<string>).includes(order ?? '')
        ? (order as TrackingSort)
        : TrackingSort.Starts;
    const typed = values('q')[0] ?? '';
    search.value = typed;
    text.value = typed.trim();
  }

  // --- Wiring ---

  watch(search, (value) => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      text.value = value.trim();
    }, DebounceMs);
  });
  watch(preset, (value) => {
    if (value !== EventDatePreset.Custom) customRange.value = null;
  });
  watch([facetsKey, catalog, client], () => {
    if (isTracking.value) void facets.run();
  });
  watch([catalog, client, isTracking, day, () => hidden.value.join('\u0000')], () => {
    if (isTracking.value) void baseFacets.run();
  });
  function start() {
    if (isTracking.value && !toValue(options.workflow)) void workflowRequest.run();
    refresh();
  }
  if (getCurrentInstance()) onMounted(start);
  else start();
  onScopeDispose(() => clearTimeout(timer));

  return {
    search,
    selection,
    sort,
    customRange,
    preset,
    isTracking,
    workflow,
    facetDefinitions,
    matchCount,
    totalCount,
    eventQuery,
    trackingQuery,
    queryKey,
    isFiltered,
    select,
    refresh,
    toWindowQuery,
    toRouteQuery,
    fromRouteQuery,
  };
}
