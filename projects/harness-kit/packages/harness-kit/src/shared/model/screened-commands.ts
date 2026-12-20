import { commandLineWalk, type Invocation, type Location, parse, type Span, type Wrapper } from '@microeinhundert/harness-kit-shell-syntax';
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
 * A Bash command line as a guard reads it: the commands it would run, whether the parser read all of it, the folder it
 * leaves the shell in, where the next call starts (none where the parser cannot follow it), and the files its local
 * redirections open, as absolute paths, where the parser knows them.
 */
export interface ScreenedLine {
  readonly commands: readonly ScreenedCommand[];
  readonly complete: boolean;
  readonly end: Option.Option<string>;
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
 * A Bash command line read by `@microeinhundert/harness-kit-shell-syntax` from the given start: the commands it would
 * run, in the order written, substitutions and the scripts of wrappers (`sh -c`, `eval`, a heredoc into a shell)
 * included, a heredoc's body fed to another program and any quoted text excluded. Backticks read as text, so backticked
 * prose in a commit message stays inert. A line the parser cannot read completely, or that runs a script it can read
 * only in part, gives the commands of what it recovered, and says so.
 */
export const screenedLine = (commandLine: string, start: Location): ScreenedLine => {
  const result = parse(commandLine, {
    backticks: 'text',
  });

  const walk = commandLineWalk(result.script, start);

  return {
    commands: Array.flatMap(walk.invocations, screenedOf),
    complete: Predicate.isTagged(result, 'Parsed') && !walk.partial,
    end: walk.end,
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
 * The commands a Bash command line would run, in the order written, as {@link screenedLine} reads them.
 */
export const screenedCommands = (commandLine: string, start: Location): readonly ScreenedCommand[] => {
  return screenedLine(commandLine, start).commands;
};
