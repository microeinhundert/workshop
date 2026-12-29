import { Duration, Effect, Function, MutableRef } from 'effect';
import { useEffect, useState } from 'react';

import { useMutableRef } from '#src/shared/lib/use-mutable-ref.ts';
import { usePause } from '#src/shared/lib/use-pause.ts';

/**
 * What became of the last press: nothing yet or nothing any more, the text is on the clipboard, or it is not.
 */
export type CopyOutcome = 'copied' | 'none' | 'refused';

/**
 * Puts a text on the clipboard, and fails where the clipboard takes nothing.
 */
export type CopyText = (text: string) => Promise<void>;

/**
 * What became of the last press, and what copies the text.
 */
interface Copying {
  readonly copy: () => void;
  readonly outcome: CopyOutcome;
}

/**
 * How long is said what became of a press.
 */
const SAID_FOR = Duration.seconds(2);

/**
 * Copies a text: gives what became of it.
 */
const outcomeOf = (copy: CopyText, text: string) => {
  return Effect.tryPromise({
    catch: Function.constVoid,
    try: () => {
      return copy(text);
    },
  }).pipe(
    Effect.match({
      onFailure: Function.constant<CopyOutcome>('refused'),
      onSuccess: Function.constant<CopyOutcome>('copied'),
    }),
  );
};

/**
 * Copies a text when it is asked to, and says for a while what became of that. Each press is said anew, for as long,
 * and one that ends after a later one, or after the component has gone, is not said at all.
 */
export const useCopy = (copy: CopyText, text: string): Copying => {
  const [outcome, setOutcome] = useState<CopyOutcome>('none');
  const copying = useMutableRef(new AbortController());
  const said = usePause(SAID_FOR);

  useEffect(() => {
    return () => {
      MutableRef.get(copying).abort();
    };
  }, [copying]);

  return {
    copy: () => {
      MutableRef.get(copying).abort();

      const { signal } = MutableRef.setAndGet(copying, new AbortController());

      const copied = Effect.map(outcomeOf(copy, text), (became) => {
        setOutcome(became);
        said.start(() => {
          setOutcome('none');
        });
      });

      Effect.runFork(copied, {
        signal,
      });
    },
    outcome,
  };
};
