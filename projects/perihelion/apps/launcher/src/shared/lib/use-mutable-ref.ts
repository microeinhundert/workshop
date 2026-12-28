import { MutableRef } from 'effect';
import { useState } from 'react';

/**
 * A place a component keeps a value in from one render to the next, which starts with the given one and never renders
 * the component again as it changes. It stands in for React's own `useRef`, whose value is changed by assignment.
 */
export const useMutableRef = <Value>(initial: Value): MutableRef.MutableRef<Value> => {
  const [ref] = useState(() => {
    return MutableRef.make(initial);
  });

  return ref;
};
