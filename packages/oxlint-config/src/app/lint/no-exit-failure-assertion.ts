import { Array, Function, HashMap, Match, Option, pipe } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { writtenValue } from '../../shared/lib/called-definition.ts';
import { holdsNode } from '../../shared/lib/child-nodes.ts';
import { isNarrowedForAssertion } from '../../shared/lib/effect/failure-reads.ts';
import { assertedTag, conditionTag, type TagComparison } from '../../shared/lib/effect/tag-comparisons.ts';
import { isNodeOfType } from '../../shared/lib/node-types.ts';
import { isReferenceTo, packageAndGlobalReferences, referencePath, type References } from '../../shared/lib/references.ts';
import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';
import { assertedComparison, assertsFalse, isAssertion, literalBoolean } from '../../shared/lib/vitest/assertion-calls.ts';

/**
 * The tests that hold for every failure of their kind, by the message each earns: an `Exit`'s holds for a typed
 * failure, a defect and an interruption alike, a `Result`'s and a codec's for every refusal.
 */
const FAILURE_TESTS = HashMap.make(['Exit.isFailure', 'exitFailureAssertion'], ['Result.isFailure', 'resultFailureAssertion'], ['Schema.isSchemaError', 'schemaErrorAssertion']);

/**
 * The tests that hold for no failure of their kind, so that asserting one false says the same as {@link FAILURE_TESTS}.
 */
const SUCCESS_TESTS = HashMap.make(['Exit.isSuccess', 'exitFailureAssertion'], ['Result.isSuccess', 'resultFailureAssertion']);

/**
 * The test that holds for every refusal of a codec.
 */
const IS_SCHEMA_ERROR = ['Schema.isSchemaError'];

/**
 * The assertion of `@effect/vitest/utils` that a `Result` failed with a value.
 */
const ASSERT_FAILURE = ['assertFailure'];

/**
 * The functions of `Array` that apply a predicate to every element,
 * given it point-free (`Array.every(exits, Exit.isFailure)`).
 */
const ARRAY_QUANTIFIERS = ['Array.every', 'Array.some'];

/**
 * The tag of the failure of every refused command line.
 */
const SHOW_HELP = 'ShowHelp';

/**
 * What an assertion says of a condition: the condition, and whether it says that it holds.
 */
interface Claim {
  readonly condition: ESTree.Node;
  readonly holds: boolean;
}

/**
 * The message a comparison with a tag earns: one that says a value is tagged `ShowHelp`, or `Failure`, or not
 * `Success`. A value the test goes on to assert the failure of is only narrowed.
 */
const taggedKind = (references: References, { equal, owner, readsTag, tag }: TagComparison): Option.Option<string> => {
  const isNarrowed = Option.exists(owner, (value) => {
    return isNarrowedForAssertion(references, value);
  });

  if (isNarrowed) {
    return Option.none();
  }

  if (tag === SHOW_HELP) {
    return Option.liftPredicate('showHelpAssertion', Function.constant(equal && readsTag));
  }

  return Option.liftPredicate('failureTagAssertion', () => {
    return Option.isSome(owner) && tag === (equal ? 'Failure' : 'Success');
  });
};

/**
 * The message a function earns that, claimed to hold or not to hold, says only that something failed.
 */
const kindTest = (references: References, node: ESTree.Node, holds: boolean): Option.Option<string> => {
  return Option.flatMap(referencePath(references, unwrapSyntax(node)), (path) => {
    return HashMap.get(holds ? FAILURE_TESTS : SUCCESS_TESTS, path);
  });
};

/**
 * The message a claim about a call earns: about `Exit.isFailure(…)` or another test of a kind, unless it narrows a
 * value for an assertion of its failure, or about one passed point-free to `Array.every` or `Array.some`.
 */
const testedKind = (references: References, { arguments: args, callee }: ESTree.CallExpression, holds: boolean): Option.Option<string> => {
  if (isReferenceTo(references, callee, ARRAY_QUANTIFIERS)) {
    return Option.flatMap(Array.last(args), (predicate) => {
      return kindTest(references, predicate, holds);
    });
  }

  return Option.filter(kindTest(references, callee, holds), () => {
    return !Array.some(args, (tested) => {
      return isNarrowedForAssertion(references, tested);
    });
  });
};

/**
 * The message a claim earns that says only that something failed,
 * the condition also negated or held by a `const` of the file.
 */
const claimedKind = (references: References, { condition, holds }: Claim): Option.Option<string> => {
  return Match.value(writtenValue(references.sourceCode, condition)).pipe(
    Match.withReturnType<Option.Option<string>>(),
    Match.discriminator('type')('UnaryExpression', ({ argument, operator }) => {
      if (operator !== '!') {
        return Option.none();
      }

      return claimedKind(references, {
        condition: argument,
        holds: !holds,
      });
    }),
    Match.orElse((node) => {
      const tagged = Option.flatMap(conditionTag(references, node), (comparison) => {
        return taggedKind(references, {
          ...comparison,
          equal: comparison.equal === holds,
        });
      });

      return Option.orElse(tagged, () => {
        return Option.flatMap(Option.liftPredicate(node, isNodeOfType('CallExpression')), (call) => {
          return testedKind(references, call, holds);
        });
      });
    }),
  );
};

/**
 * Whether an assertion compares its value with one the file does not write out as `true`
 * or `false`, such as what a row of a table expects (`row.fails`), which may be a success.
 */
const expectsEither = (references: References, call: ESTree.CallExpression): boolean => {
  return Option.exists(assertedComparison(references, call), ({ expected }) => {
    return Option.isNone(literalBoolean(writtenValue(references.sourceCode, expected)));
  });
};

/**
 * The message an assertion earns; none for one that says which failure it means, or that asserts a success.
 */
const assertedKind = (references: References, call: ESTree.CallExpression): Option.Option<string> => {
  if (!isAssertion(references, call.callee)) {
    return Option.none();
  }

  return pipe(
    assertedTag(references, call),
    Option.flatMap((comparison) => {
      return taggedKind(references, comparison);
    }),
    Option.orElse(() => {
      if (expectsEither(references, call)) {
        return Option.none();
      }

      return Option.flatMap(Array.head(call.arguments), (condition) => {
        return claimedKind(references, {
          condition,
          holds: !assertsFalse(references, call),
        });
      });
    }),
  );
};

/**
 * Whether a call asserts that a failure is any refusal of a codec: `assertFailure`
 * of a `Result` mapped with `Schema.isSchemaError`, against `true`.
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
 * Bans asserting `Exit.isFailure(exit)` as the whole value an assertion checks (`assert.isTrue(Exit.isFailure(exit))`,
 * `assert.deepStrictEqual(Exit.isFailure(exit), true)`, `expect(Exit.isFailure(exit))`), or `Exit.isFailure` passed
 * point-free to `Array.every` or `Array.some` there: it holds for a defect and an interruption as well as for the typed
 * failure the test means, so the test keeps passing after its code throws. A `const` that holds the test, its negation,
 * `Exit.isSuccess` asserted false and the tag `Failure` say the same.
 *
 * The same holds for the other assertions that name only a kind, which cannot tell one refusal
 * from another: `Result.isFailure`, `Schema.isSchemaError` (also as the mapper of
 * `assertFailure(…, true)`), and the tag `ShowHelp`, the failure of every refused command line.
 *
 * Not reported: an assertion of a success; `Exit.isFailure` combined with a test of the cause (`Exit.isFailure(exit) &&
 * Cause.hasDies(exit.cause)`), which says what the failure is; a test of a kind that narrows a value whose cause,
 * failure, message or errors the test then asserts, as members or read with `Exit.findErrorOption` and its kin, which
 * printing or dropping them does not; and every use outside an assertion.
 *
 * Left out on purpose: a test held by a `let`, which may hold another by then, a tag taken out of its value
 * (`const { _tag } = exit`) or read by an imported function, a kind compared with what the file does not write out
 * (`row.fails` of a table, whose rows may expect a success), and `assert.fail` in a branch on the kind.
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
      description: 'Disallow asserting only the kind of a failure: `Exit.isFailure` or the tag `Failure`, which a defect passes too, `Result.isFailure`, `Schema.isSchemaError` or the tag `ShowHelp`, which any refusal passes.',
    },
    messages: {
      exitFailureAssertion:
        "`Exit.isFailure` holds for a defect or an interruption too, so this assertion keeps passing after the code throws. For a typed failure, assert the failure's `_tag` read with `Exit.findErrorOption(exit)`, which is `Option.none()` for a defect or an interruption (`Option.map(Exit.findErrorOption(exit), Struct.get('_tag'))`), or run the effect with `.pipe(Effect.flip, Effect.orDie)`; for a defect or an interruption, assert it with `Cause.hasDies` or `Cause.hasInterruptsOnly` of `exit.cause`.",
      failureTagAssertion:
        '`Failure` is the tag of every failed `Exit` and `Result`, one of a defect or an interruption included, so this assertion cannot tell the failure meant from another one. Assert the failure itself, or the part of it the test means: `Exit.findErrorOption(exit)` or `Result.getFailure(result)`; for a defect or an interruption, `Cause.hasDies` or `Cause.hasInterruptsOnly` of `exit.cause`.',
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
