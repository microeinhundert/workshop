import type { MutableList, MutableRef, Option, Predicate } from 'effect';

import type { DerivedScript, FileRedirection, Invocation, Location, Wrapper } from '#src/features/invocation/model/invocation.ts';
import type { Shell } from '#src/features/invocation/model/shell-state.ts';
import type { VariableLookup } from '#src/features/invocation/model/word-value.ts';
import type { Span } from '#src/features/syntax/model/span.ts';
import type { AndOr, Command, FunctionDefinition, Heredoc, Pipeline, Script, SimpleCommand, Subshell, Word } from '#src/features/syntax/model/syntax-tree.ts';

/**
 * The shells a part of a line may leave: those where it succeeded and where it failed, which an `&&` and an `||` after
 * it run in, and those the next statement starts from.
 */
export interface Outcome {
  readonly after: readonly Shell[];
  readonly failed: readonly Shell[];
  readonly succeeded: readonly Shell[];
}

/**
 * The outcome of a part that leaves the same shells whether it succeeded or failed.
 */
export const settled = (shells: readonly Shell[]): Outcome => {
  return {
    after: shells,
    failed: shells,
    succeeded: shells,
  };
};

/**
 * A compound command whose scripts run in the current shell.
 */
export type CurrentShellCompound = Exclude<Command, FunctionDefinition | SimpleCommand | Subshell>;

/**
 * A call of a builtin: its name, its argument words, their texts and the variables as they read there.
 */
export interface BuiltinCall {
  readonly args: readonly Word[];
  readonly lookup: VariableLookup;
  readonly program: string;
  readonly texts: readonly string[];
}

/**
 * The environment a command gives the script it runs beside what the shell holds: its `NAME=value` prefixes and those
 * of its wrappers (`env NAME=value`), none for a value the walk cannot know.
 */
export type GivenEnvironment = {
  readonly [name in string]: Option.Option<string>;
};

/**
 * How the words of a command and the body of a heredoc read as text.
 */
export interface TextReader {
  readonly bodyText: (heredoc: Heredoc) => Option.Option<string>;
  readonly wordText: (word: Word) => string;
}

/**
 * How a walk reads what a command line does to the shell it runs in. Every step takes and gives the shells the line may
 * be in, so that one traversal (`invocations.ts`) serves a reading that follows one shell, the line as it is written
 * (`written-reading.ts`), and one that follows the shells the line may leave (`possible-reading.ts`). A step that walks
 * parts of the line does so with the walk's own functions rather than with one made for the call, which would add a
 * frame to the call stack for every level a line nests.
 */
export interface Reading {
  /**
   * The shells after a builtin that may change the shell in place, or the shell alone for any other command.
   */
  readonly afterBuiltin: (shell: Shell, call: BuiltinCall) => readonly Shell[];
  readonly afterCompound: (command: CurrentShellCompound, shells: readonly Shell[], walk: Walk) => Outcome;
  readonly afterList: (list: AndOr, shells: readonly Shell[], walk: Walk) => Outcome;
  /**
   * The shells after something the walk cannot read ran in the shell: a script it sources, a function that moves.
   */
  readonly afterUnread: (shell: Shell) => readonly Shell[];
  /**
   * The work a walk may do before it stops, in the units of `walk-budget.ts`.
   */
  readonly budget: number;
  /**
   * The shell a child shell (`sh -c`, a script fed to a shell) starts in.
   */
  readonly childShell: (shell: Shell, given: GivenEnvironment) => Shell;
  /**
   * Whether a program of the current shell ends it, so that nothing after it runs there.
   */
  readonly endsShell: Predicate.Predicate<string>;
  /**
   * The shell an `eval` in the current shell runs its script in.
   */
  readonly evalShell: (shell: Shell, given: GivenEnvironment) => Shell;
  /**
   * The shell once it expanded the words of a command, which may assign (`${name:=default}`).
   */
  readonly expandedShell: (shell: Shell, command: SimpleCommand, lookup: VariableLookup) => Shell;
  readonly textReader: (lookup: VariableLookup) => TextReader;
}

/**
 * The state of a walk through a command line that stays the same as it goes: where the line started, how it reads what
 * the line does to the shell, how to walk a nested script and a pipeline, the work it may still do, what it found so
 * far, and, inside a script a wrapper runs, the wrappers around it, the segment of the original line it comes from and
 * whether it runs on a remote host, where no folder of this one applies.
 */
export interface Walk {
  /**
   * The work the walk may still do (`walk-budget.ts`); below zero once it stopped for want of it.
   */
  readonly budget: MutableRef.MutableRef<number>;
  readonly derived: MutableList.MutableList<DerivedScript>;
  readonly found: MutableList.MutableList<Invocation>;
  readonly location: Location;
  /**
   * Whether the parser read a script a wrapper runs here, on no remote host, only in part.
   */
  readonly partial: MutableRef.MutableRef<boolean>;
  readonly reading: Reading;
  readonly redirected: MutableList.MutableList<FileRedirection>;
  readonly remote: boolean;
  readonly segment: Option.Option<Span>;
  readonly walkPipeline: (pipeline: Pipeline, shells: readonly Shell[], walk: Walk) => Outcome;
  readonly walkScript: (script: Script, shells: readonly Shell[], walk: Walk) => Outcome;
  readonly wrappers: readonly Wrapper[];
}
