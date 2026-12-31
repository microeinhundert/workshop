import { Array, Clock, Console, Duration, Effect, Option, Stdio } from 'effect';

import { spokenDuration } from '#src/shared/model/spoken-duration.ts';

/**
 * The commands whose time is told, those that start the engine or a tool of it, fetch a plugin for it,
 * drive it or write what it plays, each under the name of its script in the workspace: `unreal:<command>`.
 */
const UNREAL_COMMANDS = ['bench', 'build', 'capture', 'editor', 'examples', 'game', 'generate', 'global-shaders', 'lint', 'mcp', 'remote', 'sentry', 'sitting', 'test'];

/**
 * The script a command line belongs to whose time is told, none for a command whose is not.
 */
const timedScript = (args: readonly string[]) => {
  const [command, subcommand] = args;

  if (command === 'compare' && subcommand === 'reaches') {
    return Option.some('compare:reaches');
  }

  return Option.map(
    Array.findFirst(UNREAL_COMMANDS, (name) => {
      return name === command;
    }),
    (name) => {
      return `unreal:${name}`;
    },
  );
};

/**
 * Runs the program of the command line and tells on standard error, once everything else it had to
 * say is said, how long it ran, its wait on the engine line included: whether it passed, failed or
 * was interrupted, for the commands of the engine alone. The program's outcome stays as it is.
 */
export const withCommandDuration = Effect.fnUntraced(function* <Value, Failure, Requirements>(program: Effect.Effect<Value, Failure, Requirements>) {
  const stdio = yield* Stdio.Stdio;
  const args = yield* stdio.args;
  const script = timedScript(args);

  if (Option.isNone(script)) {
    return yield* program;
  }

  const startedAt = yield* Clock.monotonicTimeNanos;

  return yield* Effect.ensuring(
    program,
    Effect.flatMap(Clock.monotonicTimeNanos, (now) => {
      return Console.error(`${script.value} ran for ${spokenDuration(Duration.nanos(now - startedAt))}.`);
    }),
  );
});
