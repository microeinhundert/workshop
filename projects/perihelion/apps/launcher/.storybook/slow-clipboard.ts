import { Duration, Effect, MutableRef } from 'effect';
import { spyOn } from 'storybook/test';

import type { CopyText } from '#src/shared/ui/use-copy.ts';

/**
 * Waits for so long.
 */
export const passing = (time: Duration.Input): Promise<void> => {
  return Effect.runPromise(Effect.sleep(time));
};

/**
 * Notes every wait that begins on the page from now on, by its length.
 */
export const watchedWaits = () => {
  return spyOn(Effect.runSync(Effect.clockWith(Effect.succeed)), 'sleep');
};

/**
 * Makes a clipboard that refuses the first of every two texts, but only once it has taken the second. So a test that
 * puts two there meets the same clipboard each time it runs in an open Storybook.
 */
export const refusingLateAtFirst = (): CopyText => {
  const texts = MutableRef.make(0);
  const refusal = Effect.delay(Effect.fail('the clipboard takes nothing'), Duration.millis(500));

  return () => {
    return Effect.runPromise(MutableRef.incrementAndGet(texts) % 2 === 1 ? refusal : Effect.void);
  };
};
