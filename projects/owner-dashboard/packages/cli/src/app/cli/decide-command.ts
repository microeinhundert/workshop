import { Console, Effect, type PlatformError, Schema, Stdio, Stream } from 'effect';
import { Command } from 'effect/cli';

import { keeping } from '#src/features/keeping/lib/keeping.ts';
import { answerText, RequestSchema } from '#src/features/keeping/model/hook-call.ts';
import { CommandRefused } from '#src/shared/model/command-failures.ts';

/**
 * Reads what the harness asks.
 */
const decodeRequest = Schema.decodeEffect(RequestSchema);

/**
 * Says why the keeper cannot answer, which the harness passes on.
 */
const refused = (what: string) => {
  return (cause: PlatformError.PlatformError | Schema.SchemaError) => {
    return Effect.fail(
      CommandRefused.make({
        cause,
        message: `${what}: ${cause.message}`,
      }),
    );
  };
};

/**
 * `decide`: answers the harness, which asks after a call and at the end of a turn.
 */
export const decideCommand = Command.make(
  'decide',
  {},
  Effect.fn('decide')(
    function* () {
      const { stdin } = yield* Stdio.Stdio;
      const asked = yield* stdin.pipe(Stream.decodeText(), Stream.mkString);
      const { input } = yield* decodeRequest(asked);
      const decision = yield* keeping(input);

      const answer = yield* answerText({
        output: {
          decision,
        },
        protocol: 1,
      });

      yield* Console.log(answer);
    },
    Effect.catchTags({
      PlatformError: refused('The keeper cannot read or write its files'),
      SchemaError: refused('The harness asked something that cannot be read'),
    }),
  ),
).pipe(Command.withDescription('Answer the harness whether the Dashboard says what a session has done; the program bin/dashboard-keeper asks it'));
