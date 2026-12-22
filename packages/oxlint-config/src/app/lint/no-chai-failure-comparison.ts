import { Array, Option } from 'effect';
import { defineRule } from 'vite-plus/lint/plugins';

import { holdsNode } from '../../shared/lib/child-nodes.ts';
import { buildsFailure, failureReferences, isConstruction } from '../../shared/lib/failure-constructions.ts';
import { isReferenceTo, packageAndGlobalReferences } from '../../shared/lib/references.ts';

/**
 * The deep comparisons of Chai's `assert`, which read three fields of an `Error`.
 */
const CHAI_COMPARISONS = ['assert.deepEqual', 'assert.deepStrictEqual', 'assert.notDeepEqual', 'assert.notDeepStrictEqual'];

/**
 * Bans a failure built on the expected side of a deep comparison of Chai (`assert.deepStrictEqual(failure,
 * Refused.make({ … }))`), also inside another value: deep-eql compares an `Error` by its `name`, `message` and `code`
 * alone, where `deepStrictEqual` of `@effect/vitest/utils` compares every field.
 */
export const noChaiFailureComparison = defineRule({
  create: (context) => {
    const assertions = packageAndGlobalReferences(context.sourceCode, '@effect/vitest', 'vitest');
    const failures = failureReferences(context.sourceCode);

    return {
      CallExpression: (node) => {
        if (!isReferenceTo(assertions, node.callee, CHAI_COMPARISONS)) {
          return;
        }

        const expectsFailure = Option.exists(Array.get(node.arguments, 1), (expected) => {
          return holdsNode(expected, context.sourceCode.visitorKeys, (value) => {
            return isConstruction(value) && buildsFailure(failures, value);
          });
        });

        if (expectsFailure) {
          context.report({
            messageId: 'chaiFailure',
            node,
          });
        }
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow comparing a failure built in the test with Chai, which reads three fields of an Error; deepStrictEqual of @effect/vitest/utils reads them all.',
    },
    messages: {
      chaiFailure: 'Chai compares an `Error` by its `name`, `message` and `code` alone, so this assertion passes though another field of the failure differs. Compare it with `deepStrictEqual` of `@effect/vitest/utils`, which compares every field.',
    },
    type: 'problem',
  },
});
