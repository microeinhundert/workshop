import { Array, Function, Match, Option, pipe, Predicate } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { memberName } from '../../shared/lib/member-name.ts';
import { isNodeOfType } from '../../shared/lib/node-types.ts';
import { isReferenceStartingWith, isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';
import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';

/**
 * The test of an `Exit` that holds for a typed failure, a defect and an interruption alike.
 */
const EXIT_IS_FAILURE = ['Exit.isFailure'];

/**
 * The functions of `Array` that apply a predicate to every element, given it point-free
 * (`Array.every(exits, Exit.isFailure)`).
 */
const ARRAY_QUANTIFIERS = ['Array.every', 'Array.some'];

/**
 * The assertions that take the value they check as their first argument, called on their own: Chai's `assert`,
 * Vitest's `expect` and the `assertTrue` and `assertFalse` helpers of `@effect/vitest/utils`.
 */
const ASSERTIONS = ['assert', 'assertFalse', 'assertTrue', 'expect'];

/**
 * The owner of Chai's assertion methods (`assert.isTrue`, `assert.deepStrictEqual`, …).
 */
const ASSERT_METHODS = 'assert.';

/**
 * The assertions that check their value is false, so that given `Exit.isFailure` they assert a success.
 */
const FALSITY_ASSERTIONS = ['assert.isFalse', 'assert.isNotTrue', 'assert.notOk', 'assertFalse'];

/**
 * The assertions that compare their value with an expected one, by the boolean that makes them assert a success:
 * `false` for the equalities, `true` for the inequalities.
 */
const SUCCESS_COMPARISONS: readonly (readonly [string, boolean])[] = [
  ['assert.deepEqual', false],
  ['assert.deepStrictEqual', false],
  ['assert.equal', false],
  ['assert.strictEqual', false],
  ['assert.notDeepEqual', true],
  ['assert.notDeepStrictEqual', true],
  ['assert.notEqual', true],
  ['assert.notStrictEqual', true],
];

/**
 * The matchers of `expect` that compare with an expected value.
 */
const EXPECT_EQUALITIES = ['toBe', 'toEqual', 'toStrictEqual'];

/**
 * The members of `expect(…)` that assert the value is false: the negation and `toBeFalsy`.
 */
const FALSITY_MATCHERS = ['not', 'toBeFalsy'];

/**
 * Whether a callee is an assertion: `assert`, one of its methods, `expect`, `assertTrue` or `assertFalse`.
 */
const isAssertion = (references: References, callee: ESTree.Node): boolean => {
  return isReferenceTo(references, callee, ASSERTIONS) || isReferenceStartingWith(references, callee, ASSERT_METHODS);
};

/**
 * The boolean an argument writes out, if it is `true` or `false`.
 */
const literalBoolean = (node: ESTree.Node | undefined): Option.Option<boolean> => {
  return pipe(
    Option.fromNullishOr(node),
    Option.map(unwrapSyntax),
    Option.filter(isNodeOfType('Literal')),
    Option.map((literal) => {
      return literal.value;
    }),
    Option.filter(Predicate.isBoolean),
  );
};

/**
 * Whether an `assert` call asserts that its value is false: a falsity assertion, or a comparison with the boolean that
 * stands for a success.
 */
const assertsFalsity = (references: References, call: ESTree.CallExpression): boolean => {
  if (isReferenceTo(references, call.callee, FALSITY_ASSERTIONS)) {
    return true;
  }

  const expected = literalBoolean(call.arguments[1]);

  return Array.some(SUCCESS_COMPARISONS, ([name, success]) => {
    return isReferenceTo(references, call.callee, [name]) && Option.contains(expected, success);
  });
};

/**
 * The name of the member read from a node, when the node is the object of a member expression.
 */
const memberReadFrom = (node: ESTree.Node): Option.Option<ESTree.MemberExpression> => {
  return Option.liftPredicate(node.parent, (parent): parent is ESTree.MemberExpression => {
    return parent?.type === 'MemberExpression' && parent.object === node;
  });
};

/**
 * Whether a matcher call on `expect(…)` asserts that the value is false: `.not…`, `.toBeFalsy()`, or an equality with
 * `false`.
 */
const isFalsityMatcher = (member: ESTree.MemberExpression): boolean => {
  const name = memberName(member);

  const negates = Option.exists(name, (matcher) => {
    return Array.contains(FALSITY_MATCHERS, matcher);
  });

  if (negates) {
    return true;
  }

  const comparesEquality = Option.exists(name, (matcher) => {
    return Array.contains(EXPECT_EQUALITIES, matcher);
  });

  const call = member.parent;

  if (call?.type !== 'CallExpression' || !comparesEquality) {
    return false;
  }

  return Option.contains(literalBoolean(call.arguments[0]), false);
};

/**
 * Whether an assertion asserts that the value it checks is false, so that given `Exit.isFailure` it asserts a success.
 */
const assertsSuccess = (references: References, call: ESTree.CallExpression): boolean => {
  if (isReferenceTo(references, call.callee, ['expect'])) {
    return Option.exists(memberReadFrom(call), isFalsityMatcher);
  }

  return assertsFalsity(references, call);
};

/**
 * Whether a checked value is `Exit.isFailure(…)`, or `Exit.isFailure` passed point-free to `Array.every` or
 * `Array.some`.
 */
const isExitFailureTest = (references: References, node: ESTree.Node): boolean => {
  return Match.value(unwrapSyntax(node)).pipe(
    Match.discriminator('type')('CallExpression', ({ arguments: args, callee }) => {
      if (isReferenceTo(references, callee, EXIT_IS_FAILURE)) {
        return true;
      }

      return (
        isReferenceTo(references, callee, ARRAY_QUANTIFIERS) &&
        Option.exists(Array.last(args), (predicate) => {
          return isReferenceTo(references, unwrapSyntax(predicate), EXIT_IS_FAILURE);
        })
      );
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Bans asserting `Exit.isFailure(exit)` as the whole value an assertion checks (`assert.isTrue(Exit.isFailure(exit))`,
 * `assert.deepStrictEqual(Exit.isFailure(exit), true)`, `expect(Exit.isFailure(exit))`), or `Exit.isFailure` passed
 * point-free to `Array.every` or `Array.some` there: it holds for a defect and an interruption as well as for the typed
 * failure the test means, so the test keeps passing after its code throws.
 *
 * Not reported: an assertion that the value is false (`assert.isFalse`, `assert.notOk`, a comparison with `false`,
 * `expect(…).toBe(false)`, `.toBeFalsy()`, `.not…`), which asserts a success; `Exit.isFailure` combined with a test of
 * the cause (`Exit.isFailure(exit) && Cause.hasDies(exit.cause)`), which says what the failure is; and every use
 * outside an assertion.
 */
export const noExitFailureAssertion = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect', '@effect/vitest', '@effect/vitest/utils', 'vitest');

    return {
      CallExpression: (node) => {
        if (!isAssertion(references, node.callee) || assertsSuccess(references, node)) {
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
        "`Exit.isFailure` holds for a defect or an interruption too, so this assertion keeps passing after the code throws. For a typed failure, assert the failure's `_tag` read with `Exit.findErrorOption(exit)`, which is `Option.none()` for a defect or an interruption (`Option.map(Exit.findErrorOption(exit), Struct.get('_tag'))`), or run the effect with `.pipe(Effect.flip, Effect.orDie)`; for a defect or an interruption, assert it with `Cause.hasDies` or `Cause.hasInterruptsOnly` of `exit.cause`.",
    },
    type: 'problem',
  },
});
