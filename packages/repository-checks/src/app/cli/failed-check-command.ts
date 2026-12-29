import { answering } from '@microeinhundert/effect-kit';
import { Console, Effect, FileSystem, Option, Path } from 'effect';
import { Argument, Command } from 'effect/cli';

import { failureReport } from '#src/features/check-log/lib/failure-report.ts';

/**
 * Tells whether a root check failed at time limits alone, from its log and the lines of `uptime` taken while it ran.
 * It prints nothing where no test ran into a limit, and gives no verdict of its own: the check's exit code stands.
 */
export const failedCheckCommand = Command.make(
  'failed-check',
  {
    cores: Argument.Int('cores').pipe(Argument.withDescription('How many cores the machine has.')),
    log: Argument.File('log').pipe(Argument.withDescription('The log of the root check.')),
    samples: Argument.File('samples').pipe(Argument.withDescription('The lines of `uptime` taken while it ran.')),
  },
  Effect.fnUntraced(function* ({ cores, log, samples }) {
    const fileSystem = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;

    const [logText, samplesText] = yield* Effect.all([fileSystem.readFileString(log), fileSystem.readFileString(samples)], {
      concurrency: 2,
    });

    const report = failureReport({
      cores,
      log: logText,
      root: path.resolve('.'),
      samples: samplesText,
    });

    if (Option.isSome(report)) {
      yield* Console.log(report.value);
    }
  }, answering),
).pipe(Command.withDescription('Tells whether a root check failed at time limits alone, and how loaded the machine was.'));
