import { commandLineWalk, type Location, parse, type Span, type Wrapper } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Option, Predicate, Record } from 'effect';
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
   * Its program and arguments, as the shell would pass them; a redacted word counts as none.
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
 * A Bash command line as a guard reads it: the commands it would run, whether the parser read all of it, and the folder
 * it leaves the shell in, where the next call starts (none where the parser cannot follow it).
 */
export interface ScreenedLine {
  readonly commands: readonly ScreenedCommand[];
  readonly complete: boolean;
  readonly end: Option.Option<string>;
}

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

  const commands = Array.flatMap(walk.invocations, (invocation) => {
    return Array.map(standardCommands(invocation.command), (command): ScreenedCommand => {
      return {
        cwd: Option.fromUndefinedOr(command.options.cwd),
        environment: textEnvironment(command),
        remote: invocation.remote,
        segment: invocation.segment,
        words: commandArgv(command),
        wrappers: invocation.wrappers,
      };
    });
  });

  return {
    commands,
    complete: Predicate.isTagged(result, 'Parsed') && !walk.partial,
    end: walk.end,
  };
};

/**
 * The commands a Bash command line would run, in the order written, as {@link screenedLine} reads them.
 */
export const screenedCommands = (commandLine: string, start: Location): readonly ScreenedCommand[] => {
  return screenedLine(commandLine, start).commands;
};
