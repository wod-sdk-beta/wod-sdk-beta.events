import { flushPromises, mount } from '@vue/test-utils';
import { defineComponent, h, type PropType, type VNodeChild } from 'vue';
import {
  EventsFeed,
  eventsFilterLabels,
  useEventsFilters,
  type EventsFilters,
  type EventsFiltersOptions,
} from '../src/kit';
import { fakeService } from './Fixtures';

/** A component whose setup runs `build`, so a page's setup can be written in a test and its lifecycle hooks attach. */
export const Host = defineComponent({
  props: { build: { type: Function as PropType<() => () => VNodeChild>, required: true } },
  setup: (props) => props.build(),
});

type Responder = Parameters<typeof fakeService>[number];

/** Holds the feed's props the filter state shares: a page passes each to `useEventsFilters` and to the feed. */
const sharedKeys = ['locale', 'kinds', 'regions', 'workflow'] as const;

/** Mounts `EventsFeed` as a page does; `isTracking` and `hiddenStages` among `props` go to the filter state. */
export async function mountFeed(
  props: Record<string, unknown>,
  responders: Responder | ReadonlyArray<Responder>,
  options: { slots?: Record<string, unknown>; attachTo?: HTMLElement } = {},
) {
  const service = fakeService(...[responders].flat());
  const { isTracking, hiddenStages, ...feedProps } = props;
  let filters!: EventsFilters;
  const host = mount(Host, {
    props: {
      build: () => {
        const shared = Object.fromEntries(
          sharedKeys.flatMap((key) => (key in feedProps ? [[key, feedProps[key]]] : [])),
        );
        filters = useEventsFilters({
          client: service.client,
          catalog: 'ocharo',
          today: '2026-11-10',
          isTracking: Boolean(isTracking),
          ...(hiddenStages ? { hiddenStages: hiddenStages as Array<string> } : {}),
          ...(shared as Partial<EventsFiltersOptions>),
        });
        return () =>
          h(
            EventsFeed,
            { client: service.client, catalog: 'ocharo', today: '2026-11-10', ...feedProps, filters } as never,
            (options.slots ?? {}) as never,
          );
      },
    },
    ...(options.attachTo ? { attachTo: options.attachTo } : {}),
  });
  await flushPromises();
  return { ...service, host, wrapper: host.findComponent(EventsFeed), filters };
}

/** Renders the least filter bar a page could build from the headless state and `eventsFilterLabels`. */
export function filterBar(filters: EventsFilters, locale: 'en' | 'ru' | 'uz' = 'en'): VNodeChild {
  const labels = eventsFilterLabels(locale);
  const picked = filters.selection.value;
  const total = filters.totalCount.value;
  const match = filters.matchCount.value;
  return h('div', { 'data-test': 'page-bar' }, [
    h('input', {
      type: 'search',
      'aria-label': labels.searchLabel,
      placeholder: labels.searchPlaceholder,
      value: filters.search.value,
      onInput: (event: Event) => (filters.search.value = (event.target as HTMLInputElement).value),
    }),
    match !== undefined
      ? h(
          'span',
          { 'data-test': 'page-bar-match' },
          labels.matchLabel.replace('{matched}', String(match)).replace('{total}', String(total ?? match)),
        )
      : null,
    ...filters.facetDefinitions.value.map((facet) =>
      h(
        'div',
        { 'data-facet': facet.key, 'data-placement': facet.placement },
        facet.kind === 'toggle'
          ? [
              h(
                'button',
                {
                  type: 'button',
                  'aria-pressed': picked[facet.key] === true,
                  onClick: () => {
                    const next = { ...picked };
                    if (picked[facet.key] === true) delete next[facet.key];
                    else next[facet.key] = true;
                    filters.selection.value = next;
                  },
                },
                facet.label,
              ),
            ]
          : facet.options.map((option) =>
              h(
                'button',
                {
                  type: 'button',
                  'data-value': option.value,
                  onClick: () =>
                    (filters.selection.value = {
                      ...picked,
                      [facet.key]: facet.kind === 'multi' ? [option.value] : option.value,
                    }),
                },
                option.count === undefined ? option.label : `${option.label} ${option.count}`,
              ),
            ),
      ),
    ),
  ]);
}
