import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import { ApiFailureCode, ApiFailureFactory } from '@wod-sdk-beta/fe/foundation/http';
import { problemResponse, type FakeRequest, pickOption } from '@wod-sdk-beta/fe/testing';
import { SkeletonState } from '@wod-sdk-beta/fe/presentation/feedback';
import type { Component } from 'vue';
import {
  CatalogEventsTable,
  DigestEditor,
  DigestRunHistory,
  DigestsPanel,
  ImportPanel,
  IntakeStatusPanel,
  ObservationsList,
  ReviewQueue,
} from '../src/admin';
import type { DigestModel } from '../src/contracts';
import { EventDetail, EventsDeadlines, toEventsFailure, type EventsClient } from '../src/kit';
import { envelope, eventModel, fakeService, observationModel } from './Fixtures';
import { mountFeed } from './FeedPage';
import { openPicker } from './Picker';

const wrappers: Array<{ unmount: () => void }> = [];
afterEach(() => {
  for (const wrapper of wrappers.splice(0)) wrapper.unmount();
  document.body.innerHTML = '';
});

const digest: DigestModel = {
  id: 'd1',
  catalog: 'ocharo',
  name: 'Ocharo weekly',
  enabled: true,
  channel: 'telegram',
  schedule: { days: ['monday'], times: ['09:00'], timeZone: 'Asia/Tashkent' },
  selection: { newSinceLastRun: true, startingWithinDays: 30, deadlineWithinDays: 14 },
  recipients: [{ subject: '0193f3a4-0000-7000-8000-00000000000a' }],
  language: 'uz-Latn',
  itemCap: 20,
  revision: 1,
  createdAtUtc: '2026-11-17T08:00:00Z',
  updatedAtUtc: '2026-11-17T08:00:00Z',
};

const bundle = { format: 'wod.events-import.v1', source: 'afisha-v1', rows: [{ legacyId: 'a' }] };
const report = { dryRun: true, source: 'afisha-v1', created: 1, updated: 0, unchanged: 0, failed: 0, map: [] };

/** A request that never answers, so a test reads the screen while a retry goes. */
const hang = () => new Promise<Response>(() => {});
const unavailable = () => problemResponse(503, 'Unavailable');

/** Fails the first request `target` matches and leaves the next one hanging; every other request answers. */
function failOnce(target: (request: FakeRequest) => boolean, others: (request: FakeRequest) => Response) {
  let failed = false;
  return (request: FakeRequest) => {
    if (!target(request)) return others(request);
    if (failed) return hang();
    failed = true;
    return unavailable();
  };
}

const answer = (request: FakeRequest) => {
  const path = request.url.pathname;
  if (path.endsWith('/workflow')) return envelope({ stages: [], revision: 1 });
  if (path.endsWith('/digests/d1')) return envelope(digest);
  if (path.endsWith('/digests')) return envelope([digest]);
  if (path.endsWith('/runs')) return envelope({ items: [], nextCursor: null });
  return problemResponse(404, 'Not found');
};

async function render(component: Component, props: Record<string, unknown>) {
  const wrapper = mount(component, { props: props as never, attachTo: document.body });
  wrappers.push(wrapper);
  await flushPromises();
  await flushPromises();
  return wrapper;
}

const skeletons = (wrapper: ReturnType<typeof mount>) => wrapper.findAllComponents(SkeletonState).length;
const reload = (wrapper: ReturnType<typeof mount>) =>
  wrapper.findAll('[role="alert"] button').find((button) => button.text() === 'Reload')!;

/** One row per kind of screen that reads with a retry: what it mounts, and the request that fails. */
const screens: Array<[string, Component, Record<string, unknown>, string]> = [
  ['the catalog events table', CatalogEventsTable, { catalog: 'ocharo' }, '/events'],
  ['the review queue', ReviewQueue, { catalog: 'ocharo' }, '/review'],
  ['the observations list', ObservationsList, { catalog: 'ocharo' }, '/observations'],
  ['the run history', DigestRunHistory, { catalog: 'ocharo', digestId: 'd1' }, '/runs'],
  ['the digest editor', DigestEditor, { catalog: 'ocharo', digestId: 'd1' }, '/digests/d1'],
  ['the digests panel', DigestsPanel, { catalog: 'ocharo' }, '/digests'],
  ['the deadlines panel', EventsDeadlines, { catalog: 'ocharo' }, '/summary'],
  ['the intake panel', IntakeStatusPanel, {}, '/intake'],
  ['the event detail', EventDetail, { catalog: 'ocharo', eventId: 'e1' }, '/events/e1'],
];

describe('a retry after a failed read', () => {
  it.each(screens)('%s keeps the alert and its focused button until the answer', async (_, screen, props, path) => {
    const service = fakeService(failOnce((request) => request.url.pathname.endsWith(path), answer));
    const wrapper = await render(screen, { client: service.client, ...props });
    const button = reload(wrapper);
    (button.element as HTMLElement).focus();
    const before = service.requests.length;

    await button.trigger('click');
    await flushPromises();

    expect(service.requests.length).toBeGreaterThan(before);
    expect(wrapper.find('[role="alert"]').exists()).toBe(true);
    expect(skeletons(wrapper)).toBe(0);
    expect(document.activeElement).toBe(button.element);
  });

  it('the feed keeps the alert and shows no skeleton in its place until the answer', async () => {
    const { wrapper, host, requests } = await mountFeed(
      {},
      failOnce(
        (request) => request.url.pathname.endsWith('/events'),
        () => envelope({ items: [], nextCursor: null }),
      ),
      { attachTo: document.body },
    );
    const button = wrapper.findAll('[role="alert"] button').find((item) => item.text() === 'Reload')!;
    (button.element as HTMLElement).focus();

    await button.trigger('click');
    await flushPromises();

    expect(requests).toHaveLength(2);
    expect(wrapper.find('[role="alert"]').exists()).toBe(true);
    expect(wrapper.text()).not.toContain('Loading events');
    expect(wrapper.text()).not.toContain('No upcoming events');
    expect(document.activeElement).toBe(button.element);
    wrappers.push(host);
  });

  it('a second save of a digest keeps the alert until the answer, with no "Saved" from before', async () => {
    let puts = 0;
    const service = fakeService((request) => {
      if (request.method !== 'PUT') return answer(request);
      puts += 1;
      return puts === 1 ? unavailable() : hang();
    });
    const wrapper = await render(DigestEditor, { client: service.client, catalog: 'ocharo', digestId: 'd1' });

    await wrapper.get('form').trigger('submit');
    await flushPromises();
    expect(wrapper.find('[role="alert"]').exists()).toBe(true);
    await wrapper.get('form').trigger('submit');
    await flushPromises();

    expect(puts).toBe(2);
    expect(wrapper.find('[role="alert"]').exists()).toBe(true);
    expect(wrapper.find('p[role="status"]').exists()).toBe(false);
  });

  it('a second dry run keeps the alert until the answer, and a failed one drops the report from before', async () => {
    let runs = 0;
    const service = fakeService(() => {
      runs += 1;
      return runs === 1 ? envelope(report) : runs === 2 ? unavailable() : hang();
    });
    const wrapper = await render(ImportPanel, { client: service.client, catalog: 'ocharo' });
    const input = wrapper.get('input[type="file"]');
    const file = new File([JSON.stringify(bundle)], 'bundle.json', { type: 'application/json' });
    Object.defineProperty(input.element, 'files', { value: [file], configurable: true });
    await input.trigger('change');
    await flushPromises();
    const dryRun = wrapper.get('[data-test="import-dry-run"]');

    await dryRun.trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-test="import-count-created"]').exists()).toBe(true);
    await dryRun.trigger('click');
    await flushPromises();
    expect(wrapper.find('[role="alert"]').exists()).toBe(true);
    expect(wrapper.find('[data-test="import-count-created"]').exists()).toBe(false);
    await dryRun.trigger('click');
    await flushPromises();

    expect(runs).toBe(3);
    expect(wrapper.find('[role="alert"]').exists()).toBe(true);
  });
});

describe('a digest that could not be read', () => {
  const props = (service: ReturnType<typeof fakeService>) => ({
    client: service.client,
    catalog: 'ocharo',
    digestId: 'd1',
  });
  const title = (wrapper: ReturnType<typeof mount>) => wrapper.get('h2#digest-editor-title').text();

  it('shows the alert with Reload in place of the form, and writes nothing', async () => {
    const service = fakeService((request) =>
      request.url.pathname.endsWith('/digests/d1') ? unavailable() : answer(request),
    );
    const wrapper = await render(DigestEditor, props(service));

    expect(wrapper.findAll('[role="alert"]')).toHaveLength(1);
    expect(reload(wrapper)).toBeDefined();
    expect(wrapper.find('form').exists()).toBe(false);
    expect(skeletons(wrapper)).toBe(0);
    expect(title(wrapper)).toBe('Digests');
    expect(wrapper.find('[data-test="digest-next-run"]').exists()).toBe(false);
    expect(service.requests.filter((request) => request.method !== 'GET')).toEqual([]);
  });

  it('shows the digest’s values once Reload succeeds', async () => {
    let reads = 0;
    const service = fakeService((request) =>
      request.url.pathname.endsWith('/digests/d1') && ++reads === 1 ? unavailable() : answer(request),
    );
    const wrapper = await render(DigestEditor, props(service));

    await reload(wrapper).trigger('click');
    await flushPromises();

    expect(wrapper.find('[role="alert"]').exists()).toBe(false);
    expect(title(wrapper)).toBe('Ocharo weekly');
    expect((wrapper.get('input[name="times"]').element as HTMLInputElement).value).toBe('09:00');
  });

  it('shows skeleton rows and no form while the first read runs', async () => {
    const service = fakeService((request) => (request.url.pathname.endsWith('/digests/d1') ? hang() : answer(request)));
    const wrapper = await render(DigestEditor, props(service));

    expect(wrapper.find('form').exists()).toBe(false);
    expect(skeletons(wrapper)).toBe(3);
    expect(wrapper.findComponent(SkeletonState).element.parentElement!.getAttribute('aria-hidden')).toBe('true');
    expect(title(wrapper)).toBe('Digests');
  });

  it('is not what a new digest is: its form shows at once', () => {
    const service = fakeService(answer);
    const wrapper = mount(DigestEditor, { props: { client: service.client, catalog: 'ocharo' } });
    wrappers.push(wrapper);

    expect(wrapper.find('form').exists()).toBe(true);
    expect(skeletons(wrapper)).toBe(0);
    expect(title(wrapper)).toBe('New digest');
  });
});

describe('a failure and the value from before it', () => {
  it('shows no older event, heading or tracking form beside the failure of another one', async () => {
    const service = fakeService((request) => {
      const path = request.url.pathname;
      if (path.endsWith('/workflow')) return envelope({ stages: [], revision: 1 });
      if (path.endsWith('/history')) return envelope([]);
      if (path.endsWith('/events/a/tracking') || path.endsWith('/tracking/a'))
        return envelope({ event: eventModel('a'), tracking: null });
      return unavailable();
    });
    const wrapper = await render(EventDetail, {
      client: service.client,
      catalog: 'ocharo',
      eventId: 'a',
      showTracking: true,
    });
    expect(wrapper.get('h2#event-detail-title').text()).toBe('Event a');

    await wrapper.setProps({ eventId: 'b' } as never);
    await flushPromises();

    expect(wrapper.find('[role="alert"]').exists()).toBe(true);
    expect(wrapper.find('h2#event-detail-title').exists()).toBe(false);
    expect(wrapper.find('form').exists()).toBe(false);
    expect(wrapper.emitted('title-change')!.at(-1)).toEqual([null]);
  });

  it('drops the failure of an older filter as the table reads another one', async () => {
    let lists = 0;
    const service = fakeService(() => (++lists === 1 ? unavailable() : hang()));
    const wrapper = await render(CatalogEventsTable, { client: service.client, catalog: 'ocharo' });
    expect(wrapper.find('[role="alert"]').exists()).toBe(true);

    const trigger = wrapper.get('[data-test="events-review"]');
    await openPicker(trigger.element);
    await pickOption(trigger.element, 'Published');
    await flushPromises();

    expect(wrapper.find('[role="alert"]').exists()).toBe(false);
    expect(skeletons(wrapper)).toBeGreaterThan(0);
  });

  it('drops the failure of an older state as the observations read another one', async () => {
    let lists = 0;
    const service = fakeService(() => (++lists === 1 ? unavailable() : hang()));
    const wrapper = await render(ObservationsList, { client: service.client, catalog: 'ocharo' });
    expect(wrapper.find('[role="alert"]').exists()).toBe(true);

    await wrapper.get('[data-filter="quarantined"]').trigger('click');
    await flushPromises();

    expect(wrapper.find('[role="alert"]').exists()).toBe(false);
    expect(skeletons(wrapper)).toBeGreaterThan(0);
  });

  it('shows the observations again once the retry answers', async () => {
    let lists = 0;
    const service = fakeService(() =>
      ++lists === 1 ? unavailable() : envelope({ items: [observationModel('o1')], nextCursor: null }),
    );
    const wrapper = await render(ObservationsList, { client: service.client, catalog: 'ocharo' });

    await reload(wrapper).trigger('click');
    await flushPromises();

    expect(wrapper.find('[role="alert"]').exists()).toBe(false);
    expect(wrapper.text()).toContain('capture-o1');
  });
});

/** A client of a consumer whose every call ends cancelled, though the screen aborted none of them. */
const cancelledClient = new Proxy(
  {},
  {
    get: () => () =>
      Promise.resolve({
        ok: false,
        failure: toEventsFailure(ApiFailureFactory.create(ApiFailureCode.Cancelled)),
      }),
  },
) as unknown as EventsClient;

describe('a cancelled answer the screen did not cause', () => {
  it.each(screens.filter(([name]) => !['the intake panel', 'the event detail'].includes(name)))(
    '%s says so and offers the retry, never a blank screen',
    async (_, screen, props) => {
      const wrapper = await render(screen, { client: cancelledClient, ...props });

      expect(wrapper.get('[role="alert"]').text()).toContain('The request was cancelled.');
      expect(reload(wrapper)).toBeDefined();
    },
  );

  it('the feed says so and offers the retry, not an empty catalog', async () => {
    const { wrapper } = await mountFeed({}, () => {
      throw new DOMException('The operation was aborted.', 'AbortError');
    });

    expect(wrapper.get('[role="alert"]').text()).toContain('The request was cancelled.');
    expect(wrapper.text()).not.toContain('No upcoming events');
  });
});
