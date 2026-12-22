import { Array, HashMap, Match, Option, pipe, Predicate } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { holdsNode } from '../../shared/lib/child-nodes.ts';
import { memberName } from '../../shared/lib/member-name.ts';
import { isNodeOfType } from '../../shared/lib/node-types.ts';
import { isReferenceStartingWith, isReferenceTo, packageAndGlobalReferences, referencePath, type References } from '../../shared/lib/references.ts';
import { resolveExpressionBinding } from '../../shared/lib/scope.ts';
import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';

/**
 * The tests that hold for every failure of their kind, by the message each earns: an `Exit`'s holds for a typed
 * failure, a defect and an interruption alike, a `Result`'s and a codec's for every refusal.
 */
const KIND_TESTS = HashMap.make(['Exit.isFailure', 'exitFailureAssertion'], ['Result.isFailure', 'resultFailureAssertion'], ['Schema.isSchemaError', 'schemaErrorAssertion']);

/**
 * The test that holds for every refusal of a codec.
 */
const IS_SCHEMA_ERROR = ['Schema.isSchemaError'];

/**
 * The assertion of `@effect/vitest/utils` that a `Result` failed with a value.
 */
const ASSERT_FAILURE = ['assertFailure'];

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
 * The prefix of Chai's assertions that a value is not another one (`assert.notStrictEqual`, `assert.notInclude`, …).
 */
const NEGATED_METHODS = 'assert.not';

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
 * The message a function earns that holds for every failure of a kind.
 */
const kindTest = (references: References, node: ESTree.Node): Option.Option<string> => {
  return Option.flatMap(referencePath(references, node), (path) => {
    return HashMap.get(KIND_TESTS, path);
  });
};

/**
 * The members of a narrowed value that say which failure it is: the cause of an `Exit`, the failure of a `Result`, the
 * message of a failure.
 */
const FAILURE_MEMBERS = ['cause', 'failure', 'message'];

/**
 * Whether the file reads from the tested value which failure it is, so the test of its kind only narrows it for that
 * read (`assertTrue(Result.isFailure(decoded))` before `decoded.failure.message`).
 */
const isNarrowedForRead = ({ sourceCode }: References, tested: ESTree.Argument): boolean => {
  return Option.exists(resolveExpressionBinding(sourceCode, tested), (variable) => {
    return Array.some(variable.references, ({ identifier }) => {
      return pipe(
        memberReadFrom(identifier),
        Option.flatMap(memberName),
        Option.exists((name) => {
          return Array.contains(FAILURE_MEMBERS, name);
        }),
      );
    });
  });
};

/**
 * The message a checked value earns: `Exit.isFailure(…)` or another test of a kind, or one passed point-free to
 * `Array.every` or `Array.some`.
 */
const kindTested = (references: References, node: ESTree.Node): Option.Option<string> => {
  return Match.value(unwrapSyntax(node)).pipe(
    Match.discriminator('type')('CallExpression', ({ arguments: args, callee }) => {
      if (!isReferenceTo(references, callee, ARRAY_QUANTIFIERS)) {
        return Option.filter(kindTest(references, callee), () => {
          return !Array.some(args, (tested) => {
            return isNarrowedForRead(references, tested);
          });
        });
      }

      return Option.flatMap(Array.last(args), (predicate) => {
        return kindTest(references, unwrapSyntax(predicate));
      });
    }),
    Match.orElse(Option.none<string>),
  );
};

/**
 * Whether an assertion says that the tag of a failure is `ShowHelp`, the failure of every refused command line; one
 * that says it is not (`assert.notStrictEqual`) tells that failure from the one the test means.
 */
const comparesShowHelp = (references: References, { arguments: args, callee }: ESTree.CallExpression): boolean => {
  if (isReferenceStartingWith(references, callee, NEGATED_METHODS)) {
    return false;
  }

  return pipe(
    args,
    Array.take(2),
    Array.map(unwrapSyntax),
    Array.some((argument) => {
      return argument.type === 'Literal' && argument.value === 'ShowHelp';
    }),
  );
};

/**
 * Whether a call asserts that a failure is any refusal of a codec: `assertFailure` of a `Result` mapped with
 * `Schema.isSchemaError`, against `true`.
 */
const assertsAnySchemaError = (context: Context, references: References, call: ESTree.CallExpression): boolean => {
  if (!isReferenceTo(references, call.callee, ASSERT_FAILURE) || !Option.contains(literalBoolean(call.arguments[1]), true)) {
    return false;
  }

  return Option.exists(Array.head(call.arguments), (result) => {
    return holdsNode(result, context.sourceCode.visitorKeys, (node) => {
      return isReferenceTo(references, node, IS_SCHEMA_ERROR);
    });
  });
};

/**
 * The message an assertion earns; none for one that says which failure it means, or that asserts a success.
 */
const assertedKind = (references: References, call: ESTree.CallExpression): Option.Option<string> => {
  if (!isAssertion(references, call.callee) || assertsSuccess(references, call)) {
    return Option.none();
  }

  if (comparesShowHelp(references, call)) {
    return Option.some('showHelpAssertion');
  }

  return Option.flatMap(Array.head(call.arguments), (checked) => {
    return kindTested(references, checked);
  });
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
 *
 * The same holds for the other assertions that name only a kind, which cannot tell one refusal from another:
 * `Result.isFailure`, `Schema.isSchemaError` (also as the mapper of `assertFailure(…, true)`), and the tag `ShowHelp`,
 * the failure of every refused command line. A test of a kind that narrows a value the test then reads the failure of
 * is left alone.
 */
export const noExitFailureAssertion = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect', '@effect/vitest', '@effect/vitest/utils', 'vitest');

    return {
      CallExpression: (node) => {
        const messageId = assertsAnySchemaError(context, references, node) ? Option.some('schemaErrorAssertion') : assertedKind(references, node);

        if (Option.isNone(messageId)) {
          return;
        }

        context.report({
          messageId: messageId.value,
          node: node.arguments[0] ?? node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow asserting only the kind of a failure: `Exit.isFailure`, which a defect passes too, `Result.isFailure`, `Schema.isSchemaError` or the tag `ShowHelp`, which any refusal passes.',
    },
    messages: {
      exitFailureAssertion:
        "`Exit.isFailure` holds for a defect or an interruption too, so this assertion keeps passing after the code throws. For a typed failure, assert the failure's `_tag` read with `Exit.findErrorOption(exit)`, which is `Option.none()` for a defect or an interruption (`Option.map(Exit.findErrorOption(exit), Struct.get('_tag'))`), or run the effect with `.pipe(Effect.flip, Effect.orDie)`; for a defect or an interruption, assert it with `Cause.hasDies` or `Cause.hasInterruptsOnly` of `exit.cause`.",
      resultFailureAssertion:
        '`Result.isFailure` holds for every failure, so this assertion cannot tell the refusal meant from another one. Assert the failure itself: `assertFailure(result, expected)` of `@effect/vitest/utils`, or the part of it the test means, read with `Result.getFailure(result)` or, from an effect, `Effect.flip`.',
      schemaErrorAssertion:
        '`Schema.isSchemaError` holds for every refusal of every codec, so this assertion cannot tell the refusal meant from another one. Assert what it says: `assert.include(failure.message, …)`, which names the key and what was expected of it.',
      showHelpAssertion:
        '`ShowHelp` is the failure of every refused command line, so this assertion cannot tell the refusal meant from another one. Assert its `errors`, or the whole failure with `deepStrictEqual` of `@effect/vitest/utils` against `CliError.ShowHelp.make({ commandPath, errors })`.',
    },
    type: 'problem',
  },
});
