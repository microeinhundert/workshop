import { Array, Function, Match, Option } from 'effect';

import { anyOf } from '#src/features/invocation/model/possible-shells.ts';
import { type CurrentShellCompound, type Outcome, type ScriptWalker, settled } from '#src/features/invocation/model/reading.ts';
import { type Shell, withVariable } from '#src/features/invocation/model/shell-state.ts';
import type { Case, For, If, Loop, Word } from '#src/features/syntax/model/syntax-tree.ts';
import { wordText } from '#src/features/syntax/model/word-text.ts';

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
const afterIf = ({ branches, otherwise }: If, shells: readonly Shell[], walkScript: ScriptWalker) => {
  const start: IfState = {
    entering: shells,
    left: [],
  };

  const { entering, left } = Array.reduce(branches, start, (state: IfState, { body, condition }): IfState => {
    const tested = walkScript(condition, state.entering);

    return {
      entering: tested.failed,
      left: anyOf(state.left, walkScript(body, tested.succeeded).after),
    };
  });

  const last = Option.match(otherwise, {
    onNone: Function.constant(entering),
    onSome: (script) => {
      return walkScript(script, entering).after;
    },
  });

  return anyOf(left, last);
};

/**
 * Whether a pattern of a `case` matches every word: a lone `*`.
 */
const matchesAll = (pattern: Word) => {
  return wordText(pattern) === '*';
};

/**
 * The shells after a `case`: those of each arm, and the shells before it where no arm matches every word.
 */
const afterCase = ({ arms }: Case, shells: readonly Shell[], walkScript: ScriptWalker) => {
  const left = Array.map(arms, ({ body }) => {
    return walkScript(body, shells).after;
  });

  const exhaustive = Array.some(arms, ({ patterns }) => {
    return Array.some(patterns, matchesAll);
  });

  return anyOf(...left, exhaustive ? [] : shells);
};

/**
 * The shells after a `while` or `until` loop: those its condition ends it in at once, and those one run of its body
 * leaves.
 */
const afterLoop = ({ body, condition, keyword }: Loop, shells: readonly Shell[], walkScript: ScriptWalker) => {
  const { failed, succeeded } = walkScript(condition, shells);

  if (keyword !== 'until') {
    return anyOf(failed, walkScript(body, succeeded).after);
  }

  return anyOf(succeeded, walkScript(body, failed).after);
};

/**
 * The shells after a `for` or `select` loop: those before it, and those one run of its body leaves, in which the walk
 * does not know the loop's variable.
 */
const afterFor = ({ body, variable }: For, shells: readonly Shell[], walkScript: ScriptWalker) => {
  const entering = Array.map(shells, (shell) => {
    return withVariable(shell, variable, Option.none());
  });

  return anyOf(shells, walkScript(body, entering).after);
};

/**
 * The outcome of a compound command that runs in the current shell, whose parts may run or not.
 */
export const afterPossibleCompound = (command: CurrentShellCompound, shells: readonly Shell[], walkScript: ScriptWalker): Outcome => {
  return Match.value(command).pipe(
    Match.tag('Group', ({ body }) => {
      return walkScript(body, shells);
    }),
    Match.tag('If', (found) => {
      return settled(afterIf(found, shells, walkScript));
    }),
    Match.tag('Case', (found) => {
      return settled(afterCase(found, shells, walkScript));
    }),
    Match.tag('Loop', (found) => {
      return settled(afterLoop(found, shells, walkScript));
    }),
    Match.tag('For', (found) => {
      return settled(afterFor(found, shells, walkScript));
    }),
    Match.tag('ArithmeticFor', ({ body }) => {
      return settled(anyOf(shells, walkScript(body, shells).after));
    }),
    Match.tag('ArithmeticCommand', () => {
      return settled(shells);
    }),
    Match.exhaustive,
  );
};
