import { Array, Function, Option, pipe, Predicate } from 'effect';

import { displayCommand, standardCommands } from '#src/features/invocation/model/command-rendering.ts';
import type { Location } from '#src/features/invocation/model/invocation.ts';
import { invocations } from '#src/features/invocation/model/invocations.ts';
import { parse, type ParseOptions } from '#src/features/parser/model/parse.ts';

/**
 * Where the command lines of the tests start: a repository checkout, with a home folder and a project folder in the
 * environment.
 */
export const TEST_LOCATION: Location = {
  cwd: '/work/repo',
  environment: {
    CLAUDE_PROJECT_DIR: '/work/repo',
    HOME: '/home/agent',
  },
};

/**
 * An invocation as a test reads it: the command line it runs, the folder of its first command (`?` when the walk cannot
 * tell), and its wrappers, each as the words it was written with and how it runs what it wraps.
 */
export interface InvocationSummary {
  readonly command: string;
  readonly cwd: string;
  readonly wrappers: readonly string[];
}

/**
 * The invocations of a command line started at `TEST_LOCATION`, summarized.
 */
export const summarize = (source: string, options?: ParseOptions): readonly InvocationSummary[] => {
  return Array.map(invocations(parse(source, options).script, TEST_LOCATION), ({ command, wrappers }) => {
    return {
      command: displayCommand(command),
      cwd: pipe(
        command,
        standardCommands,
        Array.head,
        Option.flatMap((first) => {
          return Option.fromNullishOr(first.options.cwd);
        }),
        Option.getOrElse(Function.constant('?')),
      ),
      wrappers: Array.map(wrappers, ({ argv, runs }) => {
        return `${runs}: ${Array.join(argv, ' ')}`;
      }),
    };
  });
};

/**
 * The words of every command a command line runs, a pipe's commands one by one.
 */
export const argvsOf = (source: string): readonly (readonly string[])[] => {
  return Array.flatMap(invocations(parse(source).script, TEST_LOCATION), ({ command }) => {
    return Array.map(standardCommands(command), (standard) => {
      return [standard.command, ...Array.filter(standard.args, Predicate.isString)];
    });
  });
};
