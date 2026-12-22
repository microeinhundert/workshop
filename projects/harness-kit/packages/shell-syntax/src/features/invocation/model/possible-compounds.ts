import { Array, Function, Match, Option } from 'effect';

import { gathered } from '#src/features/invocation/model/possible-shells.ts';
import { type CurrentShellCompound, type Outcome, settled, type Walk } from '#src/features/invocation/model/reading.ts';
import { type Shell, withVariable } from '#src/features/invocation/model/shell-state.ts';
import type { Case, For, If, Loop, Word } from '#src/features/syntax/model/syntax-tree.ts';
import { plainWordText } from '#src/features/syntax/model/word-text.ts';

/**
 * The shells of an `if` as far as its branches were walked: those the next branch is tried in, and those a body left.
 */
interface IfState {
  readonly entering: readonly Shell[];
  readonly left: readonly Shell[];
}

/**
 * The shells after an `if`: each body from the shells its condition succeeded in, the next branch, the `else` or
 * nothing from those it failed in.
 */
const afterIf = ({ branches, otherwise }: If, shells: readonly Shell[], walk: Walk) => {
  const start: IfState = {
    entering: shells,
    left: [],
  };

  const { entering, left } = Array.reduce(branches, start, (state: IfState, { body, condition }): IfState => {
    const tested = walk.walkScript(condition, state.entering, walk);

    return {
      entering: tested.failed,
      left: gathered(walk, state.left, walk.walkScript(body, tested.succeeded, walk).after),
    };
  });

  const last = Option.match(otherwise, {
    onNone: Function.constant(entering),
    onSome: (script) => {
      return walk.walkScript(script, entering, walk).after;
    },
  });

  return gathered(walk, left, last);
};

/**
 * Whether a pattern of a `case` matches every word: a lone `*` that no quote or backslash makes the character itself.
 */
const matchesAll = (pattern: Word) => {
  return plainWordText(pattern) === '*';
};

/**
 * The shells after a `case`: those of each arm, and the shells before it where no arm matches every word.
 */
const afterCase = ({ arms }: Case, shells: readonly Shell[], walk: Walk) => {
  const exhaustive = Array.some(arms, ({ patterns }) => {
    return Array.some(patterns, matchesAll);
  });

  return Array.reduce(arms, exhaustive ? [] : shells, (left: readonly Shell[], { body }) => {
    return gathered(walk, left, walk.walkScript(body, shells, walk).after);
  });
};

/**
 * The shells after a `while` or `until` loop: those its condition ends it in at once, and those one run of its body
 * leaves.
 */
const afterLoop = ({ body, condition, keyword }: Loop, shells: readonly Shell[], walk: Walk) => {
  const { failed, succeeded } = walk.walkScript(condition, shells, walk);

  if (keyword !== 'until') {
    return gathered(walk, failed, walk.walkScript(body, succeeded, walk).after);
  }

  return gathered(walk, succeeded, walk.walkScript(body, failed, walk).after);
};

/**
 * The shells after a `for` or `select` loop: those before it, and those one run of its body leaves, in which the walk
 * does not know the loop's variable.
 */
const afterFor = ({ body, variable }: For, shells: readonly Shell[], walk: Walk) => {
  const entering = Array.map(shells, (shell) => {
    return withVariable(shell, variable, Option.none());
  });

  return gathered(walk, shells, walk.walkScript(body, entering, walk).after);
};

/**
 * The outcome of a compound command that runs in the current shell, whose parts may run or not.
 */
export const afterPossibleCompound = (command: CurrentShellCompound, shells: readonly Shell[], walk: Walk): Outcome => {
  return Match.value(command).pipe(
    Match.tag('Group', ({ body }) => {
      return walk.walkScript(body, shells, walk);
    }),
    Match.tag('If', (found) => {
      return settled(afterIf(found, shells, walk));
    }),
    Match.tag('Case', (found) => {
      return settled(afterCase(found, shells, walk));
    }),
    Match.tag('Loop', (found) => {
      return settled(afterLoop(found, shells, walk));
    }),
    Match.tag('For', (found) => {
      return settled(afterFor(found, shells, walk));
    }),
    Match.tag('ArithmeticFor', ({ body }) => {
      return settled(gathered(walk, shells, walk.walkScript(body, shells, walk).after));
    }),
    Match.tag('ArithmeticCommand', () => {
      return settled(shells);
    }),
    Match.exhaustive,
  );
};
