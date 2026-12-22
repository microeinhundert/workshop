import type { Option, Predicate } from 'effect';

import type { Shell } from '#src/features/invocation/model/shell-state.ts';
import type { VariableLookup } from '#src/features/invocation/model/word-value.ts';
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
 * of its wrappers (`env NAME=value`), a value the walk cannot know as its source text.
 */
export type GivenEnvironment = {
  readonly [name in string]: string;
};

/**
 * How the words of a command and the body of a heredoc read as text.
 */
export interface TextReader {
  readonly bodyText: (heredoc: Heredoc) => Option.Option<string>;
  readonly wordText: (word: Word) => string;
}

/**
 * Walks a script from each of the given shells.
 */
export type ScriptWalker = (script: Script, shells: readonly Shell[]) => Outcome;

/**
 * Walks a pipeline from each of the given shells.
 */
export type PipelineWalker = (pipeline: Pipeline, shells: readonly Shell[]) => Outcome;

/**
 * How a walk reads what a command line does to the shell it runs in. Every step takes and gives the shells the line may
 * be in, so that one traversal (`invocations.ts`) serves a reading that follows one shell, the line as it is written
 * (`written-reading.ts`), and one that follows every shell the line may leave (`possible-reading.ts`).
 */
export interface Reading {
  /**
   * The shells after a builtin that may change the shell in place, or the shell alone for any other command.
   */
  readonly afterBuiltin: (shell: Shell, call: BuiltinCall) => readonly Shell[];
  readonly afterCompound: (command: CurrentShellCompound, shells: readonly Shell[], walkScript: ScriptWalker) => Outcome;
  readonly afterList: (list: AndOr, shells: readonly Shell[], walkPipeline: PipelineWalker) => Outcome;
  /**
   * The shells after something the walk cannot read ran in the shell: a script it sources, a function that moves.
   */
  readonly afterUnread: (shell: Shell) => readonly Shell[];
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
  /**
   * The most commands the walk finds before it stops parsing the scripts wrappers run, each of which it walks from
   * every shell: past it, the line counts as read in part.
   */
  readonly mostCommands: number;
  readonly textReader: (lookup: VariableLookup) => TextReader;
}
