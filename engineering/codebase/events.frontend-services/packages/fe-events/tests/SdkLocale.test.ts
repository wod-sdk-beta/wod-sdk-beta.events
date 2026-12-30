import { flushPromises, mount } from '@vue/test-utils';
import type { Component } from 'vue';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CatalogEventsTable, DigestsPanel } from '../src/admin';
import type { DigestModel, TrackingModel, WorkflowModel } from '../src/contracts';
import { TrackingForm, type EventsLocale } from '../src/kit';
import { envelope, eventModel, fakeService } from './Fixtures';

const wrappers: Array<ReturnType<typeof mount>> = [];
afterEach(() => {
  for (const wrapper of wrappers.splice(0)) wrapper.unmount();
});

const workflow: WorkflowModel = {
  stages: [{ key: 'candidate' }],
  defaultStage: 'candidate',
  revision: 1,
  fields: { type: 'object', properties: { cost: { type: 'number', title: 'Cost' } } },
};
const tracking: TrackingModel = {
  id: 't1',
  eventId: 'e1',
  stage: 'candidate',
  priority: 'normal',
  revision: 1,
  createdAtUtc: '2026-11-01T10:00:00Z',
  updatedAtUtc: '2026-11-01T10:00:00Z',
};
const digest: DigestModel = {
  id: 'd1',
  catalog: 'ocharo',
  name: 'Ocharo weekly',
  enabled: true,
  channel: 'telegram',
  schedule: { days: ['monday'], times: ['09:00'], timeZone: 'Asia/Tashkent' },
  selection: {},
  language: 'uz-Latn',
  itemCap: 20,
  recipients: [{ subject: '0193f3a4-0000-7000-8000-00000000000a' }],
  revision: 1,
  createdAtUtc: '2026-11-17T08:00:00Z',
  updatedAtUtc: '2026-11-17T08:00:00Z',
};

const service = () =>
  fakeService((request) => {
    const path = request.url.pathname;
    if (path.endsWith('/workflow')) return envelope(workflow);
    if (path.endsWith('/history')) return envelope([]);
    if (path.endsWith('/tracking/e1')) return envelope({ event: eventModel('e1'), tracking });
    if (path.endsWith('/digests/d1')) return envelope(digest);
    if (path.endsWith('/digests')) return envelope([digest]);
    return envelope({ items: [], nextCursor: null });
  });

async function render(component: Component, props: Record<string, unknown>) {
  const wrapper = mount(component, { props: { client: service().client, catalog: 'ocharo', ...props } as never });
  wrappers.push(wrapper);
  await flushPromises();
  await vi.dynamicImportSettled();
  await flushPromises();
  return wrapper;
}

/** The accessible names of the buttons the sdk's own components draw. */
const names = (wrapper: ReturnType<typeof mount>) =>
  wrapper.findAll('button').map((button) => button.attributes('aria-label') ?? button.text());

describe('the sdk components under `locale`', () => {
  it('steps a number in Uzbek', async () => {
    const wrapper = await render(TrackingForm, { eventId: 'e1', locale: 'uz' });

    expect(names(wrapper)).toEqual(expect.arrayContaining(['Kamaytirish', "Ko'paytirish"]));
    expect(names(wrapper)).not.toContain('Increment');
  });

  it('clears a search in Uzbek', async () => {
    const wrapper = await render(CatalogEventsTable, { locale: 'uz' });

    await wrapper.get('input[name="search"]').setValue('yarmarka');

    expect(names(wrapper)).toContain('Qidiruvni tozalash');
    expect(names(wrapper)).not.toContain('Clear search');
  });

  it('refreshes and steps in Uzbek across the digests panel', async () => {
    const wrapper = await render(DigestsPanel, { locale: 'uz' });

    expect(names(wrapper).filter((name) => name === 'Yangilash')).toHaveLength(2);
    expect(names(wrapper)).toContain("Ko'paytirish");
    expect(names(wrapper)).not.toContain('Refresh');
  });

  it('follows a change of the language, and stays in English without one', async () => {
    const wrapper = await render(CatalogEventsTable, {});
    await wrapper.get('input[name="search"]').setValue('fair');
    expect(names(wrapper)).toContain('Clear search');

    await wrapper.setProps({ locale: 'ru' satisfies EventsLocale } as never);
    await vi.dynamicImportSettled();
    await flushPromises();

    expect(names(wrapper)).not.toContain('Clear search');
  });
});
