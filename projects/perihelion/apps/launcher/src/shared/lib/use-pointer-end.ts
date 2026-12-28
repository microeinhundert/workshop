import { useEffect, useEffectEvent } from 'react';

/**
 * Tells of a pointer that comes up or is taken away, wherever on the page it is by then.
 */
export const usePointerEnd = (onLift: (id: number) => void, onCancel: (id: number) => void) => {
  const lift = useEffectEvent(onLift);
  const cancel = useEffectEvent(onCancel);

  useEffect(() => {
    const listening = new AbortController();
    const { signal } = listening;

    addEventListener(
      'pointerup',
      ({ pointerId }) => {
        lift(pointerId);
      },
      {
        signal,
      },
    );
    addEventListener(
      'pointercancel',
      ({ pointerId }) => {
        cancel(pointerId);
      },
      {
        signal,
      },
    );

    return () => {
      listening.abort();
    };
  }, []);
};
