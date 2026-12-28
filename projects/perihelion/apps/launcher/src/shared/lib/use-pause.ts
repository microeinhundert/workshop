import { type Duration, Effect, Function, MutableRef, Option } from 'effect';
import { useEffect } from 'react';

import { useMutableRef } from '#src/shared/lib/use-mutable-ref.ts';

/**
 * What waits for a while and then does something.
 */
export interface Pause {
  /**
   * Waits anew, and then does this in place of what waited before.
   */
  readonly start: (then: () => void) => void;
  readonly stop: () => void;
}

/**
 * What waits, and what ends its wait.
 */
type Waiting = MutableRef.MutableRef<Option.Option<AbortController>>;

/**
 * Drops what waits.
 */
const stopping = (waiting: Waiting) => {
  return () => {
    Option.match(MutableRef.getAndSet(waiting, Option.none()), {
      onNone: Function.constVoid,
      onSome: (controller) => {
        controller.abort();
      },
    });
  };
};

/**
 * Does something once nothing has asked for it again for as long. Nothing that still waits is done once the component
 * is gone.
 */
export const usePause = (length: Duration.Duration): Pause => {
  const waiting: Waiting = useMutableRef(Option.none());
  const stop = stopping(waiting);

  useEffect(() => {
    return stopping(waiting);
  }, [waiting]);

  return {
    start: (then) => {
      stop();

      const controller = new AbortController();

      MutableRef.set(waiting, Option.some(controller));

      const pause = Effect.sleep(length).pipe(Effect.andThen(Effect.sync(then)));

      Effect.runFork(pause, {
        signal: controller.signal,
      });
    },
    stop,
  };
};
