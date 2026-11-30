import { invocations, type Location, parse, type Span, type Wrapper } from '@studio/shell-syntax';
import { Array, Option, pipe, Predicate, Record, String } from 'effect';
import { ChildProcess } from 'effect/process';

/**
 * One command a screened command line would run, as a guard reads it:
 *
 * - `words`: its program and arguments, as the shell would pass them; a redacted word counts as none.
 * - `cwd`: the folder it runs in, followed through `cd`, `pushd` and `popd`; none where the line moves somewhere the
 *   parser cannot follow.
 * - `environment`: the variables the line gives it (`NAME=value` prefixes, `env`).
 * - `segment`: the span of the pipeline it comes from, in the screened text.
 * - `wrappers`: what it hides behind (`sudo`, `sh -c`, …), outermost first.
 */
export interface ScreenedCommand {
  readonly cwd: Option.Option<string>;
  readonly environment: {
    readonly [name in string]: string;
  };
  readonly segment: Span;
  readonly words: readonly string[];
  readonly wrappers: readonly Wrapper[];
}

/**
 * The commands of a command, a pipe's commands one by one.
 */
const standardCommands = (command: ChildProcess.Command): readonly ChildProcess.StandardCommand[] => {
  if (ChildProcess.isPipedCommand(command)) {
    return [...standardCommands(command.left), ...standardCommands(command.right)];
  }

  return [command];
};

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
 * The name of a program, without the folder it is named in: `git` for `/usr/bin/git`.
 */
export const programName = (program: string) => {
  return pipe(program, String.split('/'), Array.lastNonEmpty);
};

/**
 * The commands a Bash command line would run, in the order written, read by `@studio/shell-syntax` from the given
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
        words: Array.filter([command.command, ...command.args], Predicate.isString),
        wrappers: invocation.wrappers,
      };
    });
  });
};
