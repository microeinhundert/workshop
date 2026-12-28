import { Array, Function, MutableList, MutableRef, Option, Predicate, Result, Schema, String } from 'effect';
import type { ChildProcess } from 'effect/process';

import type { FileRedirection, WalkedWord, Wrapper } from '#src/features/invocation/model/invocation.ts';
import { resolveFrom } from '#src/features/invocation/model/path-resolution.ts';
import { type Outcome, type Placed, settled, type Stage, type Walk } from '#src/features/invocation/model/reading.ts';
import type { Shell } from '#src/features/invocation/model/shell-state.ts';
import { affordsPaths, affordsScript } from '#src/features/invocation/model/walk-costs.ts';
import type { VariableLookup } from '#src/features/invocation/model/word-value.ts';
import { parse } from '#src/features/parser/model/parse.ts';
import type { ParseResult } from '#src/features/syntax/model/parse-result.ts';
import type { Span } from '#src/features/syntax/model/span.ts';
import { type AnyRedirection, Redirection, type Script } from '#src/features/syntax/model/syntax-tree.ts';
import { wordText } from '#src/features/syntax/model/word-text.ts';

/**
 * A script a wrapper runs from a string or its input: its text, the span of the command that holds it, its place among
 * the scripts of the text that holds it, the wrappers that led to it, and whether it runs on a remote host
 * (`ssh host …`).
 */
interface Derivation {
  readonly place: string;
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
 * The place of what stands at a span of the script the walk is in: where the script stands, then where it starts there,
 * at which no other command and no other redirection does.
 */
const placeAt = ({ place }: Walk, { start }: Span) => {
  return `${place}/${start}`;
};

/**
 * Records a command of the line by its place, with the wrappers of the walk around its own.
 */
export const noteStage = (walk: Walk, stage: Stage) => {
  MutableList.append(walk.stages, {
    place: placeAt(walk, stage.span),
    value: {
      remote: walk.remote,
      stage,
      wrappers: [...walk.wrappers, ...stage.wrappers],
    },
  });
};

/**
 * Records a command the line runs, with the wrappers of the walk around its own, its segment, and whether it runs on a
 * remote host: every command of a script `ssh host` or `parallel -S host` runs does, since both always hand their words
 * to a script the walk parses again.
 */
export const emit = (walk: Walk, { command, values, words, wrappers }: Found, span: Span) => {
  MutableList.append(walk.found, {
    command,
    remote: walk.remote,
    segment: Option.getOrElse(walk.segment, Function.constant(span)),
    values,
    words,
    wrappers: [...walk.wrappers, ...wrappers],
  });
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
 * The walk inside a script a wrapper runs: behind the wrappers that led to it, with the segment of the command that
 * holds it.
 */
const derivedWalk = (walk: Walk, { place, remote, span, wrappers }: Omit<Derivation, 'text'>): Walk => {
  return {
    ...walk,
    place: String.concat(placeAt(walk, span), place),
    remote: walk.remote || remote,
    segment: Option.orElse(walk.segment, () => {
      return Option.some(span);
    }),
    wrappers: [...walk.wrappers, ...wrappers],
  };
};

/**
 * Records a script a wrapper runs, given the walk inside it; and, where the parser read it only in part, that it did
 * and why its parse stopped where it did, of a script on a remote host only for a reading that is told of one
 * (`doubtsPartial`).
 */
const noteDerived = ({ derived, partial, reading, remote, stops, wrappers }: Walk, parsed: ParseResult) => {
  MutableList.append(derived, {
    remote,
    script: parsed.script,
    wrappers,
  });

  const isPassedOver = remote && !reading.doubtsPartial;

  if (isPassedOver || !Predicate.isTagged(parsed, 'Partial')) {
    return;
  }

  MutableRef.set(partial, true);
  MutableList.appendAll(stops, Option.toArray(parsed.stop));
};

/**
 * Walks a script a wrapper runs from a string or its input, parsed again, behind the wrappers that led to it and with
 * the segment of the command that holds it; gives the shells after it, which the caller keeps for a script that runs in
 * the current shell (`eval`). Its parse takes from the walk's meter, past which it is left unread.
 */
export const walkDerived = (walk: Walk, shell: Shell, { place, remote, span, text, wrappers }: Derivation): Outcome => {
  if (!affordsScript(walk)) {
    return settled([shell]);
  }

  const parsed = parse(text, {
    backticks: 'substitution',
    meter: walk.meter,
  });

  const inner = derivedWalk(walk, {
    place,
    remote,
    span,
    wrappers,
  });

  noteDerived(inner, parsed);

  const outcome = walk.walkScript(parsed.script, [shell], inner);

  if (Predicate.isTagged(parsed, 'Partial') && walk.reading.doubtsPartial) {
    return settled(walk.reading.afterUnread(shell, walk));
  }

  return outcome;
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
 * Whether a redirection names a file, unlike a heredoc or a here-string.
 */
const isFileRedirection = Schema.is(Redirection);

/**
 * Records the file redirections of a command (heredocs and here-strings open no file), each with the file it names
 * from the shell's folder; on a remote host none names a file here.
 */
export const recordRedirections = (walk: Walk, redirections: readonly AnyRedirection[], { lookup, shell }: { readonly lookup: VariableLookup; readonly shell: Shell }) => {
  if (!affordsPaths(walk, shell, redirections.length)) {
    return;
  }

  const folder = walk.remote ? Option.none<string>() : shell.cwd;

  const found = Array.filterMap(redirections, (redirection) => {
    if (!isFileRedirection(redirection)) {
      return Result.failVoid;
    }

    const value = walk.reading.argumentValue(redirection.target, lookup, shell);

    const recorded: Placed<FileRedirection> = {
      place: placeAt(walk, redirection.span),
      value: {
        folder,
        path: redirectedFile(redirection, folder, value),
        redirection,
        remote: walk.remote,
        target: Option.getOrElse(value, () => {
          return wordText(redirection.target);
        }),
      },
    };

    return Result.succeed(recorded);
  });

  MutableList.appendAll(walk.redirected, found);
};
