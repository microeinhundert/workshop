import { Array, Function, Match, Option } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { namedDefinition } from '../../shared/lib/called-definition.ts';
import { failureReferences, givesFailure, isConstruction } from '../../shared/lib/failure-constructions.ts';
import { isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';
import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';

/**
 * The deep comparisons of Chai's `assert`, which read three fields of an `Error`.
 */
const CHAI_COMPARISONS = ['assert.deepEqual', 'assert.deepInclude', 'assert.deepStrictEqual', 'assert.includeDeepMembers', 'assert.notDeepEqual', 'assert.notDeepInclude', 'assert.notDeepStrictEqual', 'assert.sameDeepMembers', 'assert.sameDeepOrderedMembers'];

/**
 * The functions of `effect` whose result holds the value they are given.
 */
const HOLDERS = ['Array.make', 'Array.of', 'Cause.fail', 'Exit.fail', 'Exit.failCause', 'Exit.succeed', 'Option.some', 'Result.fail', 'Result.succeed', 'Tuple.make'];

/**
 * Whether a value written in the file is a failure or holds one: built in place or by a function of the file, or an
 * element of a list, a property of an object or the content of a holder such as `Option.some(…)` that is. A field read
 * from a failure, or what another function makes of one, is none.
 */
const holdsFailure = (references: References, value: ESTree.Node): boolean => {
  const written = unwrapSyntax(value);

  /**
   * Whether one of some nodes is a failure or holds one.
   */
  const anyHolds = (nodes: readonly ESTree.Node[]): boolean => {
    return Array.some(nodes, (node) => {
      return holdsFailure(references, node);
    });
  };

  if (isConstruction(written) && givesFailure(references, written)) {
    return true;
  }

  return Match.value(written).pipe(
    Match.discriminator('type')('ArrayExpression', ({ elements }) => {
      return anyHolds(Array.getSomes(Array.map(elements, Option.fromNullishOr)));
    }),
    Match.discriminator('type')('ObjectExpression', ({ properties }) => {
      return anyHolds(properties);
    }),
    Match.discriminator('type')('Property', (property) => {
      return holdsFailure(references, property.value);
    }),
    Match.discriminator('type')('CallExpression', ({ arguments: held, callee }) => {
      return isReferenceTo(references, callee, HOLDERS) && anyHolds(held);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Bans a failure on the expected side of a deep comparison of Chai (`assert.deepStrictEqual(failure,
 * Refused.make({ … }))`), also inside another value or held by a `const` of the file: deep-eql compares an `Error` by
 * its `name`, `message` and `code` alone, where `deepStrictEqual` of `@effect/vitest/utils` compares every field.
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
          return holdsFailure(failures, Option.getOrElse(namedDefinition(context.sourceCode, expected), Function.constant(expected)));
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
