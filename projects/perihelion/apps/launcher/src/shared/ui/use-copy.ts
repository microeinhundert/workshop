import { Duration, Effect, Function, MutableRef } from 'effect';
import { useEffect, useState } from 'react';

import { useMutableRef } from '#src/shared/lib/use-mutable-ref.ts';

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
 * A press, and what became of it. Two presses are never the same one, though the same became of them.
 */
interface CopyPress {
  readonly outcome: CopyOutcome;
}

/**
 * Keeps what became of the last press, for as long as it is said.
 */
const useLastPress = () => {
  const [last, setLast] = useState<CopyPress>({
    outcome: 'none',
  });

  useEffect(() => {
    const waiting = new AbortController();

    if (last.outcome !== 'none') {
      const forget = Effect.sync(() => {
        setLast({
          outcome: 'none',
        });
      });

      Effect.runFork(Effect.delay(forget, SAID_FOR), {
        signal: waiting.signal,
      });
    }

    return () => {
      waiting.abort();
    };
  }, [last]);

  return {
    last,
    setLast,
  };
};

/**
 * Copies a text when it is asked to, and says for a while what became of that. Each press is said anew, for as long,
 * and one that ends after a later one is not said at all.
 */
export const useCopy = (copy: CopyText, text: string): Copying => {
  const { last, setLast } = useLastPress();
  const copying = useMutableRef(new AbortController());

  return {
    copy: () => {
      MutableRef.get(copying).abort();

      const { signal } = MutableRef.setAndGet(copying, new AbortController());

      const said = Effect.map(outcomeOf(copy, text), (outcome) => {
        setLast({
          outcome,
        });
      });

      Effect.runFork(said, {
        signal,
      });
    },
    outcome: last.outcome,
  };
};
