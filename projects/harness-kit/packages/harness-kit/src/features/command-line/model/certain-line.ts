import { type CertainCommand, type CertainStart, certainWalk, type Meter, parse, type ParseResult, type ParseStop, programName } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Option, pipe, Predicate, Result, Struct } from 'effect';

import type { CommandLineReading, LineCommand } from '#src/features/command-line/model/command-line-reading.ts';
import { writesFile } from '#src/shared/model/redirection-writes.ts';

/**
 * A command as the public reading gives it: its first word is the program, by its name.
 */
const lineCommand = ({ folder, words, wrappers }: CertainCommand): LineCommand => {
  return {
    args: Array.drop(words, 1),
    folder,
    program: pipe(Array.head(words), Option.flatMap(Struct.get('value')), Option.map(programName)),
    wrappers: Array.flatMap(wrappers, ({ argv }) => {
      return Array.map(Array.take(argv, 1), programName);
    }),
  };
};

/**
 * What a line gives: its reading, and why the parse of it or of a script in it stopped before its end, where one did,
 * so that the reading holds nothing of what comes after.
 */
export interface CertainLine {
  readonly reading: CommandLineReading;
  readonly stop: Option.Option<ParseStop>;
}

/**
 * Why the parse of a text stopped before its end; none where it did not.
 */
const stopOf = (result: ParseResult) => {
  if (!Predicate.isTagged(result, 'Partial')) {
    return Option.none();
  }

  return result.stop;
};

/**
 * What is certain of a Bash command line, read as the shell reads it, a backtick pair as the substitution it is. The
 * walk throws where the line exceeds what the engine holds, and past a bound of the meter it gives no more than a part.
 */
export const certainLine = (commandLine: string, start: CertainStart, meter: Meter): CertainLine => {
  const result = parse(commandLine, {
    backticks: 'substitution',
    meter,
  });

  const { commands, partial, redirections, stops } = certainWalk(result.script, start, meter);

  return {
    reading: {
      commands: Array.map(commands, lineCommand),
      isComplete: Predicate.isTagged(result, 'Parsed') && !partial,
      writes: Array.filterMap(redirections, (found) => {
        if (found.remote || !writesFile(found)) {
          return Result.failVoid;
        }

        return Result.succeed(found.path);
      }),
    },
    stop: Option.orElse(stopOf(result), () => {
      return Array.head(stops);
    }),
  };
};
