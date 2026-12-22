import { Array, Equal, HashMap, HashSet, Option, pipe } from 'effect';

import type { Walk } from '#src/features/invocation/model/reading.ts';
import type { Shell } from '#src/features/invocation/model/shell-state.ts';
import { affordsShells } from '#src/features/invocation/model/walk-budget.ts';

/**
 * The most shells the walk follows at once: each part of a line that may not run can double them, and past this many
 * the rest are followed as one that knows only what they agree on.
 */
const MOST_SHELLS = 16;

/**
 * A value two shells agree on, or none.
 */
const agreed = <Value>(left: Option.Option<Value>, right: Option.Option<Value>) => {
  return Option.filter(left, () => {
    return Equal.equals(left, right);
  });
};

/**
 * The variables of two shells: those both set to one value with it, every other one unknown.
 */
const agreedVariables = (left: Shell['variables'], right: Shell['variables']): Shell['variables'] => {
  return HashMap.map(HashMap.union(left, right), (_, name) => {
    return agreed(Option.flatten(HashMap.get(left, name)), Option.flatten(HashMap.get(right, name)));
  });
};

/**
 * One shell that stands for two: what they agree on, with every other variable and folder unknown, and every function
 * that moves either of them.
 */
const joined = (left: Shell, right: Shell): Shell => {
  return {
    cwd: agreed(left.cwd, right.cwd),
    locked: HashSet.union(left.locked, right.locked),
    movers: Array.union(left.movers, right.movers),
    previous: agreed(left.previous, right.previous),
    stack: Array.map(left.stack, (folder, index) => {
      return agreed(folder, Option.flatten(Array.get(right.stack, index)));
    }),
    variables: agreedVariables(left.variables, right.variables),
  };
};

/**
 * The shells of every list, each once and at most {@link MOST_SHELLS}.
 */
export const anyOf = (...lists: readonly (readonly Shell[])[]): readonly Shell[] => {
  const shells = Array.dedupe(Array.flatten(lists));
  const [followed, rest] = Array.splitAt(shells, MOST_SHELLS - 1);

  if (!Array.isReadonlyArrayNonEmpty(rest)) {
    return shells;
  }

  return Array.append(followed, Array.reduce(Array.tailNonEmpty(rest), Array.headNonEmpty(rest), joined));
};

/**
 * The shells of every list, as {@link anyOf} gives them, where a walk gathers what the parts of a line leave: what it
 * keeps grows with the line, so it costs the walk's budget, and past it the shells of the first list stand for all.
 */
export const gathered = (walk: Walk, first: readonly Shell[], ...others: readonly (readonly Shell[])[]): readonly Shell[] => {
  if (!affordsShells(walk, Array.flatten([first, ...others]))) {
    return first;
  }

  return anyOf(first, ...others);
};

/**
 * The shell with every variable the line set unknown, as after a script that may have set any of them.
 */
const forgetful = (shell: Shell): Shell => {
  return {
    ...shell,
    variables: HashMap.map(shell.variables, () => {
      return Option.none<string>();
    }),
  };
};

/**
 * The shell as it was, or with every variable the line set unknown: after a change to a variable whose name the walk
 * cannot read.
 */
export const maybeForgetful = (shell: Shell) => {
  return pipe([shell, forgetful(shell)], anyOf);
};
