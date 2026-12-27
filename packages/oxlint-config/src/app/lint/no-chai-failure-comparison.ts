import { Array, HashMap, Option, pipe } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { failureReferences } from '../../shared/lib/effect/failure-constructions.ts';
import { holdsFailure } from '../../shared/lib/effect/held-failures.ts';
import { packageAndGlobalReferences, referencePath, type References } from '../../shared/lib/references.ts';

/**
 * Both sides of a comparison of whole values, by the places of the arguments.
 */
const BOTH_SIDES = [0, 1];

/**
 * The expected value of a comparison with a part of the actual one: the actual value may hold a failure that is not
 * compared.
 */
const EXPECTED_PART = [1];

/**
 * The expected value of a property, after the object and the property's name.
 */
const EXPECTED_PROPERTY = [2];

/**
 * The deep comparisons of Chai's `assert`, which read three fields of an `Error`, by the places of the arguments they
 * compare.
 */
const CHAI_COMPARISONS = HashMap.make(
  ['assert.containsAllDeepKeys', EXPECTED_PART],
  ['assert.deepEqual', BOTH_SIDES],
  ['assert.deepInclude', EXPECTED_PART],
  ['assert.deepNestedInclude', EXPECTED_PART],
  ['assert.deepNestedPropertyVal', EXPECTED_PROPERTY],
  ['assert.deepOwnInclude', EXPECTED_PART],
  ['assert.deepOwnPropertyVal', EXPECTED_PROPERTY],
  ['assert.deepPropertyVal', EXPECTED_PROPERTY],
  ['assert.deepStrictEqual', BOTH_SIDES],
  ['assert.doesNotHaveAllDeepKeys', EXPECTED_PART],
  ['assert.doesNotHaveAnyDeepKeys', EXPECTED_PART],
  ['assert.hasAllDeepKeys', EXPECTED_PART],
  ['assert.hasAnyDeepKeys', EXPECTED_PART],
  ['assert.includeDeepMembers', EXPECTED_PART],
  ['assert.includeDeepOrderedMembers', EXPECTED_PART],
  ['assert.notDeepEqual', BOTH_SIDES],
  ['assert.notDeepInclude', EXPECTED_PART],
  ['assert.notDeepNestedInclude', EXPECTED_PART],
  ['assert.notDeepNestedPropertyVal', EXPECTED_PROPERTY],
  ['assert.notDeepOwnInclude', EXPECTED_PART],
  ['assert.notDeepOwnPropertyVal', EXPECTED_PROPERTY],
  ['assert.notDeepPropertyVal', EXPECTED_PROPERTY],
  ['assert.notIncludeDeepMembers', EXPECTED_PART],
  ['assert.notIncludeDeepOrderedMembers', EXPECTED_PART],
  ['assert.notSameDeepMembers', BOTH_SIDES],
  ['assert.notSameDeepOrderedMembers', BOTH_SIDES],
  ['assert.sameDeepMembers', BOTH_SIDES],
  ['assert.sameDeepOrderedMembers', BOTH_SIDES],
);

/**
 * The arguments that a call of a deep comparison of Chai compares, none for any other call.
 */
const comparedArguments = (assertions: References, call: ESTree.CallExpression): readonly ESTree.Argument[] => {
  return pipe(
    referencePath(assertions, call.callee),
    Option.flatMap((path) => {
      return HashMap.get(CHAI_COMPARISONS, path);
    }),
    Option.getOrElse(Array.empty<number>),
    Array.map((place) => {
      return Array.get(call.arguments, place);
    }),
    Array.getSomes,
  );
};

/**
 * Bans a failure in a deep comparison of Chai (`assert.deepStrictEqual(failure, Refused.make({ … }))`), on the
 * expected side, or on either where whole values are compared, also inside another value, held by a `const` or built by
 * a function of the file, on one branch or in one `return` at least ({@link holdsFailure}): deep-eql compares an
 * `Error` by its `name`, `message` and `code` alone, where `deepStrictEqual` of `@effect/vitest/utils` compares every
 * field.
 *
 * Left out on purpose: two values the file builds neither of, a value held by a `let`, which may be another by then,
 * and `expect(…).toEqual(…)` of Vitest, whose equality is not Chai's and which the workspace's tests do not write.
 */
export const noChaiFailureComparison = defineRule({
  create: (context) => {
    const assertions = packageAndGlobalReferences(context.sourceCode, '@effect/vitest', 'vitest');
    const failures = failureReferences(context.sourceCode);

    return {
      CallExpression: (node) => {
        const comparesFailure = Array.some(comparedArguments(assertions, node), (compared) => {
          return holdsFailure(failures, compared);
        });

        if (comparesFailure) {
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
