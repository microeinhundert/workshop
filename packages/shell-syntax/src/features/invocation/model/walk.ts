import { Array, Function, MutableRef, Option } from 'effect';
import type { ChildProcess } from 'effect/process';

import type { Invocation, Location, Wrapper } from '#src/features/invocation/model/invocation.ts';
import type { Shell } from '#src/features/invocation/model/shell-state.ts';
import { parse } from '#src/features/parser/model/parse.ts';
import type { Span } from '#src/features/syntax/model/span.ts';
import type { Script } from '#src/features/syntax/model/syntax-tree.ts';

/**
 * The state of a walk through a command line that stays the same as it goes: where the line started, the invocations
 * found so far, how to walk a nested script, and, inside a script a wrapper runs, the wrappers around it, the segment
 * of the original line it comes from and whether it runs on a remote host, where no folder of this one applies.
 */
export interface Walk {
  readonly found: MutableRef.MutableRef<readonly Invocation[]>;
  readonly location: Location;
  readonly remote: boolean;
  readonly segment: Option.Option<Span>;
  readonly walkScript: (script: Script, shell: Shell, walk: Walk) => Shell;
  readonly wrappers: readonly Wrapper[];
}

/**
 * A command found behind some wrappers, with the words it runs.
 */
export interface Stage {
  readonly argv: readonly string[];
  readonly command: ChildProcess.StandardCommand;
  readonly wrappers: readonly Wrapper[];
}

/**
 * A script a wrapper runs from a string or its input: its text, the span of the command that holds it, the wrappers
 * that led to it, and whether it runs on a remote host (`ssh host …`).
 */
export interface Derivation {
  readonly remote: boolean;
  readonly span: Span;
  readonly text: string;
  readonly wrappers: readonly Wrapper[];
}

/**
 * A command the walk found, a pipe of commands included, with the wrappers it hides behind.
 */
export interface Found {
  readonly command: ChildProcess.Command;
  readonly wrappers: readonly Wrapper[];
}

/**
 * Records a command the line runs, with the wrappers of the walk around its own, and its segment.
 */
export const emit = (walk: Walk, { command, wrappers }: Found, span: Span) => {
  MutableRef.update(
    walk.found,
    Array.append({
      command,
      segment: Option.getOrElse(walk.segment, Function.constant(span)),
      wrappers: [...walk.wrappers, ...wrappers],
    }),
  );
};

/**
 * Walks scripts that run in a subshell of their own, such as substitutions, which leave the shell as it was.
 */
export const walkApart = (walk: Walk, scripts: readonly Script[], shell: Shell) => {
  Array.forEach(scripts, (script) => {
    walk.walkScript(script, shell, walk);
  });
};

/**
 * Walks a script a wrapper runs from a string or its input, parsed again, behind the wrappers that led to it and with
 * the segment of the command that holds it.
 */
export const walkDerived = (walk: Walk, shell: Shell, { remote, span, text, wrappers }: Derivation) => {
  walk.walkScript(parse(text).script, shell, {
    ...walk,
    remote: walk.remote || remote,
    segment: Option.orElse(walk.segment, () => {
      return Option.some(span);
    }),
    wrappers: [...walk.wrappers, ...wrappers],
  });
};
