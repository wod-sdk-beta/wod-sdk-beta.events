import { flushPromises, mount } from '@vue/test-utils';
import { SkeletonState } from '@wod-sdk-beta/fe/presentation/feedback';
import { pickOption, problemResponse, type FakeRequest } from '@wod-sdk-beta/fe/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Component } from 'vue';
import {
  CatalogEventsTable,
  DigestEditor,
  DigestsPanel,
  EventSourcesPanel,
  ImportPanel,
  IntakeStatusPanel,
  ReviewItem,
} from '../src/admin';
import type { DigestModel, IntakeStatusModel, ReviewItemModel, TrackingModel } from '../src/contracts';
import { EventDetail, EventsDeadlines, TrackingForm } from '../src/kit';
import { envelope, eventModel, fakeService, sourceModel } from './Fixtures';
import { openPicker } from './Picker';

const wrappers: Array<ReturnType<typeof mount>> = [];
afterEach(() => {
  for (const wrapper of wrappers.splice(0)) wrapper.unmount();
  document.body.innerHTML = '';
});

type Respond = (request: FakeRequest) => Response | Promise<Response>;

const hang = () => new Promise<Response>(() => {});
const unavailable = () => problemResponse(503, 'Unavailable');

/** Holds a request open until the test answers it. */
function later() {
  let answer!: (response: Response) => void;
  const response = new Promise<Response>((resolve) => (answer = resolve));
  return { response, answer };
}

async function settle() {
  await flushPromises();
  await flushPromises();
}

async function render(component: Component, respond: Respond, props: Record<string, unknown>) {
  const service = fakeService(respond);
  const wrapper = mount(component, { props: { client: service.client, ...props } as never, attachTo: document.body });
  wrappers.push(wrapper);
  await settle();
  return { ...service, wrapper };
}

type Wrapper = ReturnType<typeof mount>;

async function change(wrapper: Wrapper, props: Record<string, unknown>) {
  await wrapper.setProps(props as never);
  await settle();
}

async function press(wrapper: Wrapper, text: string) {
  await wrapper
    .findAll('button')
    .find((button) => button.text() === text)!
    .trigger('click');
  await settle();
}

async function click(wrapper: Wrapper, selector: string) {
  await wrapper.get(selector).trigger('click');
  await settle();
}

const has = (wrapper: Wrapper, selector: string) => wrapper.find(selector).exists();
const skeletons = (wrapper: Wrapper) => wrapper.findAllComponents(SkeletonState).length;
const writes = (requests: ReadonlyArray<FakeRequest>) => requests.filter((request) => request.method !== 'GET');
const fieldValue = (wrapper: Wrapper, name: string) =>
  (wrapper.get(`[name="${name}"]`).element as HTMLInputElement | HTMLTextAreaElement).value;

const workflow = { stages: [{ key: 'candidate' }, { key: 'going' }], defaultStage: 'candidate', revision: 1 };
const record = (eventId: string): TrackingModel => ({
  id: `t-${eventId}`,
  eventId,
  stage: 'going',
  priority: 'high',
  notes: `Notes of ${eventId}`,
  revision: 7,
  createdAtUtc: '2026-11-01T10:00:00Z',
  updatedAtUtc: '2026-11-01T10:00:00Z',
});

/** The event a tracking request is about. */
const about = (request: FakeRequest) => /\/tracking\/([^/]+)/.exec(request.url.pathname)?.[1] ?? '';
const trackedB = () => envelope({ event: eventModel('b'), tracking: record('b') });

/** Serves the tracked event `a`; a read of `b` answers what `readB` gives, and a write what `write` gives. */
const tracked =
  (readB: () => Response | Promise<Response>, write: Respond = hang): Respond =>
  (request) => {
    const path = request.url.pathname;
    if (path.endsWith('/workflow')) return envelope(workflow);
    if (path.endsWith('/history')) return envelope([]);
    if (request.method !== 'GET') return write(request);
    return about(request) === 'b' ? readB() : envelope({ event: eventModel('a'), tracking: record('a') });
  };

describe('a tracking form whose event changes', () => {
  const form = (respond: Respond) => render(TrackingForm, respond, { catalog: 'ocharo', eventId: 'a' });

  it('shows nothing of the older event, and saves nothing, until the newer one is read', async () => {
    const { wrapper, requests } = await form(tracked(hang));
    expect(fieldValue(wrapper, 'notes')).toBe('Notes of a');

    await change(wrapper, { eventId: 'b' });
    if (has(wrapper, 'form')) await wrapper.get('form').trigger('submit');
    await settle();

    expect(writes(requests)).toEqual([]);
    expect(has(wrapper, 'form')).toBe(false);
    expect(skeletons(wrapper)).toBeGreaterThan(0);
  });

  it('shows the alert with Reload, and no older draft, when the newer read fails', async () => {
    const { wrapper } = await form(tracked(unavailable));

    await change(wrapper, { eventId: 'b' });

    expect(wrapper.get('[role="alert"] button').text()).toBe('Reload');
    expect(has(wrapper, 'form')).toBe(false);
    expect(skeletons(wrapper)).toBe(0);
  });

  it('says the draft is gone with its event, and never takes it for the newer one’s', async () => {
    const answer = later();
    const { wrapper } = await form(tracked(() => answer.response));
    await wrapper.get('textarea[name="notes"]').setValue('A draft for a');
    expect(wrapper.emitted('dirty')).toEqual([[true]]);

    await change(wrapper, { eventId: 'b' });
    expect(wrapper.emitted('dirty')).toEqual([[true], [false]]);
    answer.answer(trackedB());
    await settle();

    expect(fieldValue(wrapper, 'notes')).toBe('Notes of b');
    expect(wrapper.emitted('dirty')).toEqual([[true], [false]]);
  });

  it('says the draft is gone when the form itself goes', async () => {
    const said: Array<boolean> = [];
    const { wrapper } = await render(TrackingForm, tracked(hang), {
      catalog: 'ocharo',
      eventId: 'a',
      onDirty: (dirty: boolean) => said.push(dirty),
    });
    await wrapper.get('textarea[name="notes"]').setValue('A draft for a');

    wrappers.pop()!.unmount();

    expect(said).toEqual([true, false]);
  });

  it('leaves the newer event’s confirmation alone when the older one’s removal answers late', async () => {
    const answer = later();
    const { wrapper } = await form(tracked(trackedB, () => answer.response));
    await press(wrapper, 'Stop tracking');
    await press(wrapper, 'Confirm: stop tracking');
    await change(wrapper, { eventId: 'b' });
    await press(wrapper, 'Stop tracking');

    answer.answer(envelope(record('a')));
    await settle();

    expect(wrapper.text()).toContain('Confirm: stop tracking');
    expect(wrapper.emitted('removed')).toBeUndefined();
    expect(fieldValue(wrapper, 'notes')).toBe('Notes of b');
  });
});

const digestOf = (id: string, name: string): DigestModel => ({
  id,
  catalog: 'ocharo',
  name,
  enabled: true,
  channel: 'telegram',
  schedule: { days: ['monday'], times: ['09:00'], timeZone: 'Asia/Tashkent' },
  selection: {},
  recipients: [{ role: 'member' }],
  language: 'en',
  itemCap: 20,
  revision: 1,
  createdAtUtc: '2026-11-17T08:00:00Z',
  updatedAtUtc: '2026-11-17T08:00:00Z',
});
const preview = (note: string) => ({
  digestId: 'd',
  asOfUtc: '2026-11-17T08:00:00Z',
  matched: 0,
  items: [],
  texts: [],
  recipients: [],
  notes: [note],
});
const sentRun = {
  id: 'r1',
  digestId: 'd1',
  occurrenceAtUtc: '2026-11-17T08:00:00Z',
  trigger: 'manual',
  status: 'completed',
  matched: 1,
  selected: 1,
  startedAtUtc: '2026-11-17T08:00:00Z',
};

const dialog = () => document.body.querySelector('[role="alertdialog"]');
const dialogOpens = () =>
  vi.waitFor(() => expect(dialog()?.closest('[data-state]')?.getAttribute('data-state')).toBe('open'));
const dialogCloses = () => vi.waitFor(() => expect(dialog()).toBeNull());

describe('a digest editor whose digest changes', () => {
  /** Serves digests `d1` and `d2`; every other request answers what `other` gives. */
  const editor = (other: Respond) =>
    render(
      DigestEditor,
      (request) => {
        const path = request.url.pathname;
        if (path.endsWith('/workflow')) return envelope(workflow);
        const id = /\/digests\/(d\d)$/.exec(path)?.[1];
        if (id && request.method === 'GET') return envelope(digestOf(id, `Name of ${id}`));
        return other(request);
      },
      { catalog: 'ocharo', digestId: 'd1' },
    );

  it.each([
    ['succeeds', () => envelope(digestOf('d1', 'Name of d1'))],
    ['fails', unavailable],
  ])('shows nothing of the older digest’s save that %s late, and saves the newer one as itself', async (_, outcome) => {
    const answer = later();
    let puts = 0;
    const { wrapper, requests } = await editor(() => (++puts === 1 ? answer.response : hang()));
    await wrapper.get('form').trigger('submit');
    await settle();

    await change(wrapper, { digestId: 'd2' });
    answer.answer(outcome());
    await settle();

    expect(fieldValue(wrapper, 'name')).toBe('Name of d2');
    expect(has(wrapper, '[role="alert"]')).toBe(false);
    expect(has(wrapper, 'p[role="status"]')).toBe(false);
    expect(wrapper.emitted('saved')).toBeUndefined();
    await wrapper.get('form').trigger('submit');
    await settle();
    expect(writes(requests).at(-1)!.url.pathname).toMatch(/digests\/d2$/);
  });

  it('shows no preview of the older digest under the newer one', async () => {
    const answer = later();
    const { wrapper } = await editor(() => answer.response);
    await click(wrapper, '[data-test="digest-preview"]');

    await change(wrapper, { digestId: 'd2' });
    answer.answer(envelope(preview('Preview of d1')));
    await settle();

    expect(has(wrapper, '[data-test="digest-preview-result"]')).toBe(false);
  });

  it('keeps the newer digest’s preview when the older one’s answers after it', async () => {
    const answer = later();
    const { wrapper } = await editor((request) =>
      request.url.pathname.includes('/d1/') ? answer.response : envelope(preview('Preview of d2')),
    );
    await click(wrapper, '[data-test="digest-preview"]');
    await change(wrapper, { digestId: 'd2' });
    await click(wrapper, '[data-test="digest-preview"]');

    answer.answer(envelope(preview('Preview of d1')));
    await settle();

    expect(wrapper.get('[data-test="digest-preview-result"]').text()).toContain('Preview of d2');
  });

  it('tells the host of no delete of the older digest, and leaves the newer one’s confirmation', async () => {
    const answer = later();
    const { wrapper } = await editor(() => answer.response);
    await click(wrapper, '[data-test="digest-delete"]');
    await click(wrapper, '[data-test="digest-delete"]');
    await change(wrapper, { digestId: 'd2' });
    await click(wrapper, '[data-test="digest-delete"]');

    answer.answer(envelope(digestOf('d1', 'Name of d1')));
    await settle();

    expect(wrapper.emitted('deleted')).toBeUndefined();
    expect(wrapper.get('[data-test="digest-delete"]').text()).toBe('Delete it and its history');
  });

  it('tells the host of no send of the older digest, and shows no result of it', async () => {
    const answer = later();
    const { wrapper } = await editor(() => answer.response);
    await click(wrapper, '[data-test="digest-send"]');
    await dialogOpens();
    document.body.querySelector<HTMLButtonElement>('[data-test="digest-send-accept"]')!.click();
    await settle();

    await change(wrapper, { digestId: 'd2' });
    answer.answer(envelope(sentRun));
    await settle();

    expect(wrapper.emitted('sent')).toBeUndefined();
    expect(has(wrapper, '[data-test="digest-sent"]')).toBe(false);
  });

  it('closes the open send confirmation with its digest, and sends nothing', async () => {
    const { wrapper, requests } = await editor(hang);
    await click(wrapper, '[data-test="digest-send"]');
    await dialogOpens();

    await change(wrapper, { digestId: 'd2' });

    await dialogCloses();
    expect(writes(requests)).toEqual([]);
  });
});

const joined = (id: string) =>
  eventModel(id, {}, { revision: 4, sources: [sourceModel(`${id}-1`), sourceModel(`${id}-2`)] });

describe('a sources panel whose event changes', () => {
  const panel = (respond: Respond) => render(EventSourcesPanel, respond, { catalog: 'ocharo', event: joined('a') });
  const split = async (wrapper: Wrapper) => {
    await press(wrapper, 'Split source');
    await press(wrapper, 'Confirm split');
  };

  it('drops the split failure of the older event', async () => {
    const { wrapper } = await panel(unavailable);
    await split(wrapper);
    expect(has(wrapper, '[role="alert"]')).toBe(true);

    await change(wrapper, { event: joined('b') });

    expect(has(wrapper, '[role="alert"]')).toBe(false);
  });

  it('keeps the split failure while the same event is read again', async () => {
    const { wrapper } = await panel(unavailable);
    await split(wrapper);

    await change(wrapper, { event: joined('a') });

    expect(has(wrapper, '[role="alert"]')).toBe(true);
  });

  it('tells the host nothing of a split of the older event that answers late', async () => {
    const answer = later();
    const { wrapper } = await panel(() => answer.response);
    await split(wrapper);

    await change(wrapper, { event: joined('b') });
    answer.answer(problemResponse(409, 'Conflict'));
    await settle();

    expect(wrapper.emitted('stale')).toBeUndefined();
    expect(has(wrapper, '[role="alert"]')).toBe(false);
  });
});

const entry = (id: string): ReviewItemModel => ({
  event: eventModel(id, {}, { review: 'candidate' }),
  observations: [],
});
const found = () => envelope({ items: [eventModel('p1')], nextCursor: null });

describe('a review entry', () => {
  const item = (respond: Respond) => render(ReviewItem, respond, { catalog: 'ocharo', item: entry('c1') });
  const searchAgain = async (wrapper: Wrapper) => {
    await wrapper.get('[data-test="merge-panel"] form').trigger('submit');
    await settle();
  };

  it('clears the failure of an older merge search once a search answers', async () => {
    let searches = 0;
    const { wrapper } = await item(() => (++searches === 1 ? unavailable() : found()));
    await press(wrapper, 'Merge into…');
    expect(has(wrapper, '[role="alert"]')).toBe(true);

    await searchAgain(wrapper);

    expect(wrapper.findAll('input[name="merge-target"]')).toHaveLength(1);
    expect(has(wrapper, '[role="alert"]')).toBe(false);
  });

  it('keeps the failure of a decision through a good merge search', async () => {
    const { wrapper } = await item((request) => (request.method === 'GET' ? found() : unavailable()));
    await press(wrapper, 'Accept');

    await press(wrapper, 'Merge into…');

    expect(has(wrapper, '[role="alert"]')).toBe(true);
  });

  it('carries no failure, open panel or found target of the older entry to the newer one', async () => {
    const { wrapper } = await item((request) => (request.method === 'GET' ? found() : unavailable()));
    await press(wrapper, 'Accept');
    await press(wrapper, 'Merge into…');

    await change(wrapper, { item: entry('c2') });

    expect(has(wrapper, '[role="alert"]')).toBe(false);
    expect(has(wrapper, '[data-test="merge-panel"]')).toBe(false);
    await press(wrapper, 'Merge into…');
    expect(wrapper.findAll('input[name="merge-target"]:checked')).toHaveLength(0);
  });

  it('tells the queue nothing of a decision on the older entry that answers late', async () => {
    const answer = later();
    const { wrapper } = await item(() => answer.response);
    await press(wrapper, 'Accept');

    await change(wrapper, { item: entry('c2') });
    answer.answer(envelope(eventModel('c1')));
    await settle();

    expect(wrapper.emitted('resolved')).toBeUndefined();
  });
});

const bundle = { format: 'wod.events-import.v1', source: 'afisha-v1', rows: [{ legacyId: 'a' }] };
const report = { dryRun: true, source: 'afisha-v1', created: 3, updated: 0, unchanged: 0, failed: 0, map: [] };

describe('an import panel whose catalog changes', () => {
  async function dryRun(respond: Respond) {
    const rendered = await render(ImportPanel, respond, { catalog: 'ocharo' });
    const input = rendered.wrapper.get('input[type="file"]');
    const file = new File([JSON.stringify(bundle)], 'bundle.json', { type: 'application/json' });
    Object.defineProperty(input.element, 'files', { value: [file], configurable: true });
    await input.trigger('change');
    await settle();
    await click(rendered.wrapper, '[data-test="import-dry-run"]');
    return rendered;
  }
  const counted = '[data-test="import-count-created"]';
  const canImport = (wrapper: Wrapper) => wrapper.get('[data-test="import-run"]').attributes('disabled') === undefined;

  it('drops the report and disables Import, keeping the chosen file', async () => {
    const { wrapper } = await dryRun(() => envelope(report));
    expect(has(wrapper, counted)).toBe(true);

    await change(wrapper, { catalog: 'other' });

    expect(has(wrapper, counted)).toBe(false);
    expect(canImport(wrapper)).toBe(false);
    expect(has(wrapper, '[data-test="import-bundle"]')).toBe(true);
  });

  it('drops the failure of the older catalog', async () => {
    const { wrapper } = await dryRun(unavailable);

    await change(wrapper, { catalog: 'other' });

    expect(has(wrapper, '[role="alert"]')).toBe(false);
  });

  it('drops a dry run of the older catalog that answers late', async () => {
    const answer = later();
    const { wrapper } = await dryRun(() => answer.response);

    await change(wrapper, { catalog: 'other' });
    answer.answer(envelope(report));
    await settle();

    expect(has(wrapper, counted)).toBe(false);
    expect(canImport(wrapper)).toBe(false);
  });
});

const listed = () => envelope({ items: [eventModel('a', {}, { review: 'candidate' })], nextCursor: null });

describe('a catalog table and its archive failure', () => {
  const table = (write: Respond) =>
    render(CatalogEventsTable, (request) => (request.method === 'GET' ? listed() : write(request)), {
      catalog: 'ocharo',
    });
  const archive = async (wrapper: Wrapper) => {
    await press(wrapper, 'Archive');
    await press(wrapper, 'Confirm archive');
  };

  it('drops it with the catalog', async () => {
    const { wrapper } = await table(unavailable);
    await archive(wrapper);
    expect(has(wrapper, '[role="alert"]')).toBe(true);

    await change(wrapper, { catalog: 'other' });

    expect(has(wrapper, '[role="alert"]')).toBe(false);
  });

  it('drops it once another list is read', async () => {
    const { wrapper } = await table(unavailable);
    await archive(wrapper);

    const trigger = wrapper.get('[data-test="events-review"]');
    await openPicker(trigger.element);
    await pickOption(trigger.element, 'Awaiting review');
    await settle();

    expect(has(wrapper, '[role="alert"]')).toBe(false);
  });

  it('keeps a conflict’s failure through the reload it asks for', async () => {
    const { wrapper, requests } = await table(() => problemResponse(409, 'Conflict'));

    await archive(wrapper);

    expect(requests.filter((request) => request.method === 'GET')).toHaveLength(2);
    expect(has(wrapper, '[role="alert"]')).toBe(true);
  });

  it('shows and tells nothing of an archive in the older catalog that answers late', async () => {
    const answer = later();
    const { wrapper } = await table(() => answer.response);
    await archive(wrapper);

    await change(wrapper, { catalog: 'other' });
    answer.answer(unavailable());
    await settle();

    expect(has(wrapper, '[role="alert"]')).toBe(false);
    expect(wrapper.emitted('archived')).toBeUndefined();
  });
});

describe('the older catalog’s list or event', () => {
  const inFirst =
    (answer: Respond): Respond =>
    (request) =>
      request.url.pathname.includes('/catalogs/c2/') ? hang() : answer(request);

  it('is not listed by the digests panel while the newer one loads', async () => {
    const { wrapper } = await render(
      DigestsPanel,
      inFirst((request) => {
        const path = request.url.pathname;
        if (path.endsWith('/workflow')) return envelope(workflow);
        if (path.endsWith('/runs')) return envelope({ items: [], nextCursor: null });
        if (path.endsWith('/digests')) return envelope([digestOf('d1', 'First'), digestOf('d2', 'Second')]);
        return envelope(digestOf('d1', 'First'));
      }),
      { catalog: 'c1' },
    );
    expect(wrapper.findAll('[data-test="digest-item"]')).toHaveLength(2);

    await change(wrapper, { catalog: 'c2' });

    expect(wrapper.findAll('[data-test="digest-item"]')).toHaveLength(0);
    expect(skeletons(wrapper)).toBeGreaterThan(0);
  });

  const summary = () =>
    envelope({
      byStage: {},
      upcomingDeadlines: [
        {
          eventId: 'e1',
          title: { und: 'C1 deadline' },
          stage: 'going',
          deadline: { kind: 'application', at: { value: '2027-01-05', precision: 'day', certainty: 'announced' } },
        },
      ],
    });

  it('is not listed by the deadlines while the newer one loads', async () => {
    const { wrapper } = await render(EventsDeadlines, inFirst(summary), { catalog: 'c1' });
    expect(wrapper.findAll('[data-test="deadline"]')).toHaveLength(1);

    await change(wrapper, { catalog: 'c2' });

    expect(wrapper.findAll('[data-test="deadline"]')).toHaveLength(0);
    expect(skeletons(wrapper)).toBeGreaterThan(0);
  });

  it('stays listed by the deadlines while the same catalog is read again', async () => {
    let reads = 0;
    const { wrapper } = await render(EventsDeadlines, () => (++reads === 1 ? summary() : hang()), { catalog: 'c1' });

    void (wrapper.vm as unknown as { reload: () => Promise<unknown> }).reload();
    await settle();

    expect(wrapper.findAll('[data-test="deadline"]')).toHaveLength(1);
    expect(skeletons(wrapper)).toBe(0);
  });

  it('is not shown by the event detail while the newer one loads', async () => {
    const { wrapper } = await render(
      EventDetail,
      inFirst(() => envelope(eventModel('a'))),
      { catalog: 'c1', eventId: 'a' },
    );
    expect(wrapper.get('h2#event-detail-title').text()).toBe('Event a');

    await change(wrapper, { catalog: 'c2' });

    expect(has(wrapper, 'h2#event-detail-title')).toBe(false);
    expect(skeletons(wrapper)).toBeGreaterThan(0);
    expect(wrapper.emitted('title-change')!.at(-1)).toEqual([null]);
  });

  it('leaves a save already sent to reach the service when its event leaves the detail', async () => {
    const { wrapper, requests } = await render(EventDetail, tracked(hang), {
      catalog: 'ocharo',
      eventId: 'a',
      showTracking: true,
    });
    await wrapper.get('form').trigger('submit');
    await settle();

    await change(wrapper, { eventId: 'b' });

    expect(writes(requests).map((request) => request.signal?.aborted ?? false)).toEqual([false]);
  });

  it('takes its tracking draft out of the event detail, which says it is gone', async () => {
    const { wrapper } = await render(EventDetail, tracked(hang), {
      catalog: 'ocharo',
      eventId: 'a',
      showTracking: true,
    });
    await wrapper.get('textarea[name="notes"]').setValue('A draft for a');

    await change(wrapper, { eventId: 'b' });

    expect(has(wrapper, 'form')).toBe(false);
    expect(wrapper.emitted('dirty')).toEqual([[true], [false]]);
  });
});

const status = (name: string): IntakeStatusModel => ({
  candidates: 0,
  pendingChanges: 0,
  sources: [{ name, enabled: true, catalog: 'ocharo', subscriptionId: 's' }],
});

describe('an intake panel whose client changes', () => {
  it.each([
    ['a status', () => envelope(status('source-of-a'))],
    ['a failure', unavailable],
  ])('drops a poll of the older client that answers late with %s', async (_, outcome) => {
    const answer = later();
    const { wrapper } = await render(
      IntakeStatusPanel,
      (request) => (request.method === 'GET' ? envelope(status('source-of-a')) : answer.response),
      {},
    );
    await press(wrapper, 'Poll now');

    await change(wrapper, { client: fakeService(() => envelope(status('source-of-b'))).client });
    answer.answer(outcome());
    await settle();

    expect(wrapper.findAll('[data-test="intake-source"] h3').map((name) => name.text())).toEqual(['source-of-b']);
    expect(has(wrapper, '[role="alert"]')).toBe(false);
  });
});
