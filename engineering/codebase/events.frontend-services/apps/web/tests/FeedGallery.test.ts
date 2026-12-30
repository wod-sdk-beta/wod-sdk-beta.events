import { mount } from '@vue/test-utils';
import { stubIntersectionObserver } from '@wod-sdk-beta/fe/testing';
import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import FeedGallery from '../src/presentation/gallery/FeedGallery.vue';

const wrappers: Array<ReturnType<typeof mount>> = [];
afterEach(() => {
  for (const wrapper of wrappers.splice(0)) wrapper.unmount();
  document.body.innerHTML = '';
});

/** Retries the assertions until they hold: the fake service answers on a timer and each write is several hops. */
const until = (assertions: () => void) => vi.waitFor(assertions, { timeout: 5000, interval: 10 });

describe('events feed page', () => {
  it('renders the feed in tracking mode over the fake service, scrolls to the next page and expands both pills', async () => {
    const view = stubIntersectionObserver();
    onTestFinished(view.restore);
    const wrapper = mount(FeedGallery, { props: { latencyMs: 0 } });
    wrappers.push(wrapper);

    await until(() => {
      expect(wrapper.findAll('[data-test="event-media-card"]')).toHaveLength(12);
      expect(wrapper.get('[data-test="feed-match"]').text()).toMatch(/^(\d+) of \1$/);
      expect(wrapper.get('[data-test="feed-filters"] summary').text()).toBe('Filters');
      expect(wrapper.findAll('[data-test="event-group"] > h3').length).toBeGreaterThanOrEqual(2);
      expect(wrapper.findAll('[data-test="event-stage-menu"]').length).toBeGreaterThan(0);
      expect(wrapper.findAll('[data-test="attention-pills"] button').map((button) => button.text())).toEqual([
        '4 deadlines in 14 days',
        '2 past to close',
      ]);
      expect(view.watching()).toBe(1);
    });

    view.fire();
    await until(() => expect(wrapper.findAll('[data-test="event-media-card"]')).toHaveLength(24));

    await wrapper.get('[data-pill="past"]').trigger('click');
    expect(wrapper.findAll('[data-test="past-strip"] li')).toHaveLength(2);
    await wrapper.get('[data-test="past-strip"] button').trigger('click');
    expect(wrapper.find('[data-test="past-strip"]').exists()).toBe(false);

    await wrapper.get('[data-pill="deadlines"]').trigger('click');
    await until(() => expect(wrapper.findAll('[data-test="deadline"]').length).toBeGreaterThan(0));
  });

  it('moves a card to a stage through its menu and counts again', async () => {
    const wrapper = mount(FeedGallery, { props: { latencyMs: 0 }, attachTo: document.body });
    wrappers.push(wrapper);
    await until(() => expect(wrapper.findAll('[data-test="event-stage-menu"]').length).toBeGreaterThan(0));

    await wrapper.get('[data-test="event-stage-menu"]').trigger('click');
    const quickStages = () => [...document.querySelectorAll<HTMLElement>('[data-test="event-quick-stage"]')];
    await until(() =>
      expect(quickStages().map((entry) => entry.textContent?.trim())).toEqual(['Shortlisted', 'Skipped']),
    );
    quickStages()[0]!.click();

    await until(() => expect(wrapper.get('[data-test="feed-last"]').text()).toMatch(/^track ev-\d+ → shortlisted$/));
  });

  it("opens a card into its event's detail above the feed", async () => {
    const wrapper = mount(FeedGallery, { props: { latencyMs: 0 } });
    wrappers.push(wrapper);
    await until(() => expect(wrapper.find('[data-test="event-media-card"] h3 a').exists()).toBe(true));

    await wrapper.get('[data-test="event-media-card"] h3 a').trigger('click', { button: 0 });

    await until(() => {
      expect(wrapper.get('[data-test="feed-last"]').text()).toMatch(/^open ev-\d+$/);
      expect(wrapper.get('[data-test="feed-detail"] #event-detail-title').text()).not.toBe('');
      expect(wrapper.find('[data-test="feed-detail"] [data-test="event-scope"]').exists()).toBe(true);
    });
    await wrapper.get('[data-test="feed-detail"] > button').trigger('click');
    expect(wrapper.find('[data-test="feed-detail"]').exists()).toBe(false);
  });
});
