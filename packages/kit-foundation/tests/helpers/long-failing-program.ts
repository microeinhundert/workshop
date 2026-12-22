import { NodeRuntime } from '@effect/platform-node';
import { Console, Effect, Runtime, String } from 'effect';

import { exitingTeardown, exitProcess } from '#src/app/process-exit.ts';

/**
 * What the program writes to each of its streams, a million characters with the line break after it: more than a pipe
 * holds, so what has not flushed as the process ends would be cut off.
 */
const LONG_LINE = String.repeat('x', 999_999);

/**
 * A program that stands in for a tool's command line: it writes a long answer to standard output and a long report to
 * standard error, fails, and ends as every tool's entry point does.
 */
Console.log(LONG_LINE).pipe(
  Effect.andThen(Console.error(LONG_LINE)),
  Effect.andThen(Effect.fail('refused')),
  NodeRuntime.runMain({
    disableErrorReporting: true,
    teardown: exitingTeardown(Runtime.defaultTeardown, exitProcess),
  }),
);
