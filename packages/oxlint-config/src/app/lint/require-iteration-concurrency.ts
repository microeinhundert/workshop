import { Array, Function, Option, pipe, Predicate } from 'effect';
import { defineRule, type ESTree, type Fixer } from 'vite-plus/lint/plugins';

import { mayHoldOption } from '../../shared/lib/child-process-options.ts';
import { isNodeOfType } from '../../shared/lib/node-types.ts';
import { packageAndGlobalReferences, referencePath } from '../../shared/lib/references.ts';

/**
 * The functions of `Effect` that run an effect per element and take a `concurrency`, but for `Effect.forEach` and
 * `Effect.all`, which `effecttsgo/missing-concurrency-option` checks.
 */
const ITERATIONS = ['Effect.filter', 'Effect.filterMapEffect', 'Effect.partition', 'Effect.validate'];

/**
 * How many arguments the data-first form takes before its options: the elements and the function.
 */
const BEFORE_OPTIONS = 2;

/**
 * Whether a call says its concurrency, or may: its last argument is an object with the option or a spread, or it is a
 * third argument the rule cannot see into.
 */
const saysConcurrency = (call: ESTree.CallExpression): boolean => {
  return Option.exists(Array.last(call.arguments), (last) => {
    if (!isNodeOfType('ObjectExpression')(last)) {
      return call.arguments.length > BEFORE_OPTIONS;
    }

    return Array.some(last.properties, (property) => {
      return mayHoldOption(property, 'concurrency');
    });
  });
};

/**
 * The fix that writes the default out after the last argument; none for a call that has options.
 */
const defaultWritten = (call: ESTree.CallExpression) => {
  return (fixer: Fixer) => {
    return pipe(
      Array.last(call.arguments),
      Option.filter(Predicate.not(isNodeOfType('ObjectExpression'))),
      Option.match({
        onNone: Function.constNull,
        onSome: (last) => {
          return fixer.insertTextAfter(last, ', {\n  concurrency: 1,\n}');
        },
      }),
    );
  };
};

/**
 * Requires a `concurrency` in the options of the functions of `Effect` that run an effect per element, as
 * `effecttsgo/missing-concurrency-option` does for `Effect.forEach` and `Effect.all`: without it the effects run one
 * after another, and a reader cannot tell a choice from an oversight. The fix writes the default out, one at a time, so
 * it changes nothing but what the call says; options that leave the key out are left to the reader.
 */
export const requireIterationConcurrency = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    return {
      CallExpression: (node) => {
        const iteration = Option.filter(referencePath(references, node.callee), (path) => {
          return Array.contains(ITERATIONS, path);
        });

        if (Option.isNone(iteration) || saysConcurrency(node)) {
          return;
        }

        context.report({
          data: {
            iteration: iteration.value,
          },
          fix: defaultWritten(node),
          messageId: 'missingConcurrency',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Require a concurrency option on Effect.filter, filterMapEffect, partition and validate, which run one after another without it.',
    },
    fixable: 'code',
    messages: {
      missingConcurrency: '`{{iteration}}` runs its effects one after another unless told otherwise, and this call does not say that it means to. Pass `concurrency` in its options: `{ concurrency: 1 }` for one at a time, a number for that many at once.',
    },
    type: 'suggestion',
  },
});
