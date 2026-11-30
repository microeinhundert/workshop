import { Array, Option, pipe, Predicate, Record } from 'effect';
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
 * The method a call is of and the function that replaces it.
 */
interface Replacement {
  readonly method: string;
  readonly replacement: string;
}

/**
 * The function a call of `MutableRef.update`, `updateAndGet` or `getAndUpdate` with a `Number` step is replaced by, with
 * the method it calls; none for any other call.
 */
const replacementOf = (references: References, call: ESTree.CallExpression): Option.Option<Replacement> => {
  return Option.flatMap(referencePath(references, call.callee), (method) => {
    return pipe(
      Array.last(call.arguments),
      Option.flatMap((step) => {
        return referencePath(references, step);
      }),
      Option.flatMap((path) => {
        return Record.get<string, string>(STEP_FUNCTIONS, `${method} ${path}`);
      }),
      Option.map((replacement) => {
        return {
          method,
          replacement,
        };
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
              method: replacement.value.method,
              replacement: replacement.value.replacement,
            },
            messageId: Predicate.isTupleOf(node.arguments, 1) ? 'preferPipedCallStep' : 'preferCallStep',
            node,
          });
        }
      },
    };
  },
  meta: {
    docs: {
      description: 'Require the MutableRef steps over MutableRef.update, updateAndGet or getAndUpdate with Number.increment or Number.decrement.',
    },
    messages: {
      preferCallStep: 'Replace the whole `{{method}}` call with `{{replacement}}(ref)`, which takes the ref.',
      preferPipedCallStep: 'Replace the whole `{{method}}` call with the bare `{{replacement}}`, which takes the ref where the data-last call did.',
    },
    type: 'suggestion',
  },
});
