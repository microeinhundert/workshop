import { limitReached, thrownProblem } from '@microeinhundert/harness-kit-shell-syntax';
import { Effect, Option, Result } from 'effect';

import { type CertainLine, certainLine } from '#src/features/command-line/model/certain-line.ts';
import { UNREAD_COMMAND_LINE } from '#src/features/command-line/model/command-line-reading.ts';
import { readingMeter } from '#src/shared/lib/reading-meter.ts';
import { resolvedPath } from '#src/shared/model/resolved-path.ts';

/**
 * A command line, and where it starts: the folder it runs in, where that is known, and the home folder.
 */
export interface StartedLine {
  readonly command: string;
  readonly cwd: Option.Option<string>;
  readonly home: Option.Option<string>;
}

/**
 * The reading of a line the kit could not read, with why in the debug log.
 */
const unreadLine = (problem: string) => {
  return Effect.logDebug('command_line_unread').pipe(
    Effect.annotateLogs({
      problem,
    }),
    Effect.as(UNREAD_COMMAND_LINE),
  );
};

/**
 * The reading of a line whose every parse came to its end, else why the first one stopped.
 */
const finishedReading = ({ reading, stop }: CertainLine) => {
  return Option.match(stop, {
    onNone: () => {
      return Result.succeed(reading);
    },
    onSome: ({ problem }) => {
      return Result.fail(problem);
    },
  });
};

/**
 * Reads a command line within the bounds of one meter (`readingMeter`). A line past a bound,
 * one the engine cannot hold and one the parser stops on by a defect of its own are all
 * unread: what a walk found until then may say more than is certain, so nothing of it is kept.
 */
export const readLine = Effect.fn('readLine')(function* ({ command, cwd, home }: StartedLine) {
  const meter = yield* readingMeter;

  const start = {
    cwd: Option.map(cwd, (folder) => {
      return resolvedPath('/', folder);
    }),
    home,
  };

  const line = Result.try({
    catch: thrownProblem,
    try: () => {
      return certainLine(command, start, meter);
    },
  });

  const limit = limitReached(meter);

  if (Option.isSome(limit)) {
    return yield* unreadLine(`it reached the bound of its ${limit.value.bound} while ${limit.value.during}`);
  }

  return yield* Result.match(Result.flatMap(line, finishedReading), {
    onFailure: unreadLine,
    onSuccess: Effect.succeed,
  });
});
