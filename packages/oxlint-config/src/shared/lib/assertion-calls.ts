import { Array, Function, Option, pipe, Predicate } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { writtenValue } from './called-definition.ts';
import { isMemberNamed, memberName } from './member-name.ts';
import { isNodeOfType } from './node-types.ts';
import { isReferenceStartingWith, isReferenceTo, type References } from './references.ts';
import { unwrapSyntax } from './typed-wrappers.ts';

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
 * The assertions that check their value is false.
 */
const FALSITY_ASSERTIONS = ['assert.isFalse', 'assert.isNotTrue', 'assert.notOk', 'assertFalse'];

/**
 * The assertions that their value equals an expected one.
 */
const EQUALITIES = ['assert.deepEqual', 'assert.deepStrictEqual', 'assert.equal', 'assert.strictEqual'];

/**
 * The assertions that their value does not equal another one.
 */
const INEQUALITIES = ['assert.notDeepEqual', 'assert.notDeepStrictEqual', 'assert.notEqual', 'assert.notStrictEqual'];

/**
 * The matchers of `expect` that compare with an expected value.
 */
const EXPECT_EQUALITIES = ['toBe', 'toEqual', 'toStrictEqual'];

/**
 * A comparison an assertion makes: the value it checks, the one it expects, and whether it asserts that they are equal
 * or that they are not.
 */
interface AssertedComparison {
  readonly equal: boolean;
  readonly expected: ESTree.Node;
  readonly value: ESTree.Node;
}

/**
 * A matcher called on `expect(…)`, and whether `.not` stands before it.
 */
interface ExpectMatcher {
  readonly member: ESTree.MemberExpression;
  readonly negated: boolean;
}

/**
 * The member read from a node, when the node is the object of a member expression.
 */
export const memberReadFrom = (node: ESTree.Node): Option.Option<ESTree.MemberExpression> => {
  return pipe(
    Option.fromNullishOr(node.parent),
    Option.filter(isNodeOfType('MemberExpression')),
    Option.filter(({ object }) => {
      return object === node;
    }),
  );
};

/**
 * Whether a callee is an assertion: `assert`, one of its methods, `expect`, `assertTrue` or `assertFalse`.
 */
export const isAssertion = (references: References, callee: ESTree.Node): boolean => {
  return isReferenceTo(references, callee, ASSERTIONS) || isReferenceStartingWith(references, callee, ASSERT_METHODS);
};

/**
 * The boolean an argument writes out, if it is `true` or `false`.
 */
export const literalBoolean = (node: ESTree.Node | undefined): Option.Option<boolean> => {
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
 * The matcher called on `expect(…)`, past a `.not`.
 */
const expectMatcher = (call: ESTree.CallExpression): Option.Option<ExpectMatcher> => {
  return Option.map(memberReadFrom(call), (member): ExpectMatcher => {
    if (!isMemberNamed(member, 'not')) {
      return {
        member,
        negated: false,
      };
    }

    return {
      member: Option.getOrElse(memberReadFrom(member), Function.constant(member)),
      negated: true,
    };
  });
};

/**
 * The comparison `expect(value).toBe(expected)` makes, or one of its other equalities.
 */
const expectComparison = (call: ESTree.CallExpression): Option.Option<AssertedComparison> => {
  return Option.gen(function* () {
    const { member, negated } = yield* expectMatcher(call);
    const name = yield* memberName(member);
    const matched = yield* Option.liftPredicate(member.parent, isNodeOfType('CallExpression'));
    const value = yield* Array.head(call.arguments);
    const expected = yield* Array.head(matched.arguments);

    return yield* Option.liftPredicate(
      {
        equal: !negated,
        expected,
        value,
      },
      () => {
        return Array.contains(EXPECT_EQUALITIES, name);
      },
    );
  });
};

/**
 * The comparison an assertion makes, when it compares two whole values: `assert.strictEqual(value, expected)`,
 * `assert.notStrictEqual(…)`, `expect(value).toBe(expected)`.
 */
export const assertedComparison = (references: References, call: ESTree.CallExpression): Option.Option<AssertedComparison> => {
  if (isReferenceTo(references, call.callee, ['expect'])) {
    return expectComparison(call);
  }

  if (!isReferenceTo(references, call.callee, [...EQUALITIES, ...INEQUALITIES])) {
    return Option.none();
  }

  return Option.zipWith(Array.get(call.arguments, 0), Array.get(call.arguments, 1), (value, expected) => {
    return {
      equal: isReferenceTo(references, call.callee, EQUALITIES),
      expected,
      value,
    };
  });
};

/**
 * Whether `expect(…)` is matched as falsy, or as truthy under a `.not`.
 */
const expectsFalsy = (call: ESTree.CallExpression): boolean => {
  return Option.exists(expectMatcher(call), ({ member, negated }) => {
    return isMemberNamed(member, negated ? 'toBeTruthy' : 'toBeFalsy');
  });
};

/**
 * Whether an assertion says that the value it checks is `false`: `assert.isFalse(…)`, a comparison with `false`, or one
 * that the value is not `true`. Every other one is taken to say that it is `true`.
 */
export const assertsFalse = (references: References, call: ESTree.CallExpression): boolean => {
  const comparison = Option.flatMap(assertedComparison(references, call), ({ equal, expected }) => {
    return Option.map(literalBoolean(writtenValue(references.sourceCode, expected)), (value) => {
      return value !== equal;
    });
  });

  return Option.getOrElse(comparison, () => {
    if (isReferenceTo(references, call.callee, ['expect'])) {
      return expectsFalsy(call);
    }

    return isReferenceTo(references, call.callee, FALSITY_ASSERTIONS);
  });
};
