import { Array, Option } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isReferenceStartingWith, isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';
import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';

/**
 * The test of an `Exit` that holds for a typed failure, a defect and an interruption alike.
 */
const EXIT_IS_FAILURE = ['Exit.isFailure'];

/**
 * The assertions that take the value they check as their first argument, called on their own: Chai's `assert`,
 * Vitest's `expect` and the `assertTrue` helper of `@effect/vitest/utils`.
 */
const ASSERTIONS = ['assert', 'assertTrue', 'expect'];

/**
 * The owner of Chai's assertion methods (`assert.isTrue`, `assert.deepStrictEqual`, …).
 */
const ASSERT_METHODS = 'assert.';

/**
 * Whether a callee is an assertion: `assert`, one of its methods, `expect` or `assertTrue`.
 */
const isAssertion = (references: References, callee: ESTree.Node): boolean => {
  return isReferenceTo(references, callee, ASSERTIONS) || isReferenceStartingWith(references, callee, ASSERT_METHODS);
};

/**
 * Whether a call is `Exit.isFailure(…)`.
 */
const isExitFailureTest = (references: References, node: ESTree.Node): boolean => {
  const unwrapped = unwrapSyntax(node);

  return unwrapped.type === 'CallExpression' && isReferenceTo(references, unwrapped.callee, EXIT_IS_FAILURE);
};

/**
 * Bans asserting `Exit.isFailure(exit)` as the whole value an assertion checks (`assert.isTrue(Exit.isFailure(exit))`,
 * `assert.deepStrictEqual(Exit.isFailure(exit), true)`, `expect(Exit.isFailure(exit))`): it holds for a defect and an
 * interruption as well as for the typed failure the test means, so the test keeps passing after its code throws.
 *
 * Not reported: `Exit.isFailure` combined with a test of the cause (`Exit.isFailure(exit) && Cause.hasDies(exit.cause)`),
 * which says what the failure is, and every use outside an assertion.
 */
export const noExitFailureAssertion = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect', '@effect/vitest', '@effect/vitest/utils', 'vitest');

    return {
      CallExpression: (node) => {
        if (!isAssertion(references, node.callee)) {
          return;
        }

        const checked = Array.head(node.arguments);

        if (Option.isNone(checked) || !isExitFailureTest(references, checked.value)) {
          return;
        }

        context.report({
          messageId: 'exitFailureAssertion',
          node: checked.value,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow asserting `Exit.isFailure`, which a defect or an interruption passes as well as the typed failure meant.',
    },
    messages: {
      exitFailureAssertion:
        "`Exit.isFailure` holds for a defect and an interruption too, so this assertion keeps passing after the code throws. For a typed failure, run the effect with `.pipe(Effect.flip, Effect.orDie)` and assert the failure's `_tag`; for a defect or an interruption, assert it with `Cause.hasDies` or `Cause.hasInterruptsOnly` of `exit.cause`.",
    },
    type: 'problem',
  },
});
