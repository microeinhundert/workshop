import { Array, Option, pipe, Record } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { packageAndGlobalReferences, referencePath, type References } from '../../shared/lib/references.ts';

/**
 * The `MutableRef` function that does what a call of `MutableRef` with a step of `Number` does, by the call and the
 * step.
 */
const STEP_FUNCTIONS = {
  'MutableRef.getAndUpdate Number.decrement': 'MutableRef.getAndDecrement',
  'MutableRef.getAndUpdate Number.increment': 'MutableRef.getAndIncrement',
  'MutableRef.updateAndGet Number.decrement': 'MutableRef.decrementAndGet',
  'MutableRef.updateAndGet Number.increment': 'MutableRef.incrementAndGet',
  'MutableRef.update Number.decrement': 'MutableRef.decrement',
  'MutableRef.update Number.increment': 'MutableRef.increment',
} satisfies {
  readonly [key: string]: string;
};

/**
 * The function a call of `MutableRef.update`, `updateAndGet` or `getAndUpdate` with a `Number` step is replaced by, when
 * it is such a call.
 */
const replacementOf = (references: References, call: ESTree.CallExpression): Option.Option<string> => {
  return Option.flatMap(referencePath(references, call.callee), (method) => {
    return pipe(
      Array.last(call.arguments),
      Option.flatMap((step) => {
        return referencePath(references, step);
      }),
      Option.flatMap((path) => {
        return Record.get<string, string>(STEP_FUNCTIONS, `${method} ${path}`);
      }),
    );
  });
};

/**
 * Requires `MutableRef.increment(ref)` and `MutableRef.decrement(ref)` where a counter is stepped, not
 * `MutableRef.update(ref, Number.increment)` or `MutableRef.update(ref, Number.decrement)` (nor the data-last
 * `MutableRef.update(Number.increment)` of a pipeline), which restate them; `incrementAndGet` and `decrementAndGet` for
 * `updateAndGet`, `getAndIncrement` and `getAndDecrement` for `getAndUpdate`.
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
