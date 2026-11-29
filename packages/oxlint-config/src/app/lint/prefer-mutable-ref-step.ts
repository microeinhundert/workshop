import { Array, Option, pipe } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isKeyOf } from '../../shared/lib/key-of.ts';
import { packageAndGlobalReferences, referencePath, type References } from '../../shared/lib/references.ts';

/**
 * The `MutableRef` function that does what `MutableRef.update` with a step of `Number` does.
 */
const STEP_FUNCTIONS = {
  'Number.decrement': 'MutableRef.decrement',
  'Number.increment': 'MutableRef.increment',
} satisfies {
  readonly [key: string]: string;
};

/**
 * The function a call of `MutableRef.update` with a `Number` step is replaced by, when it is such a call.
 */
const replacementOf = (references: References, call: ESTree.CallExpression): Option.Option<string> => {
  return pipe(
    Option.some(call.callee),
    Option.filter((callee) => {
      return pipe(referencePath(references, callee), Option.contains('MutableRef.update'));
    }),
    Option.flatMap(() => {
      return Array.last(call.arguments);
    }),
    Option.flatMap((step) => {
      return referencePath(references, step);
    }),
    Option.flatMap((path) => {
      return Option.map(Option.liftPredicate(path, isKeyOf(STEP_FUNCTIONS)), (known) => {
        return STEP_FUNCTIONS[known];
      });
    }),
  );
};

/**
 * Requires `MutableRef.increment(ref)` and `MutableRef.decrement(ref)` where a counter is stepped, not
 * `MutableRef.update(ref, Number.increment)` or `MutableRef.update(ref, Number.decrement)` (nor the data-last
 * `MutableRef.update(Number.increment)` of a pipeline), which restate them.
 */
export const preferMutableRefStep = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    return {
      CallExpression: (node) => {
        const replacement = replacementOf(references, node);

        if (Option.isSome(replacement)) {
          context.report({
            data: {
              replacement: replacement.value,
            },
            messageId: 'preferStep',
            node,
          });
        }
      },
    };
  },
  meta: {
    docs: {
      description: 'Require MutableRef.increment and MutableRef.decrement over MutableRef.update with Number.increment or Number.decrement.',
    },
    messages: {
      preferStep: 'Use `{{replacement}}` instead of `MutableRef.update` with the matching `Number` step.',
    },
    type: 'suggestion',
  },
});
