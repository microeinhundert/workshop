import { Console, Context, Effect, Layer, MutableRef } from 'effect';

import { NoVerdict } from '#src/shared/model/gate-failures.ts';

/**
 * Whether a command printed its verdict in this run, so that the exit code 0 means a printed "passed" and nothing else.
 */
export class AnswerRecord extends Context.Service<AnswerRecord>()('@microeinhundert/agent-kit/shared/api/answer-record/AnswerRecord', {
  make: Effect.sync(() => {
    const answered = MutableRef.make(false);

    return {
      /**
       * Fails with `NoVerdict` where the run has printed none, after printing why on standard error.
       */
      checkAnswered: Effect.gen(function* () {
        if (MutableRef.get(answered)) {
          return;
        }

        const message = 'The command line ended with no verdict (a built-in flag such as --help, --version or --completions skips the command), which is not a pass.';

        yield* Console.error(message);

        return yield* NoVerdict.make({
          message,
        });
      }),
      /**
       * Notes that a verdict was printed.
       */
      record: Effect.sync(() => {
        MutableRef.set(answered, true);
      }),
    };
  }),
}) {
  /**
   * A record with nothing answered yet.
   */
  static readonly layer = Layer.effect(this, this.make);
}
