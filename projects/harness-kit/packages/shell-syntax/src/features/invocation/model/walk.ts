import { Array, Function, MutableRef, Option, Predicate, Result, Schema } from 'effect';
import type { ChildProcess } from 'effect/process';

import type { DerivedScript, FileRedirection, Invocation, Location, WalkedWord, Wrapper } from '#src/features/invocation/model/invocation.ts';
import { type Outcome, type Reading, settled } from '#src/features/invocation/model/reading.ts';
import { resolveFrom, type Shell } from '#src/features/invocation/model/shell-state.ts';
import { type VariableLookup, wordValue } from '#src/features/invocation/model/word-value.ts';
import { parse } from '#src/features/parser/model/parse.ts';
import type { Span } from '#src/features/syntax/model/span.ts';
import { type AnyRedirection, Redirection, type Script } from '#src/features/syntax/model/syntax-tree.ts';
import { wordText } from '#src/features/syntax/model/word-text.ts';

/**
 * The state of a walk through a command line that stays the same as it goes: where the line started, the invocations,
 * file redirections and derived scripts found so far, how it reads what the line does to the shell, how to walk a
 * nested script, and, inside a script a wrapper runs,
 * the wrappers around it, the segment of the original line it comes from and whether it runs on a remote host, where no
 * folder of this one applies.
 */
export interface Walk {
  readonly derived: MutableRef.MutableRef<readonly DerivedScript[]>;
  readonly found: MutableRef.MutableRef<readonly Invocation[]>;
  readonly location: Location;
  /**
   * Whether a script a wrapper runs here, on no remote host, could be read only in part.
   */
  readonly partial: MutableRef.MutableRef<boolean>;
  readonly reading: Reading;
  readonly redirected: MutableRef.MutableRef<readonly FileRedirection[]>;
  readonly remote: boolean;
  readonly segment: Option.Option<Span>;
  readonly walkScript: (script: Script, shells: readonly Shell[], walk: Walk) => Outcome;
  readonly wrappers: readonly Wrapper[];
}

/**
 * A command found behind some wrappers, with the words it runs.
 */
export interface Stage {
  readonly argv: readonly string[];
  readonly command: ChildProcess.StandardCommand;
  /**
   * The values of `argv`, where the walk knows them.
   */
  readonly values: readonly Option.Option<string>[];
  readonly words: readonly WalkedWord[];
  readonly wrappers: readonly Wrapper[];
}

/**
 * A script a wrapper runs from a string or its input: its text, the span of the command that holds it, the wrappers
 * that led to it, and whether it runs on a remote host (`ssh host …`).
 */
interface Derivation {
  readonly remote: boolean;
  readonly span: Span;
  readonly text: string;
  readonly wrappers: readonly Wrapper[];
}

/**
 * A command the walk found, a pipe of commands included, with the wrappers it hides behind.
 */
interface Found {
  readonly command: ChildProcess.Command;
  readonly values: readonly (readonly Option.Option<string>[])[];
  readonly words: readonly WalkedWord[];
  readonly wrappers: readonly Wrapper[];
}

/**
 * Records a command the line runs, with the wrappers of the walk around its own, its segment, and whether it runs on a
 * remote host: every command of a script `ssh host` or `parallel -S host` runs does, since both always hand their words
 * to a script the walk parses again.
 */
export const emit = (walk: Walk, { command, values, words, wrappers }: Found, span: Span) => {
  MutableRef.update(
    walk.found,
    Array.append({
      command,
      remote: walk.remote,
      segment: Option.getOrElse(walk.segment, Function.constant(span)),
      values,
      words,
      wrappers: [...walk.wrappers, ...wrappers],
    }),
  );
};

/**
 * Walks scripts that run in a subshell of their own, such as substitutions, which leave the shells as they were.
 */
export const walkApart = (walk: Walk, scripts: readonly Script[], shells: readonly Shell[]) => {
  Array.forEach(scripts, (script) => {
    walk.walkScript(script, shells, walk);
  });
};

/**
 * Walks a script a wrapper runs, parsed again, from the shell it starts in.
 */
const walkParsed = (walk: Walk, shell: Shell, { remote, span, text, wrappers }: Derivation): Outcome => {
  const parsed = parse(text);
  const script = parsed.script;

  const derivedWrappers = [...walk.wrappers, ...wrappers];
  const derivedRemote = walk.remote || remote;

  if (!derivedRemote && !Predicate.isTagged(parsed, 'Parsed')) {
    MutableRef.set(walk.partial, true);
  }

  MutableRef.update(
    walk.derived,
    Array.append({
      remote: derivedRemote,
      script,
      wrappers: derivedWrappers,
    }),
  );

  return walk.walkScript(script, [shell], {
    ...walk,
    remote: derivedRemote,
    segment: Option.orElse(walk.segment, () => {
      return Option.some(span);
    }),
    wrappers: derivedWrappers,
  });
};

/**
 * Walks a script a wrapper runs from a string or its input, parsed again, behind the wrappers that led to it and with
 * the segment of the command that holds it; gives the shells after it, which the caller keeps for a script that runs in
 * the current shell (`eval`). A script past the most commands of the walk's reading is left unread.
 */
export const walkDerived = (walk: Walk, shell: Shell, derivation: Derivation): Outcome => {
  if (MutableRef.get(walk.found).length < walk.reading.mostCommands) {
    return walkParsed(walk, shell, derivation);
  }

  MutableRef.set(walk.partial, true);

  return settled([shell]);
};

/**
 * The operators that duplicate or close a file descriptor when their target is one.
 */
const DUPLICATING_OPERATORS = ['<&', '>&'];

/**
 * A file descriptor a `>&` or `<&` redirection duplicates or closes (`2>&1`, `>&-`), instead of a file.
 */
const DESCRIPTOR_TARGET = /^(?:\d+|-)$/u;

/**
 * The file a redirection opens from the given folder, when the walk can tell: none onto a descriptor or a target whose
 * value it does not know.
 */
const redirectedFile = (redirection: Redirection, folder: Option.Option<string>, value: Option.Option<string>) => {
  return Option.flatMap(value, (target) => {
    if (Array.contains(DUPLICATING_OPERATORS, redirection.operator) && DESCRIPTOR_TARGET.test(target)) {
      return Option.none();
    }

    return resolveFrom(folder, target);
  });
};

/**
 * Records the file redirections of a command (heredocs and here-strings open no file), each with the file it names
 * from the shell's folder; on a remote host none names a file here.
 */
export const recordRedirections = (walk: Walk, redirections: readonly AnyRedirection[], { lookup, shell }: { readonly lookup: VariableLookup; readonly shell: Shell }) => {
  const folder = walk.remote ? Option.none<string>() : shell.cwd;

  const found = Array.filterMap(redirections, (redirection) => {
    if (!Schema.is(Redirection)(redirection)) {
      return Result.failVoid;
    }

    const value = wordValue(redirection.target, lookup);

    const recorded: FileRedirection = {
      folder,
      path: redirectedFile(redirection, folder, value),
      redirection,
      remote: walk.remote,
      target: Option.getOrElse(value, () => {
        return wordText(redirection.target);
      }),
    };

    return Result.succeed(recorded);
  });

  MutableRef.update(walk.redirected, Array.appendAll(found));
};
