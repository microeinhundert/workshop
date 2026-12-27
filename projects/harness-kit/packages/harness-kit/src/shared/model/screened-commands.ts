import { commandLineWalk, type Invocation, type Location, type Meter, parse, type ParseResult, type ParseStop, type PossibleWalk, possibleWalk, type Span, unboundedMeter, type Wrapper } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, type Function, Option, Predicate, Record, Result, Struct } from 'effect';
import type { ChildProcess } from 'effect/process';

import { commandArgv, standardCommands } from '#src/shared/model/command-words.ts';
import { writesFile } from '#src/shared/model/redirection-writes.ts';

/**
 * One command a screened command line would run, as a guard reads it.
 */
export interface ScreenedCommand {
  /**
   * The folder it runs in, followed through `cd`, `pushd` and `popd`; none where the line moves somewhere the parser
   * cannot follow.
   */
  readonly cwd: Option.Option<string>;
  /**
   * The variables the line gives it (`NAME=value` prefixes, `env`).
   */
  readonly environment: {
    readonly [name in string]: string;
  };
  /**
   * Whether it runs on a remote host (`ssh host …`), which has no folder here, unlike a local command whose folder the
   * parser lost.
   */
  readonly remote: boolean;
  /**
   * The span of the pipeline it comes from, in the screened text.
   */
  readonly segment: Span;
  /**
   * The value of each of its `words` where the parser knows it, with the variables the line sets and a leading `~`
   * expanded (`git -C "$D"` after `D=/srv` gives `/srv`); none for one it cannot know (`$(…)`, a variable it does not
   * know).
   */
  readonly values: readonly Option.Option<string>[];
  /**
   * Its program and arguments, as the line wrote them with the quotes removed (`$D` stays `$D`); a redacted word counts
   * as none.
   */
  readonly words: readonly string[];
  /**
   * What it hides behind (`sudo`, `sh -c`, …), outermost first.
   */
  readonly wrappers: readonly Wrapper[];
}

/**
 * The variables a command's environment gives as text.
 */
const textEnvironment = (command: ChildProcess.StandardCommand) => {
  return Record.getSomes(
    Record.map(command.options.env ?? {}, (value) => {
      return Option.liftPredicate(value, Predicate.isString);
    }),
  );
};

/**
 * A Bash command line as a guard reads it: the commands it would run, the folders it may leave the shell in, where the
 * next call starts (none for one the parser cannot follow), and the files its local redirections open, as absolute
 * paths, where the parser knows them.
 */
export interface ScreenedLine {
  readonly commands: readonly ScreenedCommand[];
  /**
   * Whether the parser could read all of the line and of the scripts it runs. A line that costs more to read than its
   * meter allows says so there, not here.
   */
  readonly complete: boolean;
  readonly ends: readonly Option.Option<string>[];
  readonly files: readonly string[];
  /**
   * Why the parse of the line, or of each script it runs, that stopped before its end did: what that text runs is then
   * missing here, all of it.
   */
  readonly stops: readonly ParseStop[];
  /**
   * The files its local redirections write (`writesFile`), one for each redirection: its absolute path, none where the
   * parser does not know it. One that only reads a file is among `files` alone.
   */
  readonly writes: readonly Option.Option<string>[];
}

/**
 * The values of a command's words its invocation gives for the command at `index` of its pipe; none for each word where
 * it gives none.
 */
const valuesAt = (invocation: Invocation, index: number, words: readonly string[]) => {
  return Option.getOrElse(Array.get(invocation.values, index), () => {
    return Array.map(words, () => {
      return Option.none<string>();
    });
  });
};

/**
 * The commands an invocation runs, a pipe's one by one, as a guard reads them.
 */
const screenedOf = (invocation: Invocation) => {
  return Array.map(standardCommands(invocation.command), (command, index): ScreenedCommand => {
    const words = commandArgv(command);

    return {
      cwd: Option.fromUndefinedOr(command.options.cwd),
      environment: textEnvironment(command),
      remote: invocation.remote,
      segment: invocation.segment,
      values: valuesAt(invocation, index, words),
      words,
      wrappers: invocation.wrappers,
    };
  });
};

/**
 * Why the parse of a text stopped before its end; none where it did not.
 */
const stopsOf = (result: ParseResult) => {
  if (!Predicate.isTagged(result, 'Partial')) {
    return [];
  }

  return Option.toArray(result.stop);
};

/**
 * What one walk of a line found, as a guard reads it, beside what the parse of the line itself gave.
 */
const screenedWalk = (walk: PossibleWalk, result: ParseResult): ScreenedLine => {
  const local = Array.filter(walk.redirections, ({ remote }) => {
    return !remote;
  });

  return {
    commands: Array.flatMap(walk.invocations, screenedOf),
    complete: Predicate.isTagged(result, 'Parsed') && !walk.partial,
    ends: walk.ends,
    files: Array.getSomes(Array.map(local, Struct.get('path'))),
    stops: [...stopsOf(result), ...walk.stops],
    writes: Array.filterMap(local, (found) => {
      if (!writesFile(found)) {
        return Result.failVoid;
      }

      return Result.succeed(found.path);
    }),
  };
};

/**
 * A reading of a Bash command line by its name, walked when it is asked for. The walk throws where the line exceeds
 * what the call stack or a string holds (`engineLimit`), and stops at a bound of the readings' meter: what it gives
 * is then only a part, which no guard may take for the line (`limitReached`).
 */
export interface LineReading {
  readonly name: 'possible' | 'written';
  readonly read: Function.LazyArg<ScreenedLine>;
}

/**
 * The two readings of a Bash command line.
 */
interface ScreenedReadings {
  /**
   * The line through the shells it may leave (`possibleWalk`): where a part of it may not run, a variable is declared
   * or handed to a child shell, a command counts once for each folder it may run in. A guard that must not miss a
   * command refuses what either reading finds: this one alone may leave out a command the line as written runs.
   */
  readonly possible: LineReading;
  /**
   * The line as it is written, every part of it run (`commandLineWalk`).
   */
  readonly written: LineReading;
}

/**
 * The readings of a Bash command line by `@microeinhundert/harness-kit-shell-syntax` from the given start, parsed once:
 * the commands it would run, in the order written, substitutions and the scripts of wrappers (`sh -c`, `eval`, a
 * heredoc into a shell) included, a heredoc's body fed to another program and any quoted text excluded. Backticks read
 * as text, so backticked prose in a commit message stays inert. A line the parser cannot read completely, or that runs
 * a script it can read only in part, gives the commands of what it recovered, and says so. The parse and both walks
 * take their work from the one `meter`.
 */
export const screenedReadings = (commandLine: string, start: Location, meter: Meter): ScreenedReadings => {
  const result = parse(commandLine, {
    backticks: 'text',
    meter,
  });

  return {
    possible: {
      name: 'possible',
      read: () => {
        return screenedWalk(possibleWalk(result.script, start, meter), result);
      },
    },
    written: {
      name: 'written',
      read: () => {
        const { end, ...walk } = commandLineWalk(result.script, start, meter);

        return screenedWalk(
          {
            ...walk,
            ends: [end],
          },
          result,
        );
      },
    },
  };
};

/**
 * A Bash command line as it is written, as {@link screenedReadings} reads it, whatever that costs. It throws, as every
 * walk does, where the line exceeds a limit: the Policy that reads it then answers by its fail mode, with the error
 * named.
 */
export const screenedLine = (commandLine: string, start: Location): ScreenedLine => {
  return screenedReadings(commandLine, start, unboundedMeter()).written.read();
};

/**
 * The commands a Bash command line would run, in the order written, as {@link screenedLine} reads them.
 */
export const screenedCommands = (commandLine: string, start: Location): readonly ScreenedCommand[] => {
  return screenedLine(commandLine, start).commands;
};
