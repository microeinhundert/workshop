import { Array, Function, HashSet, Match, Option, pipe, Predicate } from 'effect';
import { type Context, defineRule, type ESTree, type SourceCode } from 'vite-plus/lint/plugins';

import { isBooleanMatch } from '../../shared/lib/effect/boolean-matches.ts';
import { EQUALITY_OPERATORS } from '../../shared/lib/equality-comparisons.ts';
import { isStringLiteral } from '../../shared/lib/node-types.ts';
import { packageReferences, type References } from '../../shared/lib/references.ts';

/**
 * Whether a node is a template literal without substitutions.
 */
const isPlainTemplate = (node: ESTree.Node): boolean => {
  return node.type === 'TemplateLiteral' && Array.isReadonlyArrayEmpty(node.expressions);
};

/**
 * Whether a node is a string literal, including a template literal without substitutions: a member of a closed
 * literal union, such as a discriminator.
 */
const isLiteral = (node: ESTree.Node): boolean => {
  return isStringLiteral(node) || isPlainTemplate(node);
};

/**
 * Source text of the value an equality test compares against a literal.
 */
const literalComparedValue = (sourceCode: SourceCode, test: ESTree.BinaryExpression | ESTree.PrivateInExpression): Option.Option<string> => {
  if (!HashSet.has(EQUALITY_OPERATORS, test.operator)) {
    return Option.none();
  }

  if (isLiteral(test.left)) {
    return Option.some(sourceCode.getText(test.right));
  }

  if (isLiteral(test.right)) {
    return Option.some(sourceCode.getText(test.left));
  }

  return Option.none();
};

/**
 * The operators that hold when a value equals a literal, which an `||` of comparisons joins into one `Match.whenOr`.
 */
const EQUAL_OPERATORS = HashSet.make('==', '===');

/**
 * Source text of the value an equality test finds equal to a literal, or that both sides of an `||` of them do
 * (`kind === 'a' || kind === 'b'`); `none` when the sides compare different values or one is not such a test.
 */
const equalledValue = (sourceCode: SourceCode, test: ESTree.Expression): Option.Option<string> => {
  return Match.value(test).pipe(
    Match.discriminator('type')('LogicalExpression', (logical) => {
      return pipe(
        Option.all([equalledValue(sourceCode, logical.left), equalledValue(sourceCode, logical.right)]),
        Option.filter(([left, right]) => {
          return logical.operator === '||' && left === right;
        }),
        Option.map(([left]) => {
          return left;
        }),
      );
    }),
    Match.discriminator('type')('BinaryExpression', (binary) => {
      return pipe(
        literalComparedValue(sourceCode, binary),
        Option.filter(() => {
          return HashSet.has(EQUAL_OPERATORS, binary.operator);
        }),
      );
    }),
    Match.orElse(() => {
      return Option.none();
    }),
  );
};

/**
 * Source text of the value an equality test compares against a literal, or that an `||` of equality tests compares
 * against several.
 */
const comparedValue = (sourceCode: SourceCode, test: ESTree.Expression): Option.Option<string> => {
  return Match.value(test).pipe(
    Match.discriminator('type')('LogicalExpression', (logical) => {
      return equalledValue(sourceCode, logical);
    }),
    Match.discriminator('type')('BinaryExpression', (binary) => {
      return literalComparedValue(sourceCode, binary);
    }),
    Match.orElse(() => {
      return Option.none();
    }),
  );
};

/**
 * The equality tests an `||` and `&&` chain joins, in order; none when an operand is no equality test.
 */
const chainedEqualities = (test: ESTree.Expression): Option.Option<readonly (ESTree.BinaryExpression | ESTree.PrivateInExpression)[]> => {
  return Match.value(test).pipe(
    Match.withReturnType<Option.Option<readonly (ESTree.BinaryExpression | ESTree.PrivateInExpression)[]>>(),
    Match.discriminator('type')('LogicalExpression', (logical) => {
      return Option.liftPredicate(logical, ({ operator }) => {
        return operator === '||' || operator === '&&';
      }).pipe(
        Option.flatMap(() => {
          return Option.all([chainedEqualities(logical.left), chainedEqualities(logical.right)]);
        }),
        Option.map(([left, right]) => {
          return Array.appendAll(left, right);
        }),
      );
    }),
    Match.discriminator('type')('BinaryExpression', (binary) => {
      return Option.liftPredicate([binary], () => {
        return HashSet.has(EQUAL_OPERATORS, binary.operator);
      });
    }),
    Match.orElse(() => {
      return Option.none();
    }),
  );
};

/**
 * Whether an `||` or `&&` chain of equality tests compares one value throughout, one test of it against a literal
 * (`setting === 'any' || status === setting`): the chain dispatches on that value, which a `Match` over the literal
 * union says exhaustively.
 */
const isChainedLiteralDispatch = (sourceCode: SourceCode, test: ESTree.Expression): boolean => {
  return Option.exists(chainedEqualities(test), (tests) => {
    const sides = Array.map(tests, ({ left, right }) => {
      return [sourceCode.getText(left), sourceCode.getText(right)];
    });

    const hasLiteral = Array.some(tests, ({ left, right }) => {
      return isLiteral(left) || isLiteral(right);
    });

    if (!hasLiteral) {
      return false;
    }

    return Array.some(Array.flatten(sides), (value) => {
      return Array.every(sides, (pair) => {
        return Array.contains(pair, value);
      });
    });
  });
};

/**
 * Whether a statement ends by leaving the function: a `return` or `throw`, or a block whose last statement does.
 */
const leaves = (statement: ESTree.Statement): boolean => {
  return Match.value(statement).pipe(
    Match.discriminator('type')('BlockStatement', (block) => {
      return Option.exists(Array.last(block.body), leaves);
    }),
    Match.discriminator('type')('ReturnStatement', 'ThrowStatement', Function.constTrue),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether code follows an `if` statement in its block, so the statement chooses between two ways of going on.
 */
const hasFollowingStatement = (node: ESTree.IfStatement): boolean => {
  const { parent } = node;

  if (parent.type !== 'BlockStatement' && parent.type !== 'Program') {
    return false;
  }

  return Option.exists(
    Array.findFirstIndex(parent.body, (statement) => {
      return statement === node;
    }),
    (index) => {
      return index < parent.body.length - 1;
    },
  );
};

/**
 * Whether an `if` statement goes on when its test fails: it has an `else` branch or statements after it.
 */
const continuesOtherwise: Predicate.Predicate<ESTree.IfStatement> = Predicate.or(({ alternate }) => {
  return Predicate.isNotNull(alternate);
}, hasFollowingStatement);

/**
 * Whether the branch an `if` statement takes leaves, and the code goes on when its test fails.
 */
const leavesAndContinues: Predicate.Predicate<ESTree.IfStatement> = pipe(({ consequent }: ESTree.IfStatement) => {
  return leaves(consequent);
}, Predicate.and(continuesOtherwise));

/**
 * Whether an `if` statement picks the way on by comparing a value against a literal: it leaves the function when the
 * comparison holds and continues with an `else` branch or further statements otherwise. A `!==` or `!=` guard is the
 * early-return form of a two-way return and passes.
 */
const isLiteralDispatch = (sourceCode: SourceCode, node: ESTree.IfStatement): boolean => {
  if (!leavesAndContinues(node)) {
    return false;
  }

  return Option.isSome(equalledValue(sourceCode, node.test)) || isChainedLiteralDispatch(sourceCode, node.test);
};

/**
 * Whether a ternary chains into another, so it chooses among more than two values, which a `Match` says exhaustively.
 */
const isMultiWay = (node: ESTree.ConditionalExpression): boolean => {
  if (node.test.type === 'LogicalExpression' && node.test.operator === '||') {
    return true;
  }

  return node.consequent.type === 'ConditionalExpression' || node.alternate.type === 'ConditionalExpression';
};

/**
 * The rewrite for three or more cases, as the messages of the rule name it.
 */
const MATCH_REWRITE =
  'a `Match` for three or more cases or a union: `Match.value(x).pipe(Match.when(literal, …), Match.whenOr(a, b, …), Match.exhaustive)` for a literal union (`Match.orElse` only for open input), or `Match.discriminatorsExhaustive(field)` for a discriminated union';

/**
 * The rewrite for two cases, as the messages of the rule name it.
 */
const EARLY_RETURN_REWRITE = 'an early return for a choice of two: `if (x !== literal) { return otherwise; } return onMatch;`, in a named helper or the enclosing block-bodied function';

/**
 * Reports a call that is a matcher on a boolean.
 */
const reportBooleanMatch = (context: Context, references: References, node: ESTree.CallExpression): void => {
  if (!isBooleanMatch(references, node)) {
    return;
  }

  context.report({
    messageId: 'booleanMatch',
    node,
  });
};

/**
 * Requires `Match` for branching that compares one value against literals: a ternary over a literal comparison and an
 * `if` statement that returns when a value equals a literal and goes on otherwise, an `||` of comparisons of one value
 * included (`Match.whenOr`), and an `||` or `&&` of equality tests that all compare one value, one of them against a
 * literal (`setting === 'any' || status === setting`). A ternary chain, or a ternary over an `||` of several literals
 * (`Match.whenOr`), gets the `Match` message; a single ternary over one comparison, which chooses between two values,
 * gets the message that names a helper with an early return. Every message names both rewrites the rule accepts:
 *
 * - `Match`, for three or more cases or a union:
 *   `Match.value(kind).pipe(Match.when('a', () => first), Match.when('b', () => second), Match.exhaustive)` for a
 *   literal union, `Match.discriminatorsExhaustive('type')({ … })` for a discriminated one.
 * - An early return, for a choice of two, in a helper or the enclosing block-bodied function:
 *   `if (kind !== 'a') { return otherwise; } return onA;` instead of `kind === 'a' ? onA : otherwise`.
 *
 * A matcher on a boolean that ends in `Match.orElse` (`Match.value(isReady(x))` with a
 * `Match.when(true, …)` case, or `Match.value` of a comparison) has two cases, which an `if` with an early return says
 * without the matcher.
 */
export const preferEffectMatch = defineRule({
  create: (context) => {
    const references = packageReferences(context.sourceCode, 'effect');

    return {
      CallExpression: (node) => {
        reportBooleanMatch(context, references, node);
      },
      ConditionalExpression: (node) => {
        if (node.parent.type === 'ConditionalExpression' || Option.isNone(comparedValue(context.sourceCode, node.test))) {
          return;
        }

        context.report({
          messageId: isMultiWay(node) ? 'preferMatch' : 'preferTwoWay',
          node,
        });
      },
      IfStatement: (node) => {
        if (node.parent.type === 'IfStatement' || !isLiteralDispatch(context.sourceCode, node)) {
          return;
        }

        context.report({
          messageId: 'preferMatchStatement',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Use Match from Effect for branching that compares a value against string literals, and an if for a boolean, which has two cases.',
    },
    messages: {
      booleanMatch: 'A boolean has two cases. Return the exceptional case early from an `if` and the other last, instead of `Match.value` of a boolean with `Match.orElse`; use `Match.when` on the values of a literal union.',
      preferMatch: `A ternary chain, or a ternary over several literals of one value, chooses among three or more cases. Two rewrites pass: ${MATCH_REWRITE} (here), or ${EARLY_RETURN_REWRITE} (for a choice of only two).`,
      preferMatchStatement: `An \`if\` that returns when a value equals a literal and goes on otherwise dispatches on it. Two rewrites pass: ${MATCH_REWRITE} (here, for several literals), or ${EARLY_RETURN_REWRITE} (for a choice of two, or a test of a boolean).`,
      preferTwoWay: `A ternary over one literal comparison chooses between two values. Two rewrites pass: ${EARLY_RETURN_REWRITE} (here), or ${MATCH_REWRITE} (when the choice grows).`,
    },
    type: 'problem',
  },
});
