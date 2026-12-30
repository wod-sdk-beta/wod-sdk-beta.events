import { flushPromises, mount } from '@vue/test-utils';
import { problemResponse, type FakeRequest } from '@wod-sdk-beta/fe/testing';
import { SkeletonState } from '@wod-sdk-beta/fe/presentation/feedback';
import { afterEach, describe, expect, it } from 'vitest';
import type { TrackingModel, WorkflowModel } from '../src/contracts';
import { TrackingForm } from '../src/kit';
import { envelope, eventModel, fakeService } from './Fixtures';

const wrappers: Array<ReturnType<typeof mount>> = [];
afterEach(() => {
  for (const wrapper of wrappers.splice(0)) wrapper.unmount();
  document.body.innerHTML = '';
});

const workflow: WorkflowModel = {
  stages: [{ key: 'candidate' }, { key: 'going' }],
  defaultStage: 'candidate',
  revision: 1,
};
const tracking = (eventId: string, extra: Partial<TrackingModel> = {}): TrackingModel => ({
  id: `t-${eventId}`,
  eventId,
  stage: 'going',
  priority: 'normal',
  notes: `Notes of ${eventId}`,
  revision: 3,
  createdAtUtc: '2026-11-01T10:00:00Z',
  updatedAtUtc: '2026-11-02T10:00:00Z',
  ...extra,
});
const history = [{ atUtc: '2026-11-01T10:00:00Z', fromStage: null, toStage: 'going' }];
const hang = () => new Promise<Response>(() => {});
const unavailable = () => problemResponse(503, 'Unavailable');

/** The event whose tracking or history a request is about. */
const about = (request: FakeRequest) => /\/tracking\/([^/]+)/.exec(request.url.pathname)?.[1] ?? '';

async function render(responder: Parameters<typeof fakeService>[0], eventId = 'a') {
  const service = fakeService(responder);
  const wrapper = mount(TrackingForm, {
    props: { client: service.client, catalog: 'ocharo', eventId },
    attachTo: document.body,
  });
  wrappers.push(wrapper);
  await flushPromises();
  await flushPromises();
  return { ...service, wrapper };
}

const listed = (wrapper: ReturnType<typeof mount>) => wrapper.findAll('ol li').length;
const press = async (wrapper: ReturnType<typeof mount>, text: string) => {
  await wrapper
    .findAll('button')
    .find((button) => button.text() === text)!
    .trigger('click');
  await flushPromises();
};

describe('the history of the event shown', () => {
  it.each([
    ['fails', unavailable],
    ['is slow', hang],
  ])('lists no other event’s history when the read after a save %s', async (_, after) => {
    const { wrapper } = await render((request) => {
      const path = request.url.pathname;
      if (path.endsWith('/workflow')) return envelope(workflow);
      if (path.endsWith('/history')) return about(request) === 'a' ? envelope(history) : after();
      if (request.method === 'PUT') return envelope(tracking('b'));
      return envelope({ event: eventModel(about(request)), tracking: about(request) === 'a' ? tracking('a') : null });
    });
    expect(listed(wrapper)).toBe(1);

    await wrapper.setProps({ eventId: 'b' });
    await flushPromises();
    await wrapper.get('form').trigger('submit');
    await flushPromises();

    expect(wrapper.text()).toContain('Stop tracking');
    expect(listed(wrapper)).toBe(0);
  });

  it('lists no removed history when the read after saving the event again fails', async () => {
    let reads = 0;
    const { wrapper } = await render((request) => {
      const path = request.url.pathname;
      if (path.endsWith('/workflow')) return envelope(workflow);
      if (path.endsWith('/history')) return ++reads === 1 ? envelope(history) : unavailable();
      if (request.method === 'PUT') return envelope(tracking('a', { revision: 1 }));
      if (request.method === 'DELETE') return envelope(tracking('a'));
      return envelope({ event: eventModel('a'), tracking: tracking('a') });
    });
    expect(listed(wrapper)).toBe(1);

    await press(wrapper, 'Stop tracking');
    await press(wrapper, 'Confirm: stop tracking');
    await wrapper.get('form').trigger('submit');
    await flushPromises();

    expect(listed(wrapper)).toBe(0);
  });

  it('drops the answer of a save that comes after another event took the form', async () => {
    let answer!: (response: Response) => void;
    const { wrapper } = await render((request) => {
      const path = request.url.pathname;
      if (path.endsWith('/workflow')) return envelope(workflow);
      if (path.endsWith('/history')) return envelope([]);
      if (request.method === 'PUT') return new Promise<Response>((resolve) => (answer = resolve));
      return envelope({ event: eventModel(about(request)), tracking: tracking(about(request)) });
    });

    await wrapper.get('form').trigger('submit');
    await flushPromises();
    await wrapper.setProps({ eventId: 'b' });
    await flushPromises();
    answer(envelope(tracking('a', { notes: 'Notes of a', revision: 4 })));
    await flushPromises();

    expect((wrapper.get('textarea[name="notes"]').element as HTMLTextAreaElement).value).toBe('Notes of b');
    expect(wrapper.emitted('saved')).toBeUndefined();
    expect(wrapper.find('p[role="status"]').exists()).toBe(false);
  });
});

describe('a tracking read that failed', () => {
  it('drops the draft with the form, so the retry never calls it dirty again', async () => {
    let reads = 0;
    const { wrapper } = await render((request) => {
      const path = request.url.pathname;
      if (path.endsWith('/workflow')) return envelope(workflow);
      if (path.endsWith('/history')) return envelope([]);
      if (request.method === 'PUT') return problemResponse(409, 'Conflict');
      return ++reads === 2 ? unavailable() : envelope({ event: eventModel('a'), tracking: tracking('a') });
    });
    await wrapper.get('textarea[name="notes"]').setValue('A draft');
    await wrapper.get('form').trigger('submit');
    await flushPromises();

    await wrapper.get('[data-test="tracking-conflict"] button').trigger('click');
    await flushPromises();
    await press(wrapper, 'Reload');
    await flushPromises();

    expect(wrapper.emitted('dirty')).toEqual([[true], [false]]);
    expect((wrapper.get('textarea[name="notes"]').element as HTMLTextAreaElement).value).toBe('Notes of a');
  });

  it('keeps the alert and the focused Reload, with no skeleton, until the retry answers', async () => {
    let reads = 0;
    const { wrapper } = await render((request) => {
      const path = request.url.pathname;
      if (path.endsWith('/workflow')) return envelope(workflow);
      return ++reads === 1 ? unavailable() : hang();
    });
    const button = wrapper.get('[role="alert"] button');
    (button.element as HTMLElement).focus();

    await button.trigger('click');
    await flushPromises();

    expect(reads).toBe(2);
    expect(wrapper.find('[role="alert"]').exists()).toBe(true);
    expect(wrapper.findAllComponents(SkeletonState)).toHaveLength(0);
    expect(document.activeElement).toBe(button.element);
  });
});
