import { Duration, Effect, Function, Option, Stream } from 'effect';
import { useEffect, useState } from 'react';

/**
 * What became of the last press: nothing yet or nothing any more, the text is on the clipboard, or it is not.
 */
export type CopyOutcome = 'copied' | 'none' | 'refused';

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
 * Copies a text: gives what became of it, and after a while that there is nothing more to say.
 */
const outcomesOf = (text: string): Stream.Stream<CopyOutcome> => {
  const copied = Effect.tryPromise({
    catch: Function.constVoid,
    try: () => {
      return navigator.clipboard.writeText(text);
    },
  }).pipe(
    Effect.match({
      onFailure: Function.constant<CopyOutcome>('refused'),
      onSuccess: Function.constant<CopyOutcome>('copied'),
    }),
  );

  const silence = Effect.delay(Effect.succeed<CopyOutcome>('none'), SAID_FOR);

  return Stream.concat(Stream.fromEffect(copied), Stream.fromEffect(silence));
};

/**
 * Copies a text when it is asked to, and says for a while what became of that. A
 * later press, and the end of the component, end what an earlier one still says.
 * The press carries its text, so a text that changes later is never copied unasked.
 */
export const useCopy = (text: string): Copying => {
  const [press, setPress] = useState<Option.Option<string>>(Option.none);
  const [outcome, setOutcome] = useState<CopyOutcome>('none');

  useEffect(() => {
    if (Option.isNone(press)) {
      return Function.constVoid;
    }

    const controller = new AbortController();

    const copying = Stream.runForEach(outcomesOf(press.value), (became) => {
      return Effect.sync(() => {
        setOutcome(became);
      });
    });

    Effect.runFork(copying, {
      signal: controller.signal,
    });

    return () => {
      controller.abort();
    };
  }, [press]);

  return {
    copy: () => {
      setPress(Option.some(text));
    },
    outcome,
  };
};
