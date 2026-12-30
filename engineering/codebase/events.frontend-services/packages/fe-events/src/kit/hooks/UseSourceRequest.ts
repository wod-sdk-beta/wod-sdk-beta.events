import { useAbortableRequest, type AbortableRequest } from '@wod-sdk-beta/fe/foundation/async';
import type { Result } from '@wod-sdk-beta/fe/foundation/results';
import { computed, effectScope, shallowRef, watch, type WatchSource } from 'vue';

/** Runs a call as the sdk's `useAbortableRequest` does, holding only what belongs to what `sources` hold now. */
export function useSourceRequest<T, F, TArgs extends Array<unknown> = []>(
  call: (signal: AbortSignal, ...args: TArgs) => Promise<Result<T, F>>,
  sources: Array<WatchSource>,
): AbortableRequest<T, F, TArgs> {
  // One sdk request per source, so a run for a newer source never aborts a write an older one already sent.
  const owner = effectScope();
  const open = () =>
    owner.run(() => {
      const scope = effectScope();
      return { scope, request: scope.run(() => useAbortableRequest(call))! };
    })!;
  const current = shallowRef(open());
  // An older request is let go once nothing of it is going; the owner's end aborts whatever is left.
  const release = (older: ReturnType<typeof open>) => {
    if (older !== current.value && !older.request.isPending.value) older.scope.stop();
  };

  watch(
    sources,
    () => {
      const older = current.value;
      current.value = open();
      release(older);
    },
    { flush: 'sync' },
  );

  /** Resolves `null` for a run a change of source left behind, as for a failed or a superseded one. */
  async function run(...args: TArgs): Promise<T | null> {
    const own = current.value;
    const result = await own.request.run(...args);
    if (own === current.value) return result;
    release(own);
    return null;
  }

  return {
    value: computed(() => current.value.request.value.value),
    failure: computed(() => current.value.request.failure.value),
    isPending: computed(() => current.value.request.isPending.value),
    run,
  };
}
