import { invocations, type Location, parse, type Span, type Wrapper } from '@microeinhundert/harness-kit-shell-syntax';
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
 * The commands a Bash command line would run, in the order written, read by `@microeinhundert/harness-kit-shell-syntax` from the given
 * start: substitutions and the scripts of wrappers (`sh -c`, `eval`, a heredoc into a shell) included, a heredoc's body
 * fed to another program and any quoted text excluded. Backticks read as text, so backticked prose in a commit message
 * stays inert. A line the parser cannot read completely gives the commands of what it recovered.
 */
export const screenedCommands = (commandLine: string, start: Location): readonly ScreenedCommand[] => {
  const result = parse(commandLine, {
    backticks: 'text',
  });

  return Array.flatMap(invocations(result.script, start), (invocation) => {
    return Array.map(standardCommands(invocation.command), (command) => {
      return {
        cwd: Option.fromUndefinedOr(command.options.cwd),
        environment: textEnvironment(command),
        segment: invocation.segment,
        words: commandArgv(command),
        wrappers: invocation.wrappers,
      };
    });
  });
};
