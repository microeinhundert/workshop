import { Array, Option } from 'effect';

import { Wrapper } from '#src/features/invocation/model/invocation.ts';

/**
 * How the command a wrapper chain ends in runs: as a command, as a script given as a string (`sh -c`, `eval`, a remote
 * `ssh` command), or as a shell that reads its script from its input (`sh` alone, `bash -s`).
 */
export type Runs = 'command' | 'input' | 'script';

/**
 * A command with its wrappers taken off: the words that run (the program first, or a script's text), how many words
 * the wrappers took, the folder and environment they set, and the wrappers, outermost first.
 */
export interface Unwrapped {
  readonly argv: readonly string[];
  readonly chdir: Option.Option<string>;
  readonly consumed: number;
  readonly env: {
    readonly [name in string]: string;
  };
  readonly extendEnv: boolean;
  readonly remote: boolean;
  readonly runs: Runs;
  readonly wrappers: readonly Wrapper[];
}

/**
 * A command no wrapper has been taken off yet.
 */
export const unwrappedNothing = (argv: readonly string[]): Unwrapped => {
  return {
    argv,
    chdir: Option.none(),
    consumed: 0,
    env: {},
    extendEnv: true,
    remote: false,
    runs: 'command',
    wrappers: [],
  };
};

/**
 * A command after one more wrapper, the first `taken` of its words, is taken off; `inner` holds what the wrapper runs.
 */
export const takeWrapper = (unwrapped: Unwrapped, taken: number, inner: Partial<Unwrapped>): Unwrapped => {
  return {
    ...unwrapped,
    argv: Array.drop(unwrapped.argv, taken),
    consumed: unwrapped.consumed + taken,
    ...inner,
    wrappers: Array.append(
      unwrapped.wrappers,
      Wrapper.make({
        argv: Array.take(unwrapped.argv, taken),
        runs: inner.runs ?? 'command',
      }),
    ),
  };
};
