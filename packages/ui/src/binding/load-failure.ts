import { Atom } from 'effect/reactivity';

import { type ComponentHandle, useState } from '#src/binding/component-atoms.ts';
import { onEvent } from '#src/binding/component-programs.ts';

/**
 * Tracks whether an element such as an image failed to load: `markFailed` is the mixin for the element, and `failed`
 * reads `true` from the first `error` event it fires, so the component can render a fallback instead.
 */
export const useLoadFailure = <Props>(handle: ComponentHandle<Props>) => {
  const failure = useState(handle, false);

  const markFailed = onEvent(handle, 'error', () => {
    return Atom.set(failure.atom, true);
  });

  return {
    failed: failure.read,
    markFailed,
  };
};
