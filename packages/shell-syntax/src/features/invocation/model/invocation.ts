import { Schema } from 'effect';
import type { ChildProcess } from 'effect/process';

import type { Span } from '#src/features/syntax/model/span.ts';

/**
 * A wrapper a command hides behind, unwrapped: its own words (`sudo -u root`, `sh -c`, `ssh host`), and how it runs
 * what it wraps: the rest of its words as a command (`sudo`, `env`, `timeout 5`, `xargs`), a string as a shell script
 * (`sh -c`, `eval`, `ssh host`), or a script a shell reads as its input (a pipe, a heredoc, a here-string or a process
 * substitution into `sh`).
 */
export class Wrapper extends Schema.TaggedClass<
  Wrapper,
  {
    readonly brand: unique symbol;
  }
>()('Wrapper', {
  argv: Schema.Array(Schema.String),
  runs: Schema.Literals(['command', 'script', 'input']),
}) {}

/**
 * A command a shell command line would run: a `ChildProcess.StandardCommand`, or a `ChildProcess.PipedCommand` for a
 * pipe of commands, with the wrappers it was found behind, outermost first, and the span of the segment of the text it
 * comes from. Its folder is the command's `cwd`, left out when the line moves it somewhere the parser cannot follow
 * (`cd "$(…)"`, a remote host); its environment is the command's `env`, from `NAME=value` prefixes and `env`.
 */
export interface Invocation {
  readonly command: ChildProcess.Command;
  readonly segment: Span;
  readonly wrappers: readonly Wrapper[];
}

/**
 * Where a command line starts: the folder it runs in, and the environment its variables (`$HOME`, `$PWD`) read.
 */
export interface Location {
  readonly cwd: string;
  readonly environment: {
    readonly [name in string]: string;
  };
}
