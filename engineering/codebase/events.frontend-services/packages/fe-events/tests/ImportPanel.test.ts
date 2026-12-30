import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import { ImportPanel } from '../src/admin';
import { envelope, fakeService } from './Fixtures';

const wrappers: Array<ReturnType<typeof mount>> = [];
afterEach(() => {
  for (const wrapper of wrappers.splice(0)) wrapper.unmount();
});

const bundle = { format: 'wod.events-import.v1', source: 'afisha-v1', rows: [{ legacyId: 'a' }, { legacyId: 'b' }] };
const report = {
  dryRun: true,
  source: 'afisha-v1',
  created: 1,
  updated: 0,
  unchanged: 0,
  failed: 1,
  map: [
    { legacyId: 'a', eventId: 'e-1', outcome: 'created', error: null },
    { legacyId: 'b', eventId: '', outcome: 'failed', error: 'bad dates' },
  ],
};

async function render(responder: Parameters<typeof fakeService>[0] = () => envelope(report)) {
  const service = fakeService(responder);
  const wrapper = mount(ImportPanel, { props: { client: service.client, catalog: 'ocharo' } });
  wrappers.push(wrapper);
  return { ...service, wrapper };
}

async function pick(wrapper: ReturnType<typeof mount>, content: unknown) {
  const input = wrapper.get('[data-test="import-file"]');
  const file = new File([typeof content === 'string' ? content : JSON.stringify(content)], 'bundle.json', {
    type: 'application/json',
  });
  Object.defineProperty(input.element, 'files', { value: [file], configurable: true });
  await input.trigger('change');
  await flushPromises();
}

describe('import panel', () => {
  it('refuses a file with the wrong format', async () => {
    const { wrapper } = await render();
    await pick(wrapper, { ...bundle, format: 'other.v1' });

    expect(wrapper.get('[data-test="import-file-error"]').text()).toContain('wod.events-import.v1');
    expect(wrapper.find('[data-test="import-bundle"]').exists()).toBe(false);
    await pick(wrapper, '{not json');
    expect(wrapper.get('[data-test="import-file-error"]').text()).toContain('not valid JSON');
  });

  it('renders the dry-run counts with the failed row first', async () => {
    const { wrapper, requests } = await render();
    await pick(wrapper, bundle);
    expect(wrapper.get('[data-test="import-bundle"]').text()).toContain('afisha-v1');
    await wrapper.get('[data-test="import-dry-run"]').trigger('click');
    await flushPromises();

    const url = requests[0]!.url;
    expect(url.pathname).toBe('/api/events/v1/catalogs/ocharo/imports');
    expect(url.searchParams.get('dryRun')).toBe('true');
    expect(wrapper.get('[data-test="import-count-created"]').text()).toBe('1');
    expect(wrapper.get('[data-test="import-count-failed"]').text()).toBe('1');
    const rows = wrapper.findAll('[data-test="import-row"]');
    expect(rows[0]!.text()).toContain('bad dates');
    expect(rows[1]!.text()).toContain('created');
    expect(wrapper.get('[data-test="import-run"]').attributes('disabled')).toBeUndefined();
  });

  it('takes a dropped bundle, and describes the button by its name', async () => {
    const { wrapper } = await render();
    const root = wrapper.get('[data-test="import-file"]').element.parentElement!;
    const file = new File([JSON.stringify(bundle)], 'bundle.json', { type: 'application/json' });
    const drop = new Event('drop', { bubbles: true, cancelable: true });
    const items = [{ kind: 'file', type: file.type }];
    Object.defineProperty(drop, 'dataTransfer', { value: { items, files: [file] } });

    root.dispatchEvent(drop);
    await flushPromises();

    expect(drop.defaultPrevented).toBe(true);
    expect(wrapper.get('[data-test="import-bundle"]').text()).toContain('afisha-v1');
    const described = wrapper.get('button[aria-describedby]').attributes('aria-describedby')!;
    expect(wrapper.get(`[id="${described.split(' ')[0]}"]`).text()).toBe('bundle.json');
  });

  it('keeps Import disabled before a dry run', async () => {
    const { wrapper } = await render();
    expect(wrapper.get('[data-test="import-run"]').attributes('disabled')).toBeDefined();
    await pick(wrapper, bundle);
    expect(wrapper.get('[data-test="import-run"]').attributes('disabled')).toBeDefined();
  });
});
