import type { Function, MutableList, MutableRef, Option, Predicate } from 'effect';
import type { ChildProcess } from 'effect/process';

import type { DerivedScript, FileRedirection, Invocation, Location, WalkedWord, Wrapper } from '#src/features/invocation/model/invocation.ts';
import type { Shell } from '#src/features/invocation/model/shell-state.ts';
import type { Unwrapped } from '#src/features/invocation/model/unwrapped.ts';
import type { VariableLookup } from '#src/features/invocation/model/word-value.ts';
import type { ParseStop } from '#src/features/syntax/model/parse-result.ts';
import type { Span } from '#src/features/syntax/model/span.ts';
import type { AndOr, Command, FunctionDefinition, Heredoc, Pipeline, Script, SimpleCommand, Subshell, Word } from '#src/features/syntax/model/syntax-tree.ts';
import type { Meter } from '#src/features/syntax/model/work-meter.ts';

/**
 * The shells a part of a line may leave: those where it succeeded and where it failed, which an `&&` and an `||` after
 * it run in, those the next statement starts from, and those an `&&` after it leaves as they are, since the part may
 * have failed there without a change.
 */
export interface Outcome {
  readonly after: readonly Shell[];
  readonly failed: readonly Shell[];
  readonly skipping: readonly Shell[];
  readonly succeeded: readonly Shell[];
}

/**
 * The outcome of a part that leaves the same shells whether it succeeded or failed.
 */
export const settled = (shells: readonly Shell[]): Outcome => {
  return {
    after: shells,
    failed: shells,
    skipping: shells,
    succeeded: shells,
  };
};

/**
 * The outcome of a part that moves the shell, to the shells after it, or fails in the given ones: a line that goes on
 * with `&&` means it to succeed, so none skips what follows.
 */
export const moved = (after: readonly Shell[], failed: readonly Shell[]): Outcome => {
  return {
    after,
    failed,
    skipping: [],
    succeeded: after,
  };
};

/**
 * A compound command whose scripts run in the current shell.
 */
export type CurrentShellCompound = Exclude<Command, FunctionDefinition | SimpleCommand | Subshell>;

/**
 * The value of a word a command is given as an argument, or that names a folder or a file; none where the walk cannot
 * know it.
 */
export type ArgumentReader = (word: Word) => Option.Option<string>;

/**
 * A call of a builtin: its name, its argument words, their texts, how a word and the variables read there, what it
 * stands behind (`command`) and the walk that came to it.
 */
export interface BuiltinCall {
  readonly args: readonly Word[];
  readonly argumentOf: ArgumentReader;
  readonly lookup: VariableLookup;
  readonly program: string;
  readonly texts: readonly string[];
  readonly walk: Walk;
  readonly wrappers: readonly Wrapper[];
}

/**
 * The environment a command gives the script it runs beside what the shell holds: its `NAME=value` prefixes and those
 * of its wrappers (`env NAME=value`), none for a value the walk cannot know.
 */
export type GivenEnvironment = {
  readonly [name in string]: Option.Option<string>;
};

/**
 * What a command gives the script it runs, read when a reading asks for it: the line as written never does.
 */
type Given = Function.LazyArg<GivenEnvironment>;

/**
 * What a command hands a script it runs, from a string (`D=/srv sh -c …`) or from its input (`echo … | D=/srv sh`).
 */
export interface ScriptStart {
  /**
   * The folder the command runs in, where the walk knows it.
   */
  readonly folder: Option.Option<string>;
  readonly given: Given;
}

/**
 * A command found behind some wrappers, with the words it runs.
 */
export interface Stage extends ScriptStart {
  readonly argv: readonly string[];
  readonly command: ChildProcess.StandardCommand;
  /**
   * The span of the command, in the text of the script that holds it.
   */
  readonly span: Span;
  /**
   * The values of `argv`, where the walk knows them.
   */
  readonly values: readonly Option.Option<string>[];
  readonly words: readonly WalkedWord[];
  readonly wrappers: readonly Wrapper[];
}

/**
 * Something a walk found, with its place in the line: the same for what one command or redirection gives from every
 * shell it runs in, in a script a wrapper runs too, and another for every other.
 */
export interface Placed<Value> {
  readonly place: string;
  readonly value: Value;
}

/**
 * A stage as the walk found it: behind the wrappers of the walk and its own, and whether it runs on a remote host.
 */
export interface FoundStage {
  readonly remote: boolean;
  readonly stage: Stage;
  readonly wrappers: readonly Wrapper[];
}

/**
 * How the words of a command and the body of a heredoc read as text.
 */
export interface TextReader {
  readonly bodyText: (heredoc: Heredoc) => Option.Option<string>;
  /**
   * Whether `echo` or `printf` prints its arguments as the line writes them.
   */
  readonly printsPlainly: (program: string, args: readonly string[]) => boolean;
  readonly wordText: (word: Word) => string;
}

/**
 * How a walk reads what a command line does to the shell it runs in. Every step takes and gives the shells the line may
 * be in, so that one traversal (`invocations.ts`) serves a reading that follows one shell, the line as it is written
 * (`written-reading.ts`), one that follows the shells the line may leave (`possible-reading.ts`), and one that says of
 * them only what is certain (`certain-reading.ts`). A step that walks parts of the line does so with the walk's own
 * functions rather than with one made for the call, which would add a frame to the call stack for every level a line
 * nests.
 */
export interface Reading {
  /**
   * The shells after a builtin that may change the shell in place, or the shell alone for any other command.
   */
  readonly afterBuiltin: (shell: Shell, call: BuiltinCall) => readonly Shell[];
  readonly afterCompound: (command: CurrentShellCompound, shells: readonly Shell[], walk: Walk) => Outcome;
  /**
   * The shells after a function definition, whose body it walks apart from them.
   */
  readonly afterDefinition: (definition: FunctionDefinition, shells: readonly Shell[], walk: Walk) => readonly Shell[];
  readonly afterList: (list: AndOr, shells: readonly Shell[], walk: Walk) => Outcome;
  /**
   * The shells after a pipe, given those before it and those its last command leaves, which some shells run in place.
   */
  readonly afterPipe: (shells: readonly Shell[], last: readonly Shell[], walk: Walk) => readonly Shell[];
  /**
   * The shells after something the walk cannot read ran in the shell: a script it sources, a function that moves.
   */
  readonly afterUnread: (shell: Shell, walk: Walk) => readonly Shell[];
  /**
   * The value of a word as an argument in a shell, where the reading knows it.
   */
  readonly argumentValue: (word: Word, lookup: VariableLookup, shell: Shell) => Option.Option<string>;
  /**
   * The value an assignment (`NAME=value`) gives its variable, where the reading knows it.
   */
  readonly assignedValue: (word: Word, lookup: VariableLookup) => Option.Option<string>;
  /**
   * The shell a child shell (`sh -c`, a script fed to a shell) starts in.
   */
  readonly childShell: (shell: Shell, start: ScriptStart) => Shell;
  /**
   * Whether a script the parser read only in part leaves the current shell unread, and is told of on a remote host too;
   * else it is taken to run as far as it was read, and one on a remote host is passed over.
   */
  readonly doubtsPartial: boolean;
  /**
   * Whether a program of the current shell ends it, so that nothing after it runs there; the walk then leaves out the
   * command itself too.
   */
  readonly endsShell: Predicate.Predicate<string>;
  /**
   * The shell an `eval` in the current shell runs its script in.
   */
  readonly evalShell: (shell: Shell, start: ScriptStart) => Shell;
  /**
   * The shell once it expanded the words of a command, which may assign (`${name:=default}`).
   */
  readonly expandedShell: (shell: Shell, command: SimpleCommand, lookup: VariableLookup) => Shell;
  /**
   * Whether a wrapper of a command names a folder in a form the walk does not read.
   */
  readonly hidesFolder: Predicate.Predicate<Unwrapped>;
  /**
   * Whether a program of the current shell may do to it what the walk does not read, by the text of its word.
   */
  readonly isUnread: Predicate.Predicate<string>;
  /**
   * Whether a wrapper runs what it wraps in the current shell, by its program.
   */
  readonly sharesShell: Predicate.Predicate<string>;
  readonly textReader: (lookup: VariableLookup, shell: Shell) => TextReader;
}

/**
 * The state of a walk through a command line that stays the same as it goes: where the line started, how it reads what
 * the line does to the shell, how to walk a nested script and a pipeline, what the reading may still cost, what it
 * found so far, and, inside a script a wrapper runs, the wrappers around it, the segment of the original line it comes
 * from and whether it runs on a remote host, where no folder of this one applies.
 */
export interface Walk {
  readonly derived: MutableList.MutableList<DerivedScript>;
  readonly found: MutableList.MutableList<Invocation>;
  readonly location: Location;
  /**
   * What the reading may still cost (`walk-costs.ts`), the parses of derived scripts included.
   */
  readonly meter: Meter;
  /**
   * Whether the parser read a script a wrapper runs only in part; one on a remote host counts where the reading says so
   * (`doubtsPartial`).
   */
  readonly partial: MutableRef.MutableRef<boolean>;
  /**
   * The place of the script the walk is in, which starts that of everything it finds there.
   */
  readonly place: string;
  readonly reading: Reading;
  readonly redirected: MutableList.MutableList<Placed<FileRedirection>>;
  readonly remote: boolean;
  readonly segment: Option.Option<Span>;
  /**
   * Every command it found, those of a pipe one by one, each from every shell it runs in.
   */
  readonly stages: MutableList.MutableList<Placed<FoundStage>>;
  /**
   * Why the parses of the scripts that count for `partial` stopped before their end.
   */
  readonly stops: MutableList.MutableList<ParseStop>;
  /**
   * The shells the walk told apart from others before, whose hashes stay with them.
   */
  readonly told: WeakSet<Shell>;
  readonly walkPipeline: (pipeline: Pipeline, shells: readonly Shell[], walk: Walk) => Outcome;
  readonly walkScript: (script: Script, shells: readonly Shell[], walk: Walk) => Outcome;
  readonly wrappers: readonly Wrapper[];
}
