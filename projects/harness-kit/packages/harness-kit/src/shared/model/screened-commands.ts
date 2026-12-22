import { commandLineWalk, type Invocation, type Location, parse, type PossibleWalk, possibleWalk, type Span, type Wrapper } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Function, Option, Predicate, Record, Result } from 'effect';
import type { ChildProcess } from 'effect/process';

import { commandArgv, standardCommands } from '#src/shared/model/command-words.ts';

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
 * A Bash command line as a guard reads it: the commands it would run, whether the parser read all of it, the folders it
 * may leave the shell in, where the next call starts (none for one the parser cannot follow), and the files its local
 * redirections open, as absolute paths, where the parser knows them.
 */
export interface ScreenedLine {
  readonly commands: readonly ScreenedCommand[];
  readonly complete: boolean;
  readonly ends: readonly Option.Option<string>[];
  readonly files: readonly string[];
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
 * What one walk of a line found, as a guard reads it; `parsed` tells whether the parser read all of the line itself.
 */
const screenedWalk = (walk: PossibleWalk, parsed: boolean): ScreenedLine => {
  return {
    commands: Array.flatMap(walk.invocations, screenedOf),
    complete: parsed && !walk.partial,
    ends: walk.ends,
    files: Array.filterMap(walk.redirections, ({ path, remote }) => {
      return Result.fromOption(
        Option.filter(path, () => {
          return !remote;
        }),
        Function.constVoid,
      );
    }),
  };
};

/**
 * A Bash command line parsed for a guard. Backticks read as text, so backticked prose in a commit message stays inert.
 */
const parsedLine = (commandLine: string) => {
  return parse(commandLine, {
    backticks: 'text',
  });
};

/**
 * A Bash command line read by `@microeinhundert/harness-kit-shell-syntax` from the given start: the commands it would
 * run, in the order written, substitutions and the scripts of wrappers (`sh -c`, `eval`, a heredoc into a shell)
 * included, a heredoc's body fed to another program and any quoted text excluded. It reads the line as it is written,
 * every part of it run. A line the parser cannot read completely, or that runs a script it can read only in part, gives
 * the commands of what it recovered, and says so.
 */
export const screenedLine = (commandLine: string, start: Location): ScreenedLine => {
  const result = parsedLine(commandLine);
  const { end, ...walk } = commandLineWalk(result.script, start);

  return screenedWalk(
    {
      ...walk,
      ends: [end],
    },
    Predicate.isTagged(result, 'Parsed'),
  );
};

/**
 * A Bash command line read through every shell it may leave (`possibleWalk`): where a part of it may not run, a
 * variable is declared or handed to a child shell, a command counts once for each folder it may run in. A guard that
 * must not miss a command refuses what {@link screenedLine} finds or this finds: read alone, it may leave out a command
 * the line as written runs.
 */
export const possiblyScreenedLine = (commandLine: string, start: Location): ScreenedLine => {
  const result = parsedLine(commandLine);

  return screenedWalk(possibleWalk(result.script, start), Predicate.isTagged(result, 'Parsed'));
};

/**
 * The commands a Bash command line would run, in the order written, as {@link screenedLine} reads them.
 */
export const screenedCommands = (commandLine: string, start: Location): readonly ScreenedCommand[] => {
  return screenedLine(commandLine, start).commands;
};
