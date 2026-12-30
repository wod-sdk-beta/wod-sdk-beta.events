import { mount } from '@vue/test-utils';
import { ResultExtensions, type Result } from '@wod-sdk-beta/fe/foundation/results';
import { describe, expect, it } from 'vitest';
import { defineComponent, h, shallowRef } from 'vue';
import { useSourceRequest } from '../src/kit/hooks/UseSourceRequest';

/** One call the hook made: what it asked, its abort signal and the way to answer it. */
interface Sent {
  readonly asked: string;
  readonly signal: AbortSignal;
  readonly answer: (result: Result<string, string>) => void;
  readonly refuse: (error: unknown) => void;
}

/** Mounts a host that reads `source` through the hook and records each call. */
function host() {
  const source = shallowRef('a');
  const sent: Array<Sent> = [];
  let request!: ReturnType<typeof useSourceRequest<string, string, [string?]>>;
  const wrapper = mount(
    defineComponent({
      setup() {
        request = useSourceRequest<string, string, [string?]>(
          (signal, extra) =>
            new Promise((answer, refuse) => {
              sent.push({ asked: `${source.value}${extra ?? ''}`, signal, answer, refuse });
            }),
          [source],
        );
        return () => h('div');
      },
    }),
  );
  const state = () => ({
    value: request.value.value,
    failure: request.failure.value,
    isPending: request.isPending.value,
  });
  return { source, sent, request, state, wrapper };
}

const ok = (value: string) => ResultExtensions.ok(value);
const fail = (failure: string) => ResultExtensions.fail(failure);
const empty = { value: null, failure: null, isPending: false };

describe('a request within one source', () => {
  it('keeps the value through a later run, and the failure until the next answer', async () => {
    const { sent, request, state, wrapper } = host();

    const first = request.run();
    expect(state()).toEqual({ value: null, failure: null, isPending: true });
    sent[0]!.answer(ok('one'));
    expect(await first).toBe('one');

    const second = request.run();
    expect(state()).toEqual({ value: 'one', failure: null, isPending: true });
    sent[1]!.answer(fail('down'));
    expect(await second).toBeNull();
    expect(state()).toEqual({ value: 'one', failure: 'down', isPending: false });

    const third = request.run();
    expect(state()).toEqual({ value: 'one', failure: 'down', isPending: true });
    sent[2]!.answer(ok('three'));
    expect(await third).toBe('three');
    expect(state()).toEqual({ value: 'three', failure: null, isPending: false });
    wrapper.unmount();
  });

  it('aborts the run before, and drops its answer', async () => {
    const { sent, request, state, wrapper } = host();

    const first = request.run('1');
    const second = request.run('2');
    expect(sent[0]!.signal.aborted).toBe(true);
    sent[1]!.answer(ok('two'));
    sent[0]!.answer(ok('one'));

    expect(await first).toBeNull();
    expect(await second).toBe('two');
    expect(state()).toEqual({ value: 'two', failure: null, isPending: false });
    wrapper.unmount();
  });
});

describe('a change of source', () => {
  it('reads empty at once while a run is pending, and drops its answer', async () => {
    const { source, sent, request, state, wrapper } = host();
    const run = request.run();

    source.value = 'b';

    expect(state()).toEqual(empty);
    expect(sent[0]!.signal.aborted).toBe(false);
    sent[0]!.answer(ok('of a'));
    expect(await run).toBeNull();
    expect(state()).toEqual(empty);
    wrapper.unmount();
  });

  it('drops an older source’s failure that comes late, answered or thrown', async () => {
    const { source, sent, request, state, wrapper } = host();
    const answered = request.run();
    source.value = 'b';
    const thrown = request.run();
    source.value = 'c';

    sent[0]!.answer(fail('a is down'));
    sent[1]!.refuse(new Error('b is down'));

    expect(await answered).toBeNull();
    expect(await thrown).toBeNull();
    expect(state()).toEqual(empty);
    wrapper.unmount();
  });

  it('drops a failure at once', async () => {
    const { source, sent, request, state, wrapper } = host();
    const run = request.run();
    sent[0]!.answer(fail('down'));
    await run;

    source.value = 'b';

    expect(state()).toEqual(empty);
    wrapper.unmount();
  });

  it('drops a value at once', async () => {
    const { source, sent, request, state, wrapper } = host();
    const run = request.run();
    sent[0]!.answer(ok('of a'));
    await run;

    source.value = 'b';

    expect(state()).toEqual(empty);
    wrapper.unmount();
  });

  it('counts only the last of two quick changes', async () => {
    const { source, sent, request, state, wrapper } = host();
    const first = request.run();
    source.value = 'b';
    const second = request.run();
    source.value = 'c';
    const third = request.run();

    expect(sent.map((call) => call.asked)).toEqual(['a', 'b', 'c']);
    sent[2]!.answer(ok('of c'));
    sent[1]!.answer(ok('of b'));
    sent[0]!.answer(ok('of a'));

    expect(await first).toBeNull();
    expect(await second).toBeNull();
    expect(await third).toBe('of c');
    expect(state()).toEqual({ value: 'of c', failure: null, isPending: false });
    wrapper.unmount();
  });

  it('drops the first answer after a change and back', async () => {
    const { source, sent, request, state, wrapper } = host();
    const first = request.run();
    source.value = 'b';
    source.value = 'a';

    sent[0]!.answer(ok('the older a'));
    expect(await first).toBeNull();
    expect(state()).toEqual(empty);

    const again = request.run();
    sent[1]!.answer(ok('a again'));
    expect(await again).toBe('a again');
    expect(state().value).toBe('a again');
    wrapper.unmount();
  });

  it('leaves a run already sent to reach the service, whatever runs next', async () => {
    const { source, sent, request, state, wrapper } = host();
    const older = request.run();
    source.value = 'b';

    const newer = request.run();

    expect(sent[0]!.signal.aborted).toBe(false);
    expect(state().isPending).toBe(true);
    sent[0]!.answer(ok('of a'));
    expect(await older).toBeNull();
    expect(state()).toEqual({ value: null, failure: null, isPending: true });
    sent[1]!.answer(ok('of b'));
    expect(await newer).toBe('of b');
    wrapper.unmount();
  });
});

describe('unmount', () => {
  it('aborts what is in flight, of the current source and of an older one, and drops the answers', async () => {
    const { source, sent, request, wrapper } = host();
    const older = request.run();
    source.value = 'b';
    const current = request.run();

    wrapper.unmount();

    expect(sent.map((call) => call.signal.aborted)).toEqual([true, true]);
    expect(request.isPending.value).toBe(false);
    sent[0]!.answer(ok('of a'));
    sent[1]!.answer(ok('of b'));
    expect(await older).toBeNull();
    expect(await current).toBeNull();
  });
});
