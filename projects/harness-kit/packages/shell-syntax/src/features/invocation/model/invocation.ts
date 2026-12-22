import { type Option, Schema } from 'effect';
import type { ChildProcess } from 'effect/process';

import type { ParseStop } from '#src/features/syntax/model/parse-result.ts';
import type { Span } from '#src/features/syntax/model/span.ts';
import type { Redirection, Script } from '#src/features/syntax/model/syntax-tree.ts';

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
  /**
   * Whether it runs on a remote host, as a command of the script `ssh host …` or `parallel -S host …` runs, which tells
   * it from a local command whose folder the walk lost (`cd "$(…)"`): both have no `cwd`.
   */
  readonly remote: boolean;
  readonly segment: Span;
  /**
   * The values of the program and arguments of each command, one list per command of a pipe in order, as the command's
   * `args` hold them but with the variables the walk knows and a leading `~` expanded (`git -C "$D"` after `D=/srv`
   * gives `/srv`); none for a word whose value it cannot know (`$(…)`, a variable it does not know).
   */
  readonly values: readonly (readonly Option.Option<string>[])[];
  /**
   * The words the line wrote for the command, every command of a pipe in order, wrappers' included, each with whether
   * it expands: the command's `args` hold their text with the quotes removed, which cannot tell `'$X'` from `$X`.
   */
  readonly words: readonly WalkedWord[];
  readonly wrappers: readonly Wrapper[];
}

/**
 * A word of a command as the walk read it: its text with the quotes removed, and whether it holds an expansion or a
 * substitution (`$X`, `$(…)`, a backtick), which the shell replaces, or none, which it passes on as that text (`'$X'`,
 * `\$X`).
 */
export interface WalkedWord {
  readonly expands: boolean;
  readonly text: string;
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

/**
 * A redirection of a file descriptor to or from a file, as a command line would open it: the redirection itself, its
 * target as text with the variables the walk knows expanded (else as written, `$UNKNOWN/out`), the folder its command
 * runs in when the walk knows it (none on a remote host), and the absolute path of the file when the walk knows the
 * folder and the target's value. A `>&` or `<&` onto a descriptor (`2>&1`, `>&-`) and a redirection on a remote host
 * name no file here.
 */
export interface FileRedirection {
  readonly folder: Option.Option<string>;
  readonly path: Option.Option<string>;
  readonly redirection: Redirection;
  /**
   * Whether it runs on a remote host (`ssh host …`), which tells it from a local redirection whose folder the walk lost
   * (`cd "$(…)"`): both have no folder.
   */
  readonly remote: boolean;
  readonly target: string;
}

/**
 * A script a wrapper runs from a string or its input, which the walk parsed again (`sh -c`, `eval`, a heredoc,
 * here-string, pipe or process substitution into a shell): its syntax tree, the wrappers that led to it, outermost
 * first, and whether it runs on a remote host (`ssh host …`), where no file of this one is written.
 */
export interface DerivedScript {
  readonly remote: boolean;
  readonly script: Script;
  readonly wrappers: readonly Wrapper[];
}

/**
 * Everything one walk through a command line finds: the commands it would run, the files it redirects and the scripts
 * its wrappers run, parsed again, in the order the walk meets them.
 */
export interface CommandLineWalk {
  readonly derived: readonly DerivedScript[];
  /**
   * The folder the line leaves the shell in, where the next line starts: none once a move went somewhere the walk
   * cannot follow (`cd "$(…)"`, a script it sources, `eval` of a string it cannot read, a function the line defined
   * that moves) and no later move named a folder again. A move behind `eval` or `command`, and a `builtin cd`, counts;
   * a subshell, `sh -c`, a command sent to the background and a script on a remote host leave it where it was.
   */
  readonly end: Option.Option<string>;
  /**
   * The commands it would run.
   */
  readonly invocations: readonly Invocation[];
  /**
   * Whether the walk read the line only in part: it holds a script a wrapper runs here (`sh -c`, `eval`, a heredoc into
   * a shell), not on a remote host, that the parser reads only in part. A walk that reached a bound of its meter does
   * not say so here: the meter does (`limitReached`).
   */
  readonly partial: boolean;
  readonly redirections: readonly FileRedirection[];
  /**
   * Why the parse of each such script that stopped before its end did: what the script runs is then not among what the
   * walk found, though the rest of the line is.
   */
  readonly stops: readonly ParseStop[];
}

/**
 * What a walk through the shells a command line may leave finds (`possibleWalk`): as `CommandLineWalk`, with a
 * command, redirection or script given once for each shell it may run in, and the folders the line may leave the shell
 * in, each once, none for one the walk cannot follow.
 */
export interface PossibleWalk extends Omit<CommandLineWalk, 'end'> {
  readonly ends: readonly Option.Option<string>[];
}
