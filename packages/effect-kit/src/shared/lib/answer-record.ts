// @node-only: guards the exit code of a command line's process, which a browser has none of.

import { Console, Context, Effect, Layer, MutableRef } from 'effect';

import { NoVerdict } from '#src/shared/lib/answer-failures.ts';

/**
 * What the command line prints, on standard error, when it ended without a verdict.
 */
const NO_VERDICT_MESSAGE = 'The command line ended with no verdict (a built-in flag such as --help, --version, --completions or a declined --wizard skips the command), which is not a pass.';

/**
 * Whether a command of a command line whose exit code is a verdict has answered: `effect/cli`'s `Command.run` ends as a
 * success for its built-in flags (`--help`, `--version`, `--completions`, a declined `--wizard`) before any handler
 * runs, which such a caller would read as "passed".
 */
export class AnswerRecord extends Context.Service<AnswerRecord>()('@microeinhundert/effect-kit/shared/lib/answer-record/AnswerRecord', {
  make: Effect.sync(() => {
    const answered = MutableRef.make(false);

    return {
      /**
       * Fails with `NoVerdict` where the run has answered nothing, after printing why on standard error.
       */
      checkAnswered: Effect.gen(function* () {
        if (MutableRef.get(answered)) {
          return;
        }

        yield* Console.error(NO_VERDICT_MESSAGE);

        return yield* NoVerdict.make({
          message: NO_VERDICT_MESSAGE,
        });
      }),
      /**
       * Records that a command answered.
       */
      record: Effect.sync(() => {
        MutableRef.set(answered, true);
      }),
    };
  }),
}) {
  /**
   * A record of its own, with nothing answered yet.
   */
  static readonly layer = Layer.effect(this, this.make);
}

/**
 * A command's handler that answers: records the answer, then runs the handler, whose success or own failure is the
 * verdict.
 */
export const answering = Effect.fnUntraced(function* <Success, Failure, Requirements>(handler: Effect.Effect<Success, Failure, Requirements>) {
  const answerRecord = yield* AnswerRecord;

  yield* answerRecord.record;

  return yield* handler;
});

/**
 * A command line whose exit code is a verdict (its `Command.run`), failing with `NoVerdict` (exit code 2) where it
 * ended as a success without a handler having answered.
 */
export const failWithoutAnswer = Effect.fnUntraced(function* <Success, Failure, Requirements>(commandLine: Effect.Effect<Success, Failure, Requirements>) {
  const answerRecord = yield* AnswerRecord;
  const result = yield* commandLine;

  yield* answerRecord.checkAnswered;

  return result;
});
