import { MutableRef } from 'effect';
import { useLayoutEffect } from 'react';

import { useMutableRef } from '#src/shared/lib/use-mutable-ref.ts';

/**
 * What the last render was given, for what happens between two of them: a handler that a library or a wait still holds
 * from an earlier one reads here what is so now.
 */
export const useLatest = <Value>(value: Value): MutableRef.MutableRef<Value> => {
  const latest = useMutableRef(value);

  useLayoutEffect(() => {
    MutableRef.set(latest, value);
  }, [latest, value]);

  return latest;
};
