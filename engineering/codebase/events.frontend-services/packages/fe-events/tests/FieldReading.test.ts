import { flushPromises, mount, type DOMWrapper } from '@vue/test-utils';
import type { FakeRequest } from '@wod-sdk-beta/fe/testing';
import type { Component } from 'vue';
import { afterEach, describe, expect, it } from 'vitest';
import { CatalogEventsTable, DigestEditor, ReviewQueue } from '../src/admin';
import type { DigestModel, TrackingModel, WorkflowModel } from '../src/contracts';
import { EventProposalForm, TrackingForm } from '../src/kit';
import { envelope, eventModel, fakeService } from './Fixtures';

const wrappers: Array<ReturnType<typeof mount>> = [];
afterEach(() => {
  for (const wrapper of wrappers.splice(0)) wrapper.unmount();
  document.body.innerHTML = '';
});

async function render(component: Component, props: Record<string, unknown>) {
  const wrapper = mount(component, { props: props as never, attachTo: document.body });
  wrappers.push(wrapper);
  await flushPromises();
  await flushPromises();
  return wrapper;
}

type Field = Omit<DOMWrapper<Element>, 'exists'>;

/** Types `value` into a field and leaves it, as a reader does. */
async function enter(field: Field, value: string) {
  (field.element as HTMLInputElement).focus();
  await field.setValue(value);
  await field.trigger('blur');
}

/** Leaves a date as the browser does after 31 February: no value, and `badInput`; happy-dom models neither. */
async function enterNoDate(field: Field) {
  const input = field.element as HTMLInputElement;
  input.focus();
  Object.defineProperty(input, 'validity', {
    configurable: true,
    get: () => ({ badInput: true, customError: false, valid: false }),
  });
  input.value = '';
  await field.trigger('input');
  await field.trigger('blur');
}

const written = (requests: ReadonlyArray<FakeRequest>) => requests.filter((request) => request.method !== 'GET');
const submit = async (wrapper: ReturnType<typeof mount>) => {
  await wrapper.get('form').trigger('submit');
  await flushPromises();
};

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
  itemCap: 25,
  revision: 1,
  createdAtUtc: '2026-11-17T08:00:00Z',
  updatedAtUtc: '2026-11-17T08:00:00Z',
};

const workflow: WorkflowModel = {
  stages: [{ key: 'candidate' }],
  defaultStage: 'candidate',
  revision: 1,
  fields: {
    type: 'object',
    properties: { cost: { type: 'number', title: 'Cost' }, paid: { type: 'boolean', title: 'Paid' } },
  },
};
const tracked: TrackingModel = {
  id: 't1',
  eventId: 'e1',
  stage: 'candidate',
  priority: 'normal',
  fields: { cost: 12, paid: true },
  revision: 3,
  createdAtUtc: '2026-11-01T10:00:00Z',
  updatedAtUtc: '2026-11-02T10:00:00Z',
};

async function proposal() {
  const service = fakeService((request) =>
    request.method === 'POST' ? envelope(eventModel('p1', {}, { review: 'candidate' })) : envelope(null),
  );
  const wrapper = await render(EventProposalForm, { client: service.client, catalog: 'ocharo', hasDeadline: true });
  await enter(wrapper.get('input[name="title"]'), 'Fair');
  const deadline = wrapper.get('input[name="applicationDeadline"]');
  await enter(deadline, '2026-09-15');
  return { ...service, wrapper, deadline };
}

const deadlinesSent = (requests: ReadonlyArray<FakeRequest>) =>
  (written(requests)[0]!.body as { facts: { deadlines?: Array<{ at: { value: string } }> } }).facts.deadlines;

describe('the proposal form’s deadline', () => {
  it('sends the day typed', async () => {
    const { wrapper, requests } = await proposal();

    await submit(wrapper);

    expect(deadlinesSent(requests)!.map((deadline) => deadline.at.value)).toEqual(['2026-09-15']);
  });

  it('sends nothing while 31 February stands over the day held', async () => {
    const { wrapper, requests, deadline } = await proposal();

    await enterNoDate(deadline);
    await submit(wrapper);

    expect(written(requests)).toHaveLength(0);
  });

  it('sends no deadline once it is cleared by keyboard', async () => {
    const { wrapper, requests, deadline } = await proposal();
    const input = deadline.element as HTMLInputElement;

    // The first segment cleared leaves a date half typed; the last one leaves it empty, and the browser says no more.
    await enterNoDate(deadline);
    Reflect.deleteProperty(input, 'validity');
    input.focus();
    await deadline.trigger('keyup', { key: 'Backspace' });
    await deadline.trigger('blur');
    await submit(wrapper);

    expect(deadlinesSent(requests)).toBeUndefined();
  });
});

describe('the digest’s number fields', () => {
  async function editor() {
    const service = fakeService((request) => {
      if (request.url.pathname.endsWith('/workflow')) return envelope(workflow);
      return request.method === 'PUT' ? envelope(digest) : envelope(digest);
    });
    const wrapper = await render(DigestEditor, { client: service.client, catalog: 'ocharo', digestId: 'd1' });
    return { ...service, wrapper };
  }

  it.each(['startingWithinDays', 'deadlineWithinDays', 'itemCap'])(
    '%s sends nothing while `5e` stands over the number held',
    async (name) => {
      const { wrapper, requests } = await editor();

      await enter(wrapper.get(`input[name="${name}"]`), '5e');
      await submit(wrapper);

      expect(written(requests)).toHaveLength(0);
    },
  );

  it('sends a cleared one empty, the item cap at its default', async () => {
    const { wrapper, requests } = await editor();

    for (const name of ['startingWithinDays', 'deadlineWithinDays', 'itemCap'])
      await enter(wrapper.get(`input[name="${name}"]`), '');
    await submit(wrapper);

    const body = written(requests)[0]!.body as DigestModel;
    expect(body.selection).toMatchObject({ startingWithinDays: null, deadlineWithinDays: null });
    expect(body.itemCap).toBe(20);
  });
});

describe('the tracking’s own fields', () => {
  async function form() {
    const service = fakeService((request) => {
      const path = request.url.pathname;
      if (path.endsWith('/workflow')) return envelope(workflow);
      if (path.endsWith('/history')) return envelope([]);
      if (request.method === 'PUT') return envelope(tracked);
      return envelope({ event: eventModel('e1'), tracking: tracked });
    });
    const wrapper = await render(TrackingForm, { client: service.client, catalog: 'ocharo', eventId: 'e1' });
    return { ...service, wrapper };
  }
  const sent = (requests: ReadonlyArray<FakeRequest>) =>
    (written(requests)[0]!.body as { fields: Record<string, unknown> }).fields;

  it('sends nothing while `5e` stands over the number held', async () => {
    const { wrapper, requests } = await form();

    await enter(wrapper.get('input[name="field-cost"]'), '5e');
    await submit(wrapper);

    expect(written(requests)).toHaveLength(0);
  });

  it('sends a new number and an unticked box as they stand, and leaves a cleared number out', async () => {
    const { wrapper, requests } = await form();
    await enter(wrapper.get('input[name="field-cost"]'), '40');
    await wrapper.get('input[name="field-paid"]').setValue(false);
    await submit(wrapper);
    expect(sent(requests)).toEqual({ cost: 40, paid: false });

    const cleared = await form();
    await enter(cleared.wrapper.get('input[name="field-cost"]'), '');
    await submit(cleared.wrapper);
    expect(sent(cleared.requests)).toEqual({ paid: true });
  });
});

describe('the merge search and its radios', () => {
  it('searches the published events and merges into the one picked', async () => {
    const candidate = eventModel('c1', {}, { review: 'candidate', revision: 2 });
    const targets = [eventModel('p1', {}, { revision: 4 }), eventModel('p2', {}, { revision: 7 })];
    const service = fakeService((request) => {
      const path = request.url.pathname;
      if (path.endsWith('/review'))
        return envelope({ items: [{ event: candidate, observations: [] }], nextCursor: null });
      if (path.endsWith('/merge')) return envelope(targets[1]);
      return envelope({ items: targets, nextCursor: null });
    });
    const wrapper = await render(ReviewQueue, { client: service.client, catalog: 'ocharo' });
    const press = async (text: string) => {
      await wrapper
        .findAll('button')
        .find((button) => button.text() === text)!
        .trigger('click');
      await flushPromises();
    };

    await press('Merge into…');
    await wrapper.get('input[name="merge-search"]').setValue('week');
    await wrapper.get('[data-test="merge-panel"] form').trigger('submit');
    await flushPromises();
    await wrapper.findAll('input[name="merge-target"]')[1]!.setValue(true);
    await press('Merge');

    const searches = service.requests.filter((request) => request.url.pathname.endsWith('/events'));
    expect(searches.at(-1)!.url.searchParams.get('text')).toBe('week');
    expect(written(service.requests)[0]!.body).toEqual({ intoId: 'p2', expectedRevision: 2, intoExpectedRevision: 7 });
  });
});

describe('the catalog search', () => {
  it('asks for the text typed, and for none once it is cleared', async () => {
    const service = fakeService(() => envelope({ items: [], nextCursor: null }));
    const wrapper = await render(CatalogEventsTable, { client: service.client, catalog: 'ocharo' });
    const settle = async () => {
      await new Promise((resolve) => setTimeout(resolve, 300));
      await flushPromises();
    };

    await wrapper.get('input[name="search"]').setValue('fair');
    await settle();
    expect(service.requests.at(-1)!.url.searchParams.get('text')).toBe('fair');

    await wrapper.get('button[aria-label="Clear search"]').trigger('click');
    await settle();
    expect(service.requests.at(-1)!.url.searchParams.has('text')).toBe(false);
    expect((wrapper.get('input[name="search"]').element as HTMLInputElement).value).toBe('');
  });
});
