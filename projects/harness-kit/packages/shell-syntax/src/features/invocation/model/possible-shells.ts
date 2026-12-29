import { Array, Equal, HashMap, HashSet, Option, pipe } from 'effect';

import type { Walk } from '#src/features/invocation/model/reading.ts';
import type { Shell } from '#src/features/invocation/model/shell-state.ts';
import { affordsJoining, affordsTelling } from '#src/features/invocation/model/walk-costs.ts';

/**
 * The most shells the walk follows at once: each part of a line that may not run can double them, and past this many
 * the rest are followed as one that knows only what they agree on.
 */
const MOST_SHELLS = 16;

/**
 * A value two shells agree on, or none.
 */
export const agreed = <Value>(left: Option.Option<Value>, right: Option.Option<Value>) => {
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
 * One shell that stands for two: what they agree on, with every other
 * variable and folder unknown, and every function that moves either of them.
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
 * The one shell that stands for all the given ones; none for no shell, or past what the walk may cost.
 */
export const joinedOf = (walk: Walk, shells: readonly Shell[]) => {
  return pipe(
    Option.liftPredicate(shells, Array.isReadonlyArrayNonEmpty),
    Option.filter((some) => {
      return affordsJoining(walk, some);
    }),
    Option.map((some) => {
      return Array.reduce(Array.tailNonEmpty(some), Array.headNonEmpty(some), joined);
    }),
  );
};

/**
 * The shells of every list, each once and at most {@link MOST_SHELLS}. Telling them apart reads all they hold, which
 * grows with the line, so it is a cost of the walk; where the walk may not go on the first stands for all, since shells
 * no one tells apart would double with every part of the line still to come.
 */
export const anyOf = (walk: Walk, ...lists: readonly (readonly Shell[])[]): readonly Shell[] => {
  const given = Array.flatten(lists);

  if (Array.isReadonlyArrayEmpty(Array.drop(given, 1))) {
    return given;
  }

  if (!affordsTelling(walk, given)) {
    return Array.take(given, 1);
  }

  const shells = Array.dedupe(given);
  const [followed, rest] = Array.splitAt(shells, MOST_SHELLS - 1);

  return Option.match(joinedOf(walk, rest), {
    onNone: () => {
      return Array.take(shells, MOST_SHELLS);
    },
    onSome: (last) => {
      return Array.append(followed, last);
    },
  });
};

/**
 * The shell with every variable the line set unknown, as after a script that may have set any of them.
 */
export const forgetful = (shell: Shell): Shell => {
  return {
    ...shell,
    variables: HashMap.map(shell.variables, () => {
      return Option.none<string>();
    }),
  };
};

/**
 * The shell as it was, or with every variable the line set unknown:
 * after a change to a variable whose name the walk cannot read.
 */
export const maybeForgetful = (walk: Walk, shell: Shell) => {
  return anyOf(walk, [shell, forgetful(shell)]);
};
